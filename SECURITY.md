# Security Policy

## Supported Versions

Security fixes are applied to the latest published version of `clipswarm-mcp` on npm and the hosted ClipSwarm MCP endpoint at `https://clipswarm.ai/v1/mcp`.

## Security Architecture

- **Remote OAuth 2.1**: Enforces mandatory PKCE (`S256`), single-use authorization codes, rotating refresh tokens with reuse detection, and RFC 8707 resource indicator binding.
- **Credential storage**: OAuth access tokens, refresh tokens, and API keys (`sck_...`) are stored only as SHA-256 hashes on ClipSwarm servers.
- **Transport safety**: The local stdio bridge (`clipswarm-mcp`) refuses to send credentials over non-loopback plain `http://` URLs.
- **Tool safety annotations**: Every MCP tool declares `readOnlyHint`, `destructiveHint`, `idempotentHint`, and `openWorldHint`, and `schedule_post` previews before mutating unless `confirm: true` is passed.
- **Revocation**: Connected OAuth apps and API keys can be revoked at any time from `https://clipswarm.ai/dashboard` under **Integrations**.

## Reporting a Vulnerability

Please do not open public GitHub issues for security vulnerabilities. Email `contact@mergestorm.ai` with steps to reproduce and any relevant details. We will acknowledge receipt and follow up with a remediation timeline.
