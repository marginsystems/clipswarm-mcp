// Zero-dependency stdio-to-Streamable-HTTP MCP bridge for ClipSwarm.
// Speaks newline-delimited JSON-RPC 2.0 on stdin/stdout and forwards each message to ClipSwarm's /v1/mcp endpoint.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

export const DEFAULT_MCP_URL = "https://clipswarm.ai/v1/mcp";
export const PACKAGE_VERSION = "0.2.0";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/** Normalize a base URL or full MCP URL so bare origins automatically resolve to `/v1/mcp`. */
export function normalizeMcpUrl(raw) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return DEFAULT_MCP_URL;
  const parsed = new URL(trimmed);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`Unsupported ClipSwarm MCP URL protocol: ${parsed.protocol}`);
  }
  const path = parsed.pathname.replace(/\/+$/, "");
  if (!path || path === "/") {
    parsed.pathname = "/v1/mcp";
  } else {
    parsed.pathname = path;
  }
  return parsed.toString();
}

export function isLoopbackUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  return LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
}

function readJsonFile(path) {
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/** Read saved CLI config from ~/.config/clipswarm/config.json or ~/.config/stormclip/config.json. */
export function readSavedConfig(homeDir = homedir(), env = process.env) {
  const base = env.XDG_CONFIG_HOME?.trim() || join(homeDir, ".config");
  const primary = readJsonFile(join(base, "clipswarm", "config.json"));
  const fallback = readJsonFile(join(base, "stormclip", "config.json"));
  return {
    url: typeof primary.url === "string" ? primary.url : typeof fallback.url === "string" ? fallback.url : undefined,
    apiKey:
      typeof primary.apiKey === "string"
        ? primary.apiKey
        : typeof primary.key === "string"
          ? primary.key
          : typeof fallback.apiKey === "string"
            ? fallback.apiKey
            : typeof fallback.key === "string"
              ? fallback.key
              : undefined,
  };
}

/** Parse CLI flags, environment variables, and local config into a validated bridge configuration. */
export function resolveConfig({ argv = [], env = process.env, homeDir = homedir() } = {}) {
  let flagUrl;
  let flagKey;
  let showHelp = false;
  let showVersion = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") showHelp = true;
    else if (arg === "-v" || arg === "--version") showVersion = true;
    else if (arg === "--url" && argv[i + 1]) flagUrl = argv[++i];
    else if (arg.startsWith("--url=")) flagUrl = arg.slice("--url=".length);
    else if ((arg === "--key" || arg === "--api-key") && argv[i + 1]) flagKey = argv[++i];
    else if (arg.startsWith("--key=")) flagKey = arg.slice("--key=".length);
    else if (arg.startsWith("--api-key=")) flagKey = arg.slice("--api-key=".length);
  }

  // Help and version print without touching the URL or credentials, so a bad CLIPSWARM_URL cannot block them.
  if (showHelp || showVersion) return { url: DEFAULT_MCP_URL, apiKey: "", showHelp, showVersion };

  const saved = readSavedConfig(homeDir, env);
  // First non-empty candidate: an empty templated variable must not hide a configured URL.
  const url = normalizeMcpUrl([flagUrl, env.CLIPSWARM_URL, env.STORMCLIP_URL, saved.url].map((v) => v?.trim()).find(Boolean) ?? DEFAULT_MCP_URL);
  const apiKey = [flagKey, env.CLIPSWARM_API_KEY, env.STORMCLIP_KEY, saved.apiKey].map((v) => v?.trim()).find(Boolean) ?? "";

  if (apiKey && url.startsWith("http://") && !isLoopbackUrl(url)) {
    throw new Error(`Refusing to send ClipSwarm credentials over plain HTTP to ${url}. Use https:// or localhost.`);
  }

  return { url, apiKey, showHelp, showVersion };
}

function rpcError(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

/** Read the JSON-RPC answers (results and errors) carried in a text/event-stream body, one `data:` payload per event. */
function parseEventStream(text) {
  // SSE allows LF, CRLF or CR line endings; normalize them all to LF before splitting.
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n\n")
    .map((event) =>
      event
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length).replace(/^ /, ""))
        .join("\n"),
    )
    .filter(Boolean)
    .map((data) => JSON.parse(data))
    .filter((m) => m !== null && typeof m === "object" && ("result" in m || "error" in m));
}

/**
 * Forward one JSON-RPC message (or batch) to ClipSwarm's Streamable HTTP MCP endpoint.
 * Returns null for notifications (HTTP 202 or empty response without a request id).
 */
