import {
  buildLocalCursorMcpConfigJson,
  buildRemoteCursorMcpConfigJson,
  resolveMcpPublicUrl,
} from "@/lib/mcp/cursor-config";

export type DocBlock =
  | { t: "p"; text: string }
  | { t: "h2"; text: string; id: string }
  | { t: "code"; lang: string; code: string; file?: string }
  | { t: "note"; tone: "info" | "warn" | "tip"; text: string }
  | { t: "list"; items: string[] }
  | { t: "steps"; items: string[] }
  | { t: "table"; head: string[]; rows: string[][] };

/** Public origin for Connect MCP examples (AVACORE_PUBLIC_URL when set). */
const docsMcpPublicUrl = resolveMcpPublicUrl({
  envUrl:
    process.env.NEXT_PUBLIC_AVACORE_PUBLIC_URL ||
    process.env.AVACORE_PUBLIC_URL,
  fallback: "https://your-app.vercel.app",
});

const docsRemoteMcpJson = buildRemoteCursorMcpConfigJson({
  apiKey: "ac_...",
  publicUrl: docsMcpPublicUrl,
}).trim();

const docsLocalMcpJson = buildLocalCursorMcpConfigJson({
  apiKey: "ac_...",
  baseUrl: "http://localhost:3000",
  publicUrl: "http://localhost:3000",
}).trim();

export type DocPage = {
  slug: string;
  title: string;
  lead: string;
  section: string;
  updated: string;
  blocks: DocBlock[];
};

export const docSections = [
  "Getting started",
  "Core concepts",
  "Deploying",
  "Integrate",
  "Reference",
] as const;

/** Flatten page text for client-side docs search. */
export function flattenDocText(page: DocPage): string {
  const parts = [page.title, page.lead, page.section];
  for (const b of page.blocks) {
    switch (b.t) {
      case "p":
      case "h2":
      case "note":
        parts.push(b.text);
        break;
      case "code":
        parts.push(b.code, b.lang, b.file ?? "");
        break;
      case "list":
      case "steps":
        parts.push(...b.items);
        break;
      case "table":
        parts.push(...b.head, ...b.rows.flat());
        break;
    }
  }
  return parts.join(" ").toLowerCase();
}

