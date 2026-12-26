# ClipSwarm MCP

[![npm version](https://img.shields.io/npm/v/clipswarm-mcp.svg)](https://www.npmjs.com/package/clipswarm-mcp)
[![CI](https://github.com/marginsystems/clipswarm-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/marginsystems/clipswarm-mcp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Official MCP server for [ClipSwarm](https://clipswarm.ai) (clipswarm.ai), by Margin Systems.

[![ClipSwarm MCP server on Glama](https://glama.ai/mcp/servers/marginsystems/clipswarm-mcp/badges/card.svg)](https://glama.ai/mcp/servers/marginsystems/clipswarm-mcp)

Connect any MCP-compatible AI agent (Claude Code, Claude Desktop, Claude.ai, Cursor, Google Antigravity, Codex, Windsurf, Cline, ChatGPT Connectors) to [ClipSwarm](https://clipswarm.ai) to turn YouTube, Kick, Twitch, and Rumble streams into captioned vertical shorts across 20 languages, talk directly to ClipSwarm's vision-capable AI clip editor, manage persistent creator memory, schedule social posts, and create public share links.

| | |
| --- | --- |
| Docs & setup page | [`https://clipswarm.ai/mcp`](https://clipswarm.ai/mcp) |
| Remote server (OAuth 2.1) | `https://clipswarm.ai/v1/mcp` |
| Local stdio bridge (API key) | `npx -y clipswarm-mcp` |
| Official MCP Registry name | `ai.clipswarm/mcp` |
| npm | [`clipswarm-mcp`](https://www.npmjs.com/package/clipswarm-mcp) |
| Machine-readable LLM docs | [`llms.txt`](https://clipswarm.ai/llms.txt) · [`llms-full.txt`](https://clipswarm.ai/llms-full.txt) · [`server-card.json`](https://clipswarm.ai/.well-known/mcp/server-card.json) |

> Not to be confused with other projects named "clipswarm": this is the official server for ClipSwarm at [clipswarm.ai](https://clipswarm.ai). It is not the npm package `clipswarm` and has no token or coin.

## Quick start (Remote HTTP + OAuth 2.1, recommended)

ClipSwarm hosts a Remote Streamable HTTP MCP server at `https://clipswarm.ai/v1/mcp` with full OAuth 2.1 + PKCE discovery (`RFC 9728` / `RFC 8414` / `RFC 7591`). No API key needed.

### Claude Code

```bash
claude mcp add --transport http clipswarm https://clipswarm.ai/v1/mcp
```

Run `/mcp` inside Claude Code and approve ClipSwarm in your browser.

### Claude.ai / Claude Desktop / ChatGPT Connectors

Add a custom connector pointing to:

```text
https://clipswarm.ai/v1/mcp
```

OAuth discovery and Dynamic Client Registration run automatically.

### Cursor

Add to `~/.cursor/mcp.json` (or `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "clipswarm": {
      "url": "https://clipswarm.ai/v1/mcp"
    }
  }
}
```

### VS Code

Add to `.vscode/mcp.json` (or user `mcp.json`):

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

### Google Antigravity

Add to `mcp_config.json`:

```json
{
  "mcpServers": {
    "clipswarm": {
      "serverUrl": "https://clipswarm.ai/v1/mcp"
    }
  }
}
```

### Gemini CLI

```bash
gemini extensions install https://github.com/marginsystems/clipswarm-mcp
```

## Local stdio bridge (`npx -y clipswarm-mcp`)

For MCP clients or directories that require a local `stdio` server (or headless CI / API-key auth), use `clipswarm-mcp`:

1. Create an API key (`sck_...`) in `https://clipswarm.ai/dashboard` under **Integrations**.
2. Add the stdio server to your client:

### Claude Code (stdio)

```bash
claude mcp add clipswarm -e CLIPSWARM_API_KEY=sck_... -- npx -y clipswarm-mcp
```

### Claude Desktop / Cursor / Windsurf / Cline (`mcpServers` JSON)

For Cline, add this entry to `cline_mcp_settings.json`:

```json
{
  "mcpServers": {
    "clipswarm": {
      "command": "npx",
      "args": ["-y", "clipswarm-mcp"],
      "env": {
        "CLIPSWARM_API_KEY": "sck_..."
      }
    }
  }
}
```

### Codex CLI

```bash
codex mcp add clipswarm --env CLIPSWARM_API_KEY=sck_... -- npx -y clipswarm-mcp
```

### Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `CLIPSWARM_API_KEY` | Yes (stdio) | ClipSwarm API key (`sck_...`). Also reads `STORMCLIP_KEY` or `~/.config/clipswarm/config.json`. |
| `CLIPSWARM_URL` | No | Custom MCP endpoint URL. Defaults to `https://clipswarm.ai/v1/mcp`. |

## Available tools

Every tool includes MCP tool annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) for safe client approval prompts.

### Create & monitor jobs
- `create_job`: Start clipping a YouTube video, a Kick, Twitch or Rumble VOD, or a Kick or Twitch clip, with optional count, length, instructions, and brand.
- `get_job`: Read a job's current stage and clip count.
- `wait_job`: Bounded wait (default 40s, max 50s, under the 60s an MCP client gives a call) that returns as soon as the job becomes `ready` or `failed`.
- `list_jobs`, `get_credits`, `list_platforms`, `list_brands`: Inspect account jobs, credit balance, supported platforms, and brands.

### Persistent creator memory
- `remember`, `list_memories`, `update_memory`, `forget_memory`: Save, read, update, or remove per-brand notes (`moments`, `avoid`, `phrase`, `style`, `about`) that ClipSwarm applies automatically on every future live stream, VOD, or upload.
- `remember_spelling`, `list_spellings`: Save custom spellings for names, handles, and terms so captions spell them accurately on future jobs.

### Inspect & edit clips
- `ask_editor`: Chat directly with ClipSwarm's built-in vision-capable AI clip editor to inspect frames, resize/reframe layouts (fit, crop, stacked facecam, each looked at on the clip's own footage before it renders), tighten cuts, add meme edits (punch-ins, shakes, pop text, stickers, custom GIFs, sound effects), fix captions, or rewrite copy in one natural-language turn. Answers within about 40s: the reply, or `status: "working"` with an ask id while the turn goes on.
- `wait_editor`: Bounded wait (about 40s) for an `ask_editor` request that answered `status: "working"`, by the threadId and ask id it gave. Free, and it never starts a turn.
- `list_clips`, `read_clips`, `read_transcript`, `review_stream`: Read clips, full transcripts, silence markers, and stream feedback.
- `add_clips`, `add_clip_range`, `trim_clip`, `render_clip`, `rename_clip`, `set_review`, `remove_clip`, `voice_check`: Direct clip cutting (including spliced clips), layout, streamer voice check, and review controls.
- `wait_clips`: Bounded wait (about 40s) for an `add_clips` request that answered `status: "picking"`, by the ask id it gave. Free, and it never picks.
- `wait_renders`: Bounded wait (about 40s) for a clip's new files after a trim, layout or caption fix: answers `done` once they are made and the clip check has listened, or what is still being made. Free.
- `stream_layout`: What the OBS plugin reported about a tracked stream's layout, which clips it frames, and whether a clean facecam track was recorded. Free.
- `list_caption_words`, `edit_captions`, `fix_captions`: Caption word fixes, timing offsets, styling, and bleep/blur toggles.
- `set_music`, `new_music`, `remove_music`: Background music and voice only sound. New generated tracks (`set_music`, `new_music`) are priced in credits first and run only when called again with `confirm: true`; a new voice only file (`remove_music`) is priced first and runs only when called again with `confirm: true` and `credits` set to the quote's `totalCredits`. Turning music off, changing only its level, or `remove_music` with `on: false` needs no quote. Turning voice only on again over a file the clip still has reuses that file, charges only the render, and needs no `confirm: true`.
- `get_copy`, `rewrite_copy`, `write_copy`, `research_tags`, `suggest_posting_plan`: Platform-specific titles, descriptions, hashtags, and suggested post times.

### Download, share & schedule
- `get_downloads`: Download URLs and upload copy for every rendered clip and platform.
- `create_share_link`, `list_share_links`, `revoke_share_link`: Public view-only clip watch pages (`/w/<token>`).
- `list_connected_accounts`, `list_schedule`, `schedule_post`, `cancel_post`: Inspect connected social accounts and schedule posts (`schedule_post` previews first until `confirm: true`, and `at: "now"` posts at once; `list_schedule` lists upcoming posts first, 30 by default and up to 100, with each live post's URL).
- `get_stats`: Engagement stats by clip or brand.
- `set_live_source`: Set where a job's full stream lives, for the creator credit watermark.

## Try it on Glama

ClipSwarm is listed on [Glama](https://glama.ai/mcp/servers/marginsystems/clipswarm-mcp). There you can browse the server's tools, check its quality score, and test it online with the [MCP Inspector](https://glama.ai/mcp/inspector).

## Security & privacy

- Remote OAuth 2.1 uses mandatory PKCE (`S256`), single-use authorization codes, rotating refresh tokens with reuse detection, and RFC 8707 resource binding.
- Access and refresh tokens (`cso_at_...` / `cso_rt_...`) and API keys (`sck_...`) are stored only as SHA-256 hashes.
- The stdio bridge refuses to transmit credentials over non-loopback plain `http://`.

## Development

The bridge has no runtime dependencies and needs Node 20 or newer.

```bash
npm test
node bin/clipswarm-mcp.mjs --version
```

## Links

- ClipSwarm MCP page: https://clipswarm.ai/mcp
- ClipSwarm: https://clipswarm.ai
- LLM docs: https://clipswarm.ai/llms.txt and https://clipswarm.ai/llms-full.txt
- MCP Server Card: https://clipswarm.ai/.well-known/mcp/server-card.json
- Dashboard and API keys: https://clipswarm.ai/dashboard
- Glama connector: https://glama.ai/mcp/connectors/ai.clipswarm/mcp
- [ClipSwarm setup steps and example requests on MCP Server List](https://mcpserverlist.dev/servers/clipswarm)
- Issues: https://github.com/marginsystems/clipswarm-mcp/issues

## License

MIT, Margin Systems. See [LICENSE](LICENSE).