export async function forwardRpcMessage(payload, { url, apiKey, protocolVersion, fetchImpl = fetch, userAgent = `clipswarm-mcp/${PACKAGE_VERSION}` }) {
  const hasId = payload !== null && typeof payload === "object" && !Array.isArray(payload) && Object.hasOwn(payload, "id");
  const reqId = hasId ? payload.id : null;
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "User-Agent": userAgent,
  };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  // The version the server negotiated in `initialize`; Streamable HTTP requires it on every later request.
  if (protocolVersion) headers["MCP-Protocol-Version"] = protocolVersion;

  let res;
  try {
    res = await fetchImpl(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (!hasId && !Array.isArray(payload)) return null;
    const msg = err instanceof Error ? err.message : String(err);
    return rpcError(reqId, -32603, `Could not reach ClipSwarm MCP at ${url}: ${msg}`);
  }

  if (res.status === 202 || res.status === 204) return null;

  let text;
  try {
    text = await res.text();
  } catch (err) {
    // The connection can drop after the headers arrive; the caller must still get an answer for the request id.
    if (!hasId && !Array.isArray(payload)) return null;
    const msg = err instanceof Error ? err.message : String(err);
    return rpcError(reqId, -32603, `Could not read the response from ClipSwarm MCP at ${url}: ${msg}`);
  }
  if (res.status === 401) {
    if (!hasId && !Array.isArray(payload)) return null;
    const hint = apiKey
      ? "ClipSwarm rejected the API key (401). Check CLIPSWARM_API_KEY, STORMCLIP_KEY, --key or the saved config. Create a fresh API key in https://clipswarm.ai/dashboard (Integrations) or connect directly to https://clipswarm.ai/v1/mcp with OAuth."
      : "ClipSwarm requires authentication. Set CLIPSWARM_API_KEY (from https://clipswarm.ai/dashboard -> Integrations) or connect your MCP client directly to https://clipswarm.ai/v1/mcp with OAuth.";
    return rpcError(reqId, -32001, hint);
  }

  if (!text.trim()) {
    if (!hasId && !Array.isArray(payload)) return null;
    return rpcError(reqId, -32603, `ClipSwarm MCP returned HTTP ${res.status} with an empty body.`);
  }

  // Media type tokens are case-insensitive (RFC 9110 8.3.1).
  const isEventStream = (res.headers.get("Content-Type") ?? "").toLowerCase().includes("text/event-stream");
  let parsed;
  try {
    parsed = isEventStream ? parseEventStream(text) : JSON.parse(text);
  } catch {
    if (!hasId && !Array.isArray(payload)) return null;
    return rpcError(reqId, -32603, `ClipSwarm MCP returned HTTP ${res.status} with non-JSON output.`);
  }
  if (!isEventStream) return parsed;
  if (Array.isArray(payload)) return parsed;
  if (!hasId) return null;
  return parsed.find((m) => m.id === reqId) ?? rpcError(reqId, -32603, `ClipSwarm MCP streamed no response for request ${reqId}.`);
}

/** Run the newline-delimited stdio JSON-RPC bridge until input closes and all in-flight calls settle. */
export function runStdioBridge({ input, output, errorOut, url, apiKey, fetchImpl = fetch, userAgent = `clipswarm-mcp/${PACKAGE_VERSION}` }) {
  const rl = createInterface({ input, crlfDelay: Number.POSITIVE_INFINITY });
  const pending = new Set();
  let protocolVersion;

  const writeMessage = (msg) => {
    if (msg === null || msg === undefined) return;
    output.write(`${JSON.stringify(msg)}\n`);
  };

  rl.on("line", (rawLine) => {
    const line = rawLine.trim();
    if (!line) return;

    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      writeMessage(rpcError(null, -32700, "Parse error: invalid JSON on stdin."));
      return;
    }

    const task = forwardRpcMessage(parsed, { url, apiKey, protocolVersion, fetchImpl, userAgent })
      .then((answer) => {
        if (parsed?.method === "initialize" && typeof answer?.result?.protocolVersion === "string") protocolVersion = answer.result.protocolVersion;
        writeMessage(answer);
      })
      .catch((err) => {
        errorOut?.write(`[clipswarm-mcp] unexpected bridge error: ${err instanceof Error ? err.message : String(err)}\n`);
      })
      .finally(() => {
        pending.delete(task);
      });
    pending.add(task);
  });

  return new Promise((resolve) => {
    rl.on("close", async () => {
      await Promise.allSettled([...pending]);
      resolve();
    });
  });
}
