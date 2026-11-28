# AvaCore MCP

Connect Cursor to AvaCore. You describe a contract. The MCP asks for anything missing, generates it, compiles it, and helps you deploy. AvaCore never asks for a private key.

**Production path:** Streamable HTTP against the deployed app (`POST /mcp`) with your API key in the `Authorization` header. Stdio remains available for local development.

## Connect (deployed app)

1. Sign in to AvaCore → [Settings → MCP](/settings?tab=mcp).
2. Generate an API key and copy it immediately. It is not shown again.
3. Copy the remote Cursor JSON from that page (URL + Bearer header).
4. Cursor → Settings → MCP → add the server and paste the JSON. Reload if asked.

Example remote config:

```json
{
  "mcpServers": {
    "avacore": {
      "url": "https://your-app.vercel.app/mcp",
      "headers": {
        "Authorization": "Bearer ac_..."
      }
    }
  }
}
```

Replace the origin with your public AvaCore URL (`AVACORE_PUBLIC_URL`). Full product docs: [/docs/connect-mcp](/docs/connect-mcp).

## Example

In Cursor, with the AvaCore MCP enabled:

> Create a vault contract where people can deposit and the owner can pause deposits, deploy on Fuji.

The assistant should:

1. Call `generate_contract`. If a detail is missing, it asks you, then calls `generate_contract` again with the same `sessionId`.
2. Call `compile_contract`.
3. Show a short summary and ask you to confirm in this chat (e.g. “yes, deploy”).
4. Call `confirm_and_deploy` with `confirmed=true`, or prepare a browser approval link when a wallet signature is required.
5. Call `get_integration_pack` when you need helpers.

If the compiler fails, it explains the error and may regenerate once. It will not loop. If you name an unsupported chain, it lists Fuji, Sepolia, Base Sepolia, and Avalanche C-Chain and waits for a choice.

## Local development (stdio)

Optional when running the app on your machine:

1. `npm install --prefix mcp`
2. `npm run dev` (from the app root)
3. Generate a key in Settings → MCP
4. `npm run mcp:config` for the absolute launcher path, then paste into Cursor

The stdio launcher runs `node` with the absolute path to `mcp/bin/avacore-mcp.mjs`.

## Local checks

From the repo root, with `npm run dev` already running:

```bash
npm run test:mcp-verify
```

That asserts the message catalog, history restore, prep-draft parser, MCP smoke (`node mcp/scripts/smoke.mjs`), Settings copy-once, and the `/deploy?prep=` handoff.

## HTTP service

```bash
npm run mcp:http
```

Listens on `http://127.0.0.1:8787/mcp` (or `PORT` / `MCP_HTTP_PORT`). Send the same API key as `Authorization: Bearer ac_...`.

### Vercel (multi-service)

The `mcp` service is public at `POST /mcp` on the same project domain. It calls the Next.js `app` service over an internal binding (`AVACORE_BASE_URL` — do not set that env yourself).

Set these on the **app** service in the Vercel dashboard:

| Variable | Purpose |
| --- | --- |
| `AVACORE_PUBLIC_URL` | Public site origin for approval links and Settings MCP config (e.g. `https://your-app.vercel.app`) |
| Plus the usual app secrets (`DATABASE_URL`, `AI_*`, …) |

Remote clients: `POST https://your-app.vercel.app/mcp` with `Authorization: Bearer ac_...`.
