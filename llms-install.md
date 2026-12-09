# Installing ClipSwarm MCP

This file guides AI coding agents (including Google Antigravity, Cline, Claude Code, Cursor, Windsurf, and Codex) through configuring the official ClipSwarm MCP server (`clipswarm.ai`).

## Option 1: Remote Streamable HTTP with OAuth 2.1 (Recommended)

Use this option when the MCP client supports Remote Streamable HTTP servers and OAuth 2.1. No API key is required.

- Server name: `clipswarm`
- Transport: `streamable-http` (Streamable HTTP)
- URL: `https://clipswarm.ai/v1/mcp`
- Server card: `https://clipswarm.ai/.well-known/mcp/server-card.json`

Example `mcpServers` entry (Cursor, Claude Desktop):

```json
{
  "mcpServers": {
    "clipswarm": {
      "url": "https://clipswarm.ai/v1/mcp"
    }
  }
}
```

Example `.vscode/mcp.json` (or user `mcp.json`) entry for VS Code:

```json
{
  "servers": {
    "clipswarm": {
      "type": "http",
      "url": "https://clipswarm.ai/v1/mcp"
    }
  }
}
```

Example `mcp_config.json` entry for Google Antigravity:

```json
{
  "mcpServers": {
    "clipswarm": {
      "serverUrl": "https://clipswarm.ai/v1/mcp"
    }
  }
}
```

When the client connects, it discovers OAuth 2.1 metadata at `https://clipswarm.ai/.well-known/oauth-protected-resource/v1/mcp` and `https://clipswarm.ai/.well-known/oauth-authorization-server`, registers automatically via RFC 7591, and opens `https://clipswarm.ai/mcp/authorize` in the user's browser for approval.

## Option 2: Local stdio bridge (`npx -y clipswarm-mcp`)

Use this option when the MCP client requires a local `stdio` server (such as Cline's standard `cline_mcp_settings.json`, Claude Desktop, or headless CI).

### Prerequisites

- Node.js 20 or newer (`node --version`)
- A ClipSwarm API key (`sck_...`): ask the user to create one at `https://clipswarm.ai/dashboard` under **Integrations**.

### Configuration

Add this entry to the client's MCP settings JSON (for Cline: `cline_mcp_settings.json`; for Claude Desktop / Cursor / Windsurf: `mcpServers` config):

```json
{
  "mcpServers": {
    "clipswarm": {
      "command": "npx",
      "args": ["-y", "clipswarm-mcp"],
      "env": {
        "CLIPSWARM_API_KEY": "REPLACE_WITH_USER_API_KEY"
      }
    }
  }
}
```

Do not hardcode a placeholder key and assume it works: prompt the user for their `sck_...` API key from `https://clipswarm.ai/dashboard` under **Integrations** before testing authenticated calls.

### Optional environment variables

- `CLIPSWARM_URL`: Override the remote MCP endpoint (defaults to `https://clipswarm.ai/v1/mcp`). Non-loopback plain `http://` URLs are rejected.

## Verification

1. Verify the stdio bridge starts cleanly: `npx -y clipswarm-mcp --version`.
2. After configuring the client with either OAuth 2.1 or `CLIPSWARM_API_KEY`, call the read-only tool `list_platforms` or `get_credits` to confirm authentication succeeds.
3. Full setup guide and tool reference: `https://clipswarm.ai/mcp` (or machine-readable full docs at `https://clipswarm.ai/llms-full.txt`).
