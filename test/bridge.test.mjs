import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { PassThrough } from "node:stream";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { DEFAULT_MCP_URL, forwardRpcMessage, normalizeMcpUrl, PACKAGE_VERSION, resolveConfig, runStdioBridge } from "../src/bridge.mjs";

const PKG_DIR = dirname(dirname(fileURLToPath(import.meta.url)));

describe("clipswarm-mcp config resolution", () => {
  it("normalizes bare origins to /v1/mcp and defaults to clipswarm.ai", () => {
    assert.equal(normalizeMcpUrl(""), DEFAULT_MCP_URL);
    assert.equal(normalizeMcpUrl("https://clipswarm.ai"), "https://clipswarm.ai/v1/mcp");
    assert.equal(normalizeMcpUrl("https://clipswarm.ai/"), "https://clipswarm.ai/v1/mcp");
    assert.equal(normalizeMcpUrl("https://clipswarm.ai/v1/mcp/"), "https://clipswarm.ai/v1/mcp");
    assert.equal(normalizeMcpUrl("http://127.0.0.1:8787"), "http://127.0.0.1:8787/v1/mcp");
  });

  it("reads flags, env vars, and ~/.config/clipswarm/config.json in priority order", () => {
    const tmp = mkdtempSync(join(tmpdir(), "clipswarm-mcp-"));
    try {
      const cfgDir = join(tmp, "clipswarm");
      mkdirSync(cfgDir, { recursive: true });
      writeFileSync(join(cfgDir, "config.json"), JSON.stringify({ url: "https://saved.clipswarm.ai", apiKey: "sck_saved" }));

      const fromDisk = resolveConfig({ env: { XDG_CONFIG_HOME: tmp } });
      assert.equal(fromDisk.url, "https://saved.clipswarm.ai/v1/mcp");
      assert.equal(fromDisk.apiKey, "sck_saved");

      const fromEnv = resolveConfig({ env: { XDG_CONFIG_HOME: tmp, CLIPSWARM_API_KEY: "sck_env", CLIPSWARM_URL: "https://env.clipswarm.ai" } });
      assert.equal(fromEnv.url, "https://env.clipswarm.ai/v1/mcp");
      assert.equal(fromEnv.apiKey, "sck_env");

      const fromFlags = resolveConfig({
        argv: ["--url", "http://localhost:8787", "--key", "sck_flag"],
        env: { XDG_CONFIG_HOME: tmp, CLIPSWARM_API_KEY: "sck_env" },
      });
      assert.equal(fromFlags.url, "http://localhost:8787/v1/mcp");
      assert.equal(fromFlags.apiKey, "sck_flag");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("refuses to send credentials over non-loopback plain HTTP", () => {
    assert.throws(() => resolveConfig({ env: { CLIPSWARM_URL: "http://clipswarm.ai/v1/mcp", CLIPSWARM_API_KEY: "sck_secret" } }), /Refusing to send ClipSwarm credentials over plain HTTP/);
    // Loopback plain HTTP is allowed for local development.
    const local = resolveConfig({ env: { CLIPSWARM_URL: "http://127.0.0.1:8787", CLIPSWARM_API_KEY: "sck_local" } });
    assert.equal(local.url, "http://127.0.0.1:8787/v1/mcp");
  });
});

describe("clipswarm-mcp stdio bridge", () => {
  it("forwards JSON-RPC calls, suppresses 202 notifications, and handles 401 and malformed JSON", async () => {
    const seen = [];
    const fakeFetch = async (url, init) => {
      const body = JSON.parse(init.body);
      seen.push({ url, auth: init.headers.Authorization, method: body.method });
      if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
      if (body.method === "unauthorized_test") return new Response("{}", { status: 401 });
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { ok: true, method: body.method } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const input = new PassThrough();
    const output = new PassThrough();
    let outText = "";
    output.on("data", (chunk) => {
      outText += chunk.toString("utf8");
    });

    const done = runStdioBridge({
      input,
      output,
      url: "https://clipswarm.ai/v1/mcp",
      apiKey: "sck_test123",
      fetchImpl: fakeFetch,
    });

    input.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" })}\n`);
    input.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
    input.write("not valid json\n");
    input.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "unauthorized_test" })}\n`);
    input.end();

    await done;

    const lines = outText
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));

    assert.equal(seen.length, 3);
    assert.equal(seen[0].auth, "Bearer sck_test123");
    assert.equal(lines.length, 3);
    assert.deepEqual(lines.find((m) => m.id === 1).result, { ok: true, method: "initialize" });
    assert.equal(lines.find((m) => m.id === null).error.code, -32700);
    assert.equal(lines.find((m) => m.id === 2).error.code, -32001);
    assert.match(lines.find((m) => m.id === 2).error.message, /CLIPSWARM_API_KEY/);
  });

  it("turns network errors into JSON-RPC -32603 responses without crashing", async () => {
    const res = await forwardRpcMessage(
      { jsonrpc: "2.0", id: 9, method: "ping" },
      {
        url: "https://clipswarm.ai/v1/mcp",
        apiKey: "",
        fetchImpl: async () => {
          throw new Error("socket hang up");
        },
      },
    );
    assert.equal(res.id, 9);
    assert.equal(res.error.code, -32603);
    assert.match(res.error.message, /socket hang up/);
  });
});

describe("clipswarm-mcp registry manifests", () => {
  it("keeps package.json, server.json, plugin manifests, and README aligned with zero em dashes", () => {
    const pkg = JSON.parse(readFileSync(join(PKG_DIR, "package.json"), "utf8"));
    const srv = JSON.parse(readFileSync(join(PKG_DIR, "server.json"), "utf8"));
    const dotMcp = JSON.parse(readFileSync(join(PKG_DIR, ".mcp.json"), "utf8"));
    const mcp = JSON.parse(readFileSync(join(PKG_DIR, "mcp.json"), "utf8"));
    const glama = JSON.parse(readFileSync(join(PKG_DIR, "glama.json"), "utf8"));
    const gemini = JSON.parse(readFileSync(join(PKG_DIR, "gemini-extension.json"), "utf8"));
    const cursorPlugin = JSON.parse(readFileSync(join(PKG_DIR, ".cursor-plugin", "plugin.json"), "utf8"));
    const claudePlugin = JSON.parse(readFileSync(join(PKG_DIR, ".claude-plugin", "plugin.json"), "utf8"));
    const readme = readFileSync(join(PKG_DIR, "README.md"), "utf8");

    assert.equal(pkg.name, "clipswarm-mcp");
    assert.equal(pkg.version, PACKAGE_VERSION);
    assert.equal(pkg.mcpName, srv.name);
    assert.equal(srv.version, pkg.version);
    assert.equal(srv.remotes[0].type, "streamable-http");
    assert.equal(srv.remotes[0].url, DEFAULT_MCP_URL);
    assert.equal(srv.packages[0].registryType, "npm");
    assert.equal(srv.packages[0].identifier, pkg.name);
    assert.equal(srv.packages[0].version, pkg.version);
    assert.equal(dotMcp.mcpServers.clipswarm.url, DEFAULT_MCP_URL);
    assert.equal(mcp.mcpServers.clipswarm.url, DEFAULT_MCP_URL);
    assert.deepEqual(glama.maintainers, ["marginsystems"]);
    assert.equal(gemini.version, pkg.version);
    assert.equal(gemini.mcpServers.clipswarm.httpUrl, DEFAULT_MCP_URL);
    assert.equal(cursorPlugin.version, pkg.version);
    assert.equal(claudePlugin.version, pkg.version);
    assert.ok(!readme.includes("—"), "README must not contain em dashes");
  });
});
