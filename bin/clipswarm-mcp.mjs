#!/usr/bin/env node
import { DEFAULT_MCP_URL, PACKAGE_VERSION, resolveConfig, runStdioBridge } from "../src/bridge.mjs";

const HELP = `clipswarm-mcp v${PACKAGE_VERSION}
Stdio MCP bridge for ClipSwarm (${DEFAULT_MCP_URL})

Usage:
  npx -y clipswarm-mcp [--url <url>] [--key <api-key>]

Environment:
  CLIPSWARM_API_KEY   ClipSwarm API key (sck_... from https://clipswarm.ai/dashboard -> Integrations)
  CLIPSWARM_URL       Override MCP endpoint URL (default: ${DEFAULT_MCP_URL})

Tip:
  MCP clients that support Remote Streamable HTTP + OAuth 2.1 (Claude Code, Claude.ai,
  Cursor, ChatGPT Connectors) can connect directly to ${DEFAULT_MCP_URL} with no API key.
`;

try {
  const cfg = resolveConfig({ argv: process.argv.slice(2), env: process.env });
  // Not process.exit here: it can cut off a queued write to a piped stdout or stderr.
  if (cfg.showHelp) {
    process.stderr.write(HELP);
  } else if (cfg.showVersion) {
    process.stdout.write(`${PACKAGE_VERSION}\n`);
  } else {
    await runStdioBridge({
      input: process.stdin,
      output: process.stdout,
      errorOut: process.stderr,
      url: cfg.url,
      apiKey: cfg.apiKey,
    });
  }
} catch (err) {
  process.stderr.write(`clipswarm-mcp: ${err instanceof Error ? err.message : String(err)}\n`);
  // Not process.exit here: it can cut off the queued stderr write above (Windows pipes are async).
  process.exitCode = 1;
}
