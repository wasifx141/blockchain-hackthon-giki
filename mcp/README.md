# AvaCore MCP

Connect Cursor to AvaCore. You describe a contract. The MCP asks for anything missing, generates it, compiles it, and returns an approval link. You connect a wallet in the browser and sign. AvaCore never asks for a private key.

Stdio is the path to use in Cursor. Streamable HTTP (`npm run mcp:http`, port 8787) is optional and is not required for local Cursor.

## One-time setup

1. Install this package from the repo root:

   ```bash
   npm install --prefix mcp
   ```

2. Start AvaCore:

   ```bash
   npm run dev
   ```

3. Generate an API key in [Settings → MCP](http://localhost:3000/settings?tab=mcp) and copy it immediately. It is not shown again. Revoke from that same tab when you need to rotate.

4. Print the Cursor config for this machine:

   ```bash
   npm run mcp:config
   ```

5. Cursor → Settings → MCP → Add new MCP server, and paste the JSON. Replace `ac_...` with the key you copied. Reload the server.

The config runs `node` with the absolute path to `mcp/bin/avacore-mcp.mjs`. It does not depend on Cursor's working directory. Full product docs: [/docs/connect-mcp](http://localhost:3000/docs/connect-mcp).

## Example

In Cursor, with the AvaCore MCP enabled:

> Create a vault contract where people can deposit and the owner can pause deposits, deploy on Fuji.

The assistant should:

1. Call `generate_contract`. If a detail is missing, it asks you, then calls `generate_contract` again with the same `sessionId`.
2. Call `compile_contract`.
3. Show a short summary and ask you to confirm in this chat (e.g. “yes, deploy”).
4. Call `confirm_and_deploy` with `confirmed=true` — deploys from AvaCore’s server `PRIVATE_KEY`. No browser.
5. Call `get_integration_pack`.

You should not need to open the website. `prepare_deployment` (browser wallet link) is only a fallback if `PRIVATE_KEY` is missing or you ask for the wallet UI.

If the compiler fails, it explains the error and may regenerate once. It will not loop. If you name an unsupported chain, it lists Fuji, Sepolia, Base Sepolia, and Avalanche C-Chain and waits for a choice.

**Server deploy:** set `PRIVATE_KEY` (0x-prefixed) in `.env.local` and fund that address on the target testnet. Mainnet also requires an explicit risk acknowledgement (`confirmMainnet=true`).

## Local checks

From the repo root, with `npm run dev` already running:

```bash
npm run test:mcp-verify
```

That asserts the message catalog, history restore, prep-draft parser, MCP smoke (`node mcp/scripts/smoke.mjs`), Settings copy-once, and the `/deploy?prep=` handoff. The smoke part uses a fake AvaCore app and does not call a live model. A real Cursor conversation still needs a key and a wallet.

## Optional HTTP

```bash
npm run mcp:http
```

Listens on `http://127.0.0.1:8787/mcp` (or `PORT` / `MCP_HTTP_PORT`). Send the same API key as `Authorization: Bearer ac_...`. Prefer stdio unless you have a reason to run it remotely.

### Vercel (multi-service)

The `mcp` service is public at `POST /mcp` on the same project domain. It calls the Next.js `app` service over an internal binding (`AVACORE_BASE_URL` — do not set that env yourself).

Set these on the **app** service in the Vercel dashboard:

| Variable | Purpose |
| --- | --- |
| `AVACORE_PUBLIC_URL` | Public site origin for approval links (e.g. `https://your-app.vercel.app`) |
| Plus the usual app secrets (`DATABASE_URL`, `AI_*`, `PRIVATE_KEY`, …) |

Remote clients: `POST https://your-app.vercel.app/mcp` with `Authorization: Bearer ac_...`.