export const docs: DocPage[] = [
  {
    slug: "introduction",
    section: "Getting started",
    title: "Introduction",
    updated: "Nov 28, 2026",
    lead: "AvaCore turns a plain-English description into audited Solidity, simulates it, and deploys it from your own wallet.",
    blocks: [
      {
        t: "p",
        text: "AvaCore is built for founders, designers, and developers who need a real smart contract without maintaining a Solidity toolchain. You describe what you want; AvaCore composes it from audited OpenZeppelin building blocks, explains every function, and walks you through deployment.",
      },
      { t: "h2", id: "what-you-get", text: "What you get" },
      {
        t: "list",
        items: [
          "Readable Solidity composed from audited libraries — never generated freehand from scratch.",
          "A plain-English explanation beside every function and modifier.",
          "Automated safety checks before anything touches a chain.",
          "An animated simulation that shows how funds and permissions move.",
          "A typed SDK, ABI, and React hooks for your app.",
        ],
      },
      { t: "h2", id: "non-custodial", text: "Non-custodial by design" },
      {
        t: "p",
        text: "AvaCore never holds your private keys. Every deployment and admin action is signed in your own wallet, and the contract’s owner is the address you choose. You pay gas; we never custody funds.",
      },
      {
        t: "note",
        tone: "tip",
        text: "Start on a free testnet (Fuji, Sepolia, or Base Sepolia). Simulate real transactions there, then promote to mainnet once you’re confident. See [Wallet & networks](/docs/wallet-setup).",
      },
    ],
  },
  {
    slug: "authentication",
    section: "Getting started",
    title: "Authentication",
    updated: "Nov 28, 2026",
    lead: "Email one-time codes keep chats, deployments, and MCP keys private to your account. Wallet connect stays separate for signing.",
    blocks: [
      {
        t: "p",
        text: "AvaCore uses passwordless email OTP (via Resend). There is no Google/GitHub login and no password to remember. Sign up, sign in, and recover access all use a 6-digit code that expires in about 10 minutes and can only be used once.",
      },
      { t: "h2", id: "flows", text: "Flows" },
      {
        t: "steps",
        items: [
          "Sign up — enter email → receive code → verify → session cookie is set.",
          "Sign in — enter email → receive code → verify → session cookie is set.",
          "Recover access — same OTP path when you need a fresh session (there is no password to reset).",
          "Sign out — clears the httpOnly session cookie and revokes the server session.",
        ],
      },
      { t: "h2", id: "privacy", text: "What stays private" },
      {
        t: "list",
        items: [
          "Chat history and sessions",
          "Deployment registry rows",
          "MCP API keys (and prep sessions owned by those keys)",
        ],
      },
      {
        t: "note",
        tone: "tip",
        text: "Your browser wallet is still required to deploy and pay gas. Connecting a wallet does not log you in; signing in does not replace the wallet.",
      },
      { t: "h2", id: "env", text: "Environment setup" },
      {
        t: "table",
        head: ["Variable", "Purpose"],
        rows: [
          ["RESEND_API_KEY", "Send verification and recovery emails"],
          ["AUTH_EMAIL_FROM", "From address (dev: onboarding@resend.dev)"],
          ["AUTH_SECRET", "Peppers OTP and session hashes (openssl rand -base64 32)"],
          ["AUTH_CODE_TTL_MINUTES", "Optional OTP lifetime (default 10)"],
          ["AUTH_SESSION_DAYS", "Optional session lifetime (default 30)"],
        ],
      },
      {
        t: "note",
        tone: "warn",
        text: "For production, verify a sending domain in the Resend dashboard and set AUTH_EMAIL_FROM to an address on that domain. The test sender only works for limited development use.",
      },
      { t: "h2", id: "protect", text: "Protected surfaces" },
      {
        t: "p",
        text: "Dashboard, chat, deploy, deployments, settings, and related APIs require a valid session. Landing, docs, and sign-in/up/recover stay public. MCP tool routes authenticate with your Bearer API key (which is owned by your user).",
      },
    ],
  },
  {
    slug: "quickstart",
    section: "Getting started",
    title: "Quickstart",
    updated: "Nov 28, 2026",
    lead: "Sign in, connect your wallet, fund a testnet, and deploy your first contract in minutes.",
    blocks: [
      {
        t: "note",
        tone: "info",
        text: "First sign in with email OTP (see [Authentication](/docs/authentication)). Then: Connect wallet → Approve → Switch network → Sign the deploy. AvaCore never stores your keys; your wallet signs and pays gas.",
      },
      { t: "h2", id: "sign-in", text: "0. Sign in" },
      {
        t: "p",
        text: "Open Sign up or Sign in, enter your email, and verify the one-time code. Chats, deployments, and MCP keys are stored under that account.",
      },
      { t: "h2", id: "connect", text: "1. Connect your wallet" },
      {
        t: "p",
        text: "Open the app and click Connect wallet in the top bar (RainbowKit). Approve the connection request in your wallet extension or mobile app.",
      },
      {
        t: "note",
        tone: "warn",
        text: "If you see “Wallet not connected” or “Connect your wallet to continue,” open Connect wallet again and approve the prompt. Deploy gates stay blocked until a wallet is connected.",
      },
      { t: "h2", id: "network", text: "2. Switch to a testnet" },
      {
        t: "p",
        text: "Use the network control in the top bar (or the deploy panel’s Switch network) so your wallet matches the target chain — typically Avalanche Fuji (43113), Ethereum Sepolia (11155111), or Base Sepolia (84532).",
      },
      {
        t: "steps",
        items: [
          "Choose the testnet you plan to deploy on.",
          "If your wallet is on the wrong chain, approve the switch when prompted.",
          "Confirm the UI shows the same network as your wallet.",
        ],
      },
      { t: "h2", id: "funds", text: "3. Get testnet funds" },
      {
        t: "p",
        text: "You need a small amount of native gas token on that testnet. Use a faucet, then return to AvaCore. Full links live on [Wallet & networks](/docs/wallet-setup) and [Supported networks](/docs/networks).",
      },
      {
        t: "list",
        items: [
          "[Avalanche Fuji faucet](https://faucet.avax.network/)",
          "[Alchemy Sepolia faucet](https://www.alchemy.com/faucets/ethereum-sepolia)",
          "[Alchemy Base Sepolia faucet](https://www.alchemy.com/faucets/base-sepolia)",
        ],
      },
      { t: "h2", id: "describe", text: "4. Describe your contract" },
      {
        t: "p",
        text: "Open Chat and describe the contract as you would to a colleague. Be specific about supply, prices, roles, and who receives funds.",
      },
      {
        t: "code",
        lang: "text",
        code: "An ERC-20 called Orbit with 100M fixed supply.\nHolders can burn their tokens. The owner can't mint more.",
      },
      { t: "h2", id: "review", text: "5. Review the code" },
      {
        t: "p",
        text: "AvaCore returns the Solidity source with a safety summary. Ask follow-up questions or request changes in the same conversation.",
      },
      { t: "h2", id: "deploy", text: "6. Deploy" },
      {
        t: "p",
        text: "Open Deploy, choose your testnet, pass the safety gates, and confirm the transaction in your wallet. The pipeline compiles, checks, deploys, and verifies the source on the block explorer.",
      },
      {
        t: "note",
        tone: "warn",
        text: "Mainnet deployments stay locked until you explicitly acknowledge the risks shown on the deployment page. Your wallet still signs and pays real gas on mainnet.",
      },
    ],
  },
  {
    slug: "wallet-setup",
    section: "Getting started",
    title: "Wallet & networks",
    updated: "Nov 28, 2026",
    lead: "Connect, switch networks, fund a testnet, and fix the “Wallet not connected” state.",
    blocks: [
      {
        t: "p",
        text: "AvaCore is non-custodial. Your browser wallet (via RainbowKit / wagmi) signs every deployment and pays gas. We never see or store private keys.",
      },
      { t: "h2", id: "connect-wallet", text: "Connect wallet" },
      {
        t: "steps",
        items: [
          "In the app top bar, click Connect wallet.",
          "Pick your wallet (browser extension, WalletConnect, etc.).",
          "Approve the connection request in the wallet UI.",
          "Confirm your address appears in the top bar.",
        ],
      },
      {
        t: "note",
        tone: "tip",
        text: "You can also manage the connected account from Settings. Disconnecting only ends the browser session — it does not affect on-chain ownership.",
      },
      { t: "h2", id: "not-connected", text: "If you see “Wallet not connected”" },
      {
        t: "list",
        items: [
          "Click Connect wallet and approve the prompt — deploy gates require a live session.",
          "Unlock your wallet extension if it is locked or on a different browser profile.",
          "Refresh the page after approving if the UI still shows disconnected.",
          "Rejecting the connection leaves gates blocked with “Connect your wallet to continue.”",
        ],
      },
      { t: "h2", id: "switch-network", text: "Switch network" },
      {
        t: "p",
        text: "Your wallet must match the chain the contract was compiled for. Use Switch network in the top bar or deploy panel when you see a wrong-network warning.",
      },
      {
        t: "table",
        head: ["Testnet", "Chain ID", "Native gas"],
        rows: [
          ["Avalanche Fuji", "43113", "AVAX"],
          ["Ethereum Sepolia", "11155111", "ETH"],
          ["Base Sepolia", "84532", "ETH"],
        ],
      },
      {
        t: "note",
        tone: "warn",
        text: "If the UI says your wallet is on the wrong network, approve the chain switch in your wallet. Deploy stays blocked until the chain IDs match.",
      },
      { t: "h2", id: "faucets", text: "Get testnet funds" },
      {
        t: "p",
        text: "Fund the same address you connect in AvaCore. Faucets are free but rate-limited; try an alternate if one is dry.",
      },
      {
        t: "h2",
        id: "faucet-fuji",
        text: "Avalanche Fuji (AVAX)",
      },
      {
        t: "list",
        items: [
          "[Avalanche faucet](https://faucet.avax.network/)",
          "[Chainlink Fuji faucet](https://faucets.chain.link/fuji)",
          "[QuickNode Fuji faucet](https://faucet.quicknode.com/avalanche/fuji)",
        ],
      },
      {
        t: "h2",
        id: "faucet-sepolia",
        text: "Ethereum Sepolia (ETH)",
      },
      {
        t: "list",
        items: [
          "[Alchemy Sepolia faucet](https://www.alchemy.com/faucets/ethereum-sepolia)",
          "[Google Cloud Web3 faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia)",
          "[QuickNode Sepolia faucet](https://faucet.quicknode.com/ethereum/sepolia)",
        ],
      },
      {
        t: "h2",
        id: "faucet-base",
        text: "Base Sepolia (ETH)",
      },
      {
        t: "list",
        items: [
          "[Alchemy Base Sepolia faucet](https://www.alchemy.com/faucets/base-sepolia)",
          "[Base docs faucet list](https://docs.base.org/chain/network-faucets)",
        ],
      },
      { t: "h2", id: "gas", text: "Who pays gas?" },
      {
        t: "p",
        text: "You do. AvaCore estimates gas before you sign; the wallet popup shows the fee. Rejecting the prompt cancels the deploy — nothing is sent on-chain.",
      },
      {
        t: "note",
        tone: "info",
        text: "Insufficient balance? Top up from a faucet (testnet) or transfer native tokens, then retry. See also the [deployment pipeline](/docs/deploying).",
      },
    ],
  },
  {
    slug: "how-it-works",
    section: "Core concepts",
    title: "How generation works",
    updated: "Nov 20, 2026",
    lead: "Why AvaCore composes contracts from templates instead of writing them freehand.",
    blocks: [
      {
        t: "p",
        text: "Freely generated Solidity is a liability: small mistakes can lock funds forever. AvaCore maps your description onto a catalog of audited templates and only configures parameters and extensions.",
      },
      {
        t: "table",
        head: ["Stage", "What happens"],
        rows: [
          ["Resolve", "Your description is matched to a template and extensions."],
          ["Configure", "Names, supply, prices and roles are filled in."],
          ["Compile", "solc 0.8.24 with optimizer, 200 runs."],
          ["Audit", "14 static checks, including reentrancy and access control."],
        ],
      },
      { t: "h2", id: "supported", text: "Supported templates" },
      {
        t: "list",
        items: [
          "ERC-20 tokens (burnable, capped, permit)",
          "ERC-721 and ERC-1155 collections with royalties",
          "Payment splitters and vaults",
          "Vesting schedules with cliffs",
          "Multisig treasuries",
        ],
      },
    ],
  },
  {
    slug: "safety-checks",
    section: "Core concepts",
    title: "Safety checks",
    updated: "Nov 18, 2026",
    lead: "The 14 checks every contract passes before it can be deployed.",
    blocks: [
      {
        t: "table",
        head: ["Check", "Severity", "Description"],
        rows: [
          ["Reentrancy", "Critical", "External calls follow checks-effects-interactions."],
          ["Access control", "Critical", "Admin functions are restricted to the owner role."],
          ["Integer bounds", "High", "Supply and price math cannot overflow."],
          ["Withdraw path", "High", "Users can always reclaim their own funds."],
          ["Pausable scope", "Medium", "Pausing never blocks withdrawals."],
          ["Events", "Low", "State changes emit indexable events."],
        ],
      },
      {
        t: "note",
        tone: "info",
        text: "A failing critical check blocks deployment. Lower-severity findings are shown with a plain-English fix.",
      },
    ],
  },
  {
    slug: "simulation",
    section: "Core concepts",
    title: "Contract simulation",
    updated: "Nov 28, 2026",
    lead: "Watch funds and permissions move through your contract before it goes live.",
    blocks: [
      {
        t: "p",
        text: "When AvaCore generates a contract, the AI also returns a walkthrough model stored with your draft and deployment. The Simulation page animates that model — real function names, balances, and pause/withdraw behavior for your contract — not a generic demo.",
      },
      {
        t: "list",
        items: [
          "Open from the Simulation tab (draft), the verified success screen, or a deployment detail.",
          "Play, pause, and step through each transaction.",
          "Older deployments without a stored model show a clean empty state instead of placeholder steps.",
        ],
      },
      {
        t: "note",
        tone: "info",
        text: "This animated walkthrough is separate from the deploy-time gas dry-run that checks your wallet can afford creation.",
      },
    ],
  },
  {
    slug: "deploying",
    section: "Deploying",
    title: "Deployment pipeline",
    updated: "Nov 28, 2026",
    lead: "The stages from draft to a verified contract on-chain — and the wallet gates that protect you.",
    blocks: [
      {
        t: "note",
        tone: "info",
        text: "Before you can deploy: wallet connected, wallet on the compile-target chain, enough native balance for gas, and (on Avalanche mainnet) an explicit risk acknowledgment. Details: [Wallet & networks](/docs/wallet-setup).",
      },
      { t: "h2", id: "stages", text: "Pipeline stages" },
      {
        t: "table",
        head: ["Stage", "Typical time"],
        rows: [
          ["Draft → Compiling → Compiled", "~4 s"],
          ["Safety checks", "~3 s"],
          ["Ready to deploy", "—"],
          ["Wallet confirm", "You sign"],
          ["Confirming tx", "2–15 s"],
          ["Verifying on-chain → Verified", "~20 s"],
        ],
      },
      { t: "h2", id: "prerequisites", text: "Wallet prerequisites" },
      {
        t: "steps",
        items: [
          "Connect wallet — otherwise gates show “Connect your wallet to continue.”",
          "Switch network so the wallet chain ID matches the compiled target (Fuji / Sepolia / Base Sepolia, etc.).",
          "Hold enough native gas; if balance is low, use a faucet then retry.",
          "Review the estimate, confirm immutability when asked, and approve the wallet popup.",
        ],
      },
      {
        t: "note",
        tone: "warn",
        text: "Rejecting the wallet prompt cancels the deploy. Wrong network or disconnected wallet blocks the flow until fixed — nothing is sent on-chain.",
      },
      { t: "h2", id: "gas", text: "Gas and fees" },
      {
        t: "p",
        text: "You pay network gas from your wallet. AvaCore shows an estimate before you sign. Testnet gas is free from faucets; mainnet uses real funds after you acknowledge risk.",
      },
      {
        t: "note",
        tone: "tip",
        text: "Faucet links for Fuji, Sepolia, and Base Sepolia are on [Supported networks](/docs/networks).",
      },
    ],
  },
  {
    slug: "networks",
    section: "Deploying",
    title: "Supported networks",
    updated: "Nov 28, 2026",
    lead: "Seven EVM networks, each with a free testnet — plus faucets for the chains you deploy to most.",
    blocks: [
      {
        t: "p",
        text: "Pick a testnet in the deploy flow, then switch your wallet to the same chain. Avalanche C-Chain mainnet stays locked until you acknowledge real-AVAX risk.",
      },
      {
        t: "table",
        head: ["Network", "Chain ID", "Testnet"],
        rows: [
          ["Ethereum", "1", "Sepolia (11155111)"],
          ["Base", "8453", "Base Sepolia (84532)"],
          ["Arbitrum One", "42161", "Arbitrum Sepolia (421614)"],
          ["Optimism", "10", "OP Sepolia (11155420)"],
          ["Polygon", "137", "Amoy (80002)"],
          ["Avalanche C-Chain", "43114", "Fuji (43113)"],
          ["BNB Chain", "56", "BSC Testnet (97)"],
        ],
      },
      { t: "h2", id: "switch", text: "Switching networks" },
      {
        t: "p",
        text: "Use Switch network in the app when your wallet is on the wrong chain. Approve the wallet prompt so the chain ID matches the compile target. Full walkthrough: [Wallet & networks](/docs/wallet-setup).",
      },
      { t: "h2", id: "faucets", text: "Testnet faucets" },
      {
        t: "table",
        head: ["Testnet", "Faucets"],
        rows: [
          [
            "Avalanche Fuji",
            "[Avalanche](https://faucet.avax.network/), [Chainlink](https://faucets.chain.link/fuji), [QuickNode](https://faucet.quicknode.com/avalanche/fuji)",
          ],
          [
            "Ethereum Sepolia",
            "[Alchemy](https://www.alchemy.com/faucets/ethereum-sepolia), [Google Cloud](https://cloud.google.com/application/web3/faucet/ethereum/sepolia), [QuickNode](https://faucet.quicknode.com/ethereum/sepolia)",
          ],
          [
            "Base Sepolia",
            "[Alchemy](https://www.alchemy.com/faucets/base-sepolia), [Base docs](https://docs.base.org/chain/network-faucets)",
          ],
        ],
      },
      {
        t: "note",
        tone: "info",
        text: "Fund the same address you connect in AvaCore. If one faucet is empty, try another from the list.",
      },
    ],
  },
  {
    slug: "sdk",
    section: "Integrate",
    title: "TypeScript SDK",
    updated: "Nov 21, 2026",
    lead: "Call your deployed contract from any TypeScript app with full types.",
    blocks: [
      { t: "code", lang: "bash", code: "npm install @avacore/sdk viem" },
      {
        t: "code",
        lang: "ts",
        file: "orbit.ts",
        code: 'import { createClient } from "@avacore/sdk";\nimport { orbit } from "./generated/orbit";\n\nconst client = createClient({ chain: "base" });\nconst balance = await client.read(orbit.balanceOf, ["0x7aF3…19bE"]);\nconsole.log(balance); // 1000000n',
      },
    ],
  },
  {
    slug: "react-hooks",
    section: "Integrate",
    title: "React hooks",
    updated: "Nov 21, 2026",
    lead: "Drop-in hooks for reading state and sending transactions.",
    blocks: [
      {
        t: "code",
        lang: "tsx",
        file: "MintButton.tsx",
        code: 'import { useWrite } from "@avacore/react";\nimport { lumenPass } from "./generated/lumen-pass";\n\nexport function MintButton() {\n  const { write, isPending } = useWrite(lumenPass.mint);\n  return <button onClick={() => write({ value: 20000000000000000n })}>\n    {isPending ? "Minting…" : "Mint pass"}\n  </button>;\n}',
      },
      {
        t: "note",
        tone: "info",
        text: "Hooks work with any wagmi-compatible wallet connector. Connect a wallet in your app the same way you do in AvaCore.",
      },
    ],
  },
  {
    slug: "connect-mcp",
    section: "Integrate",
    title: "Connect MCP",
    updated: "Nov 28, 2026",
    lead: "Connect Cursor to the deployed AvaCore MCP over Streamable HTTP. Describe a contract, confirm in chat, and deploy — AvaCore never asks for a private key.",
    blocks: [
      {
        t: "note",
        tone: "tip",
        text: "Remote MCP is available on this deployment at `/mcp`. Generate a key in Settings, paste the Cursor JSON, and start prompting.",
      },
      { t: "h2", id: "setup", text: "Connect in four steps" },
      {
        t: "steps",
        items: [
          "Sign in to AvaCore, open [Settings → MCP](/settings?tab=mcp), generate an API key, and copy it immediately. You will not be able to see it again. Keys belong to your account only.",
          "Copy the remote Cursor MCP config from that same page. It uses Streamable HTTP and sends your key in the `Authorization` header.",
          "In Cursor → Settings → MCP, add a new server and paste the JSON. Reload the server if Cursor asks.",
          "Ask Cursor for a Fuji vault (or any supported network) and follow the confirmation steps.",
        ],
      },
      {
        t: "note",
        tone: "warn",
        text: "If the key was rejected, generate a new one in Settings, on the MCP tab, and update the Cursor config. Do not guess a key.",
      },
      { t: "h2", id: "cursor-json", text: "Remote Cursor config" },
      {
        t: "p",
        text: "This is the production path. Replace `ac_...` with the key from Settings → MCP. The URL is your public AvaCore origin (`AVACORE_PUBLIC_URL`) plus `/mcp`.",
      },
      {
        t: "code",
        lang: "json",
        file: "mcp.json",
        code: docsRemoteMcpJson,
      },
      { t: "h2", id: "example", text: "Example in Cursor" },
      {
        t: "p",
        text: "Try a prompt like: “Create a vault contract where people can deposit and the owner can pause deposits, deploy on Fuji.”",
      },
      {
        t: "list",
        items: [
          "Cursor calls `generate_contract`. If a detail is missing, it asks you, then calls `generate_contract` again with the same `sessionId`.",
          "It calls `compile_contract`, shows a short summary, and asks you to reply yes in chat.",
          "After you agree, it calls `confirm_and_deploy` (or prepares a browser approval link when a wallet signature is required).",
          "It calls `get_integration_pack` when you need ABI helpers and env snippets.",
        ],
      },
      { t: "h2", id: "failures", text: "When something goes wrong" },
      {
        t: "list",
        items: [
          "Key rejected: generate a new key in Settings → MCP and update the Cursor header.",
          "Unsupported chain: choose Avalanche Fuji (43113, testnet), Ethereum Sepolia (11155111, testnet), Base Sepolia (84532, testnet), or Avalanche C-Chain (43114, mainnet, real AVAX).",
          "Compile failed once: the MCP can regenerate once with that error attached.",
          "Compile failed again: tell Cursor what to change. It will not retry the same error again.",
          "Expired approval link: “This approval link is no longer valid. Ask for a new one and I’ll prepare a fresh link.”",
          "Confirm in chat: reply “yes, deploy” and Cursor calls `confirm_and_deploy`. Never paste a private key into chat.",
        ],
      },
      { t: "h2", id: "local", text: "Local development (optional)" },
      {
        t: "p",
        text: "For local work you can still use stdio. Run `npm install --prefix mcp`, start the app with `npm run dev`, then `npm run mcp:config` for an absolute launcher path. Keep remote HTTP as the default for demos and production.",
      },
      {
        t: "code",
        lang: "json",
        file: "mcp.local.json",
        code: docsLocalMcpJson,
      },
    ],
  },
  {
    slug: "api",
    section: "Reference",
    title: "REST API",
    updated: "Nov 28, 2026",
    lead: "Browser APIs require a signed-in session cookie. MCP tools use a Bearer API key.",
    blocks: [
      {
        t: "table",
        head: ["Method", "Endpoint", "Description"],
        rows: [
          ["POST", "/api/auth/request-code", "Send email OTP (signup | signin | recovery)"],
          ["POST", "/api/auth/verify-code", "Verify OTP and set session cookie"],
          ["POST", "/api/auth/logout", "Revoke session and clear cookie"],
          ["GET", "/api/auth/me", "Current authenticated user"],
          ["GET", "/api/deployments", "List deployments for the signed-in user"],
          ["GET", "/api/deployments/:id", "Get one owned deployment"],
          ["POST", "/api/chat", "Generate a contract (history scoped to user)"],
          ["POST", "/api/deployments", "Persist a verified deployment for the user"],
          ["GET/POST", "/api/mcp/keys", "List or mint MCP keys for the signed-in user"],
        ],
      },
      {
        t: "note",
        tone: "info",
        text: "Private browser routes use the httpOnly `ac_session` cookie. MCP Cursor tools use `Authorization: Bearer ac_…` instead.",
      },
    ],
  },
  {
    slug: "faq",
    section: "Reference",
    title: "FAQ",
    updated: "Nov 28, 2026",
    lead: "Answers to the questions we hear most — including wallet and network issues.",
    blocks: [
      { t: "h2", id: "own", text: "Who owns the contract?" },
      {
        t: "p",
        text: "You do. The deployer and owner is the wallet you sign with. AvaCore has no admin rights.",
      },
      { t: "h2", id: "auth-vs-wallet", text: "Is email login the same as my wallet?" },
      {
        t: "p",
        text: "No. Email OTP authenticates your AvaCore account (chats, registry, MCP keys). The wallet only signs on-chain transactions. See [Authentication](/docs/authentication).",
      },
      { t: "h2", id: "forgot-password", text: "I forgot my password — how do I get back in?" },
      {
        t: "p",
        text: "There is no password. Open Recover access (or Sign in) and request a new email code.",
      },
      { t: "h2", id: "wallet-connected", text: "What if I see “Wallet not connected”?" },
      {
        t: "p",
        text: "Click Connect wallet in the top bar and approve the request. Deploy and ownership checks stay blocked with “Connect your wallet to continue” until a session is active. See [Wallet & networks](/docs/wallet-setup).",
      },
      { t: "h2", id: "wrong-network", text: "Why does it say I’m on the wrong network?" },
      {
        t: "p",
        text: "Your wallet chain must match the chain the contract was compiled for. Use Switch network and approve the wallet prompt for Fuji (43113), Sepolia (11155111), Base Sepolia (84532), or another supported target.",
      },
      { t: "h2", id: "who-pays-gas", text: "Who pays gas?" },
      {
        t: "p",
        text: "You do — from the connected wallet. AvaCore estimates fees before you sign; rejecting the popup cancels the transaction.",
      },
      { t: "h2", id: "testnet-funds", text: "How do I get testnet funds?" },
      {
        t: "p",
        text: "Use a faucet for your target testnet, then fund the same address you connect in the app. Links: [Supported networks](/docs/networks).",
      },
      { t: "h2", id: "upgrade", text: "Can I change a contract after deploying?" },
      {
        t: "p",
        text: "Deployed contracts are immutable. Deploy a new version and migrate, or choose an upgradeable template up front.",
      },
      { t: "h2", id: "audit", text: "Is this a substitute for a professional audit?" },
      {
        t: "p",
        text: "For high-value contracts, no. Our checks catch common issues; for large treasuries we recommend an independent audit.",
      },
    ],
  },
];
