export type DocBlock =
  | { t: "p"; text: string }
  | { t: "h2"; text: string; id: string }
  | { t: "code"; lang: string; code: string; file?: string }
  | { t: "note"; tone: "info" | "warn"; text: string }
  | { t: "list"; items: string[] }
  | { t: "table"; head: string[]; rows: string[][] };

export type DocPage = { slug: string; title: string; lead: string; section: string; updated: string; blocks: DocBlock[] };

export const docSections = ["Getting started", "Core concepts", "Deploying", "Integrate", "Reference"] as const;

export const docs: DocPage[] = [
  {
    slug: "introduction", section: "Getting started", title: "Introduction", updated: "Nov 24, 2026",
    lead: "ChainPilot turns a plain-English description into audited Solidity, simulates it, and deploys it from your own wallet.",
    blocks: [
      { t: "p", text: "ChainPilot is built for founders, designers and developers who need a real smart contract but don't want to maintain a Solidity toolchain. You describe what you want; ChainPilot composes it from audited OpenZeppelin building blocks, explains every function, and walks you through deployment." },
      { t: "h2", id: "what-you-get", text: "What you get" },
      { t: "list", items: ["Readable Solidity composed from audited libraries, never generated from scratch.", "A plain-English explanation beside every function and modifier.", "Automated safety checks before anything touches a chain.", "An animated simulation that shows how funds and permissions move.", "A typed SDK, ABI and React hooks for your app."] },
      { t: "h2", id: "non-custodial", text: "Non-custodial by design" },
      { t: "p", text: "ChainPilot never holds your private keys. Every deployment and admin action is signed in your own wallet, and the contract's owner is the address you choose." },
      { t: "note", tone: "info", text: "Every network has a free testnet. We recommend deploying there first, simulating real transactions, and promoting to mainnet once you're confident." },
    ],
  },
  {
    slug: "quickstart", section: "Getting started", title: "Quickstart", updated: "Nov 26, 2026",
    lead: "Deploy your first contract to a testnet in under five minutes.",
    blocks: [
      { t: "h2", id: "describe", text: "1. Describe your contract" },
      { t: "p", text: "Open Chat and describe the contract as you would to a colleague. Be specific about supply, prices, roles and who receives funds." },
      { t: "code", lang: "text", code: "An ERC-20 called Orbit with 100M fixed supply.\nHolders can burn their tokens. The owner can't mint more." },
      { t: "h2", id: "review", text: "2. Review the code" },
      { t: "p", text: "ChainPilot returns the Solidity source with a safety summary. Ask follow-up questions or request changes in the same conversation." },
      { t: "h2", id: "deploy", text: "3. Deploy" },
      { t: "p", text: "Click Deploy this contract, choose a testnet, and confirm the transaction in your wallet. The pipeline compiles, checks, deploys and verifies the source on the block explorer." },
      { t: "note", tone: "warn", text: "Mainnet deployments stay locked until you explicitly acknowledge the risks shown in the deployment page." },
    ],
  },
  {
    slug: "how-it-works", section: "Core concepts", title: "How generation works", updated: "Nov 20, 2026",
    lead: "Why ChainPilot composes contracts from templates instead of writing them freehand.",
    blocks: [
      { t: "p", text: "Freely generated Solidity is a liability: small mistakes can lock funds forever. ChainPilot maps your description onto a catalog of audited templates and only configures parameters and extensions." },
      { t: "table", head: ["Stage", "What happens"], rows: [["Resolve", "Your description is matched to a template and extensions."], ["Configure", "Names, supply, prices and roles are filled in."], ["Compile", "solc 0.8.24 with optimizer, 200 runs."], ["Audit", "14 static checks, including reentrancy and access control."]] },
      { t: "h2", id: "supported", text: "Supported templates" },
      { t: "list", items: ["ERC-20 tokens (burnable, capped, permit)", "ERC-721 and ERC-1155 collections with royalties", "Payment splitters and vaults", "Vesting schedules with cliffs", "Multisig treasuries"] },
    ],
  },
  {
    slug: "safety-checks", section: "Core concepts", title: "Safety checks", updated: "Nov 18, 2026",
    lead: "The 14 checks every contract passes before it can be deployed.",
    blocks: [
      { t: "table", head: ["Check", "Severity", "Description"], rows: [["Reentrancy", "Critical", "External calls follow checks-effects-interactions."], ["Access control", "Critical", "Admin functions are restricted to the owner role."], ["Integer bounds", "High", "Supply and price math cannot overflow."], ["Withdraw path", "High", "Users can always reclaim their own funds."], ["Pausable scope", "Medium", "Pausing never blocks withdrawals."], ["Events", "Low", "State changes emit indexable events."]] },
      { t: "note", tone: "info", text: "A failing critical check blocks deployment. Lower-severity findings are shown with a plain-English fix." },
    ],
  },
  {
    slug: "simulation", section: "Core concepts", title: "Contract simulation", updated: "Nov 27, 2026",
    lead: "Watch funds and permissions move through your contract before it goes live.",
    blocks: [
      { t: "p", text: "The Simulation page replays a realistic sequence of transactions against your contract and animates each one: deposits flowing in, the owner pausing, withdrawals still working." },
      { t: "list", items: ["Play, pause, and step through each transaction.", "Balances update with every step.", "Each step is explained in plain English."] },
    ],
  },
  {
    slug: "deploying", section: "Deploying", title: "Deployment pipeline", updated: "Nov 25, 2026",
    lead: "The nine stages from draft to a verified contract on-chain.",
    blocks: [
      { t: "table", head: ["Stage", "Typical time"], rows: [["Draft → Compiling → Compiled", "~4 s"], ["Safety checks", "~3 s"], ["Ready to deploy", "—"], ["Wallet confirm", "You sign"], ["Confirming tx", "2–15 s"], ["Verifying on-chain → Verified", "~20 s"]] },
      { t: "h2", id: "gas", text: "Gas and fees" },
      { t: "p", text: "You pay network gas from your wallet. ChainPilot shows an estimate before you sign; testnet gas is free from faucets." },
    ],
  },
  {
    slug: "networks", section: "Deploying", title: "Supported networks", updated: "Nov 22, 2026",
    lead: "Seven EVM networks, each with a free testnet.",
    blocks: [
      { t: "table", head: ["Network", "Chain ID", "Testnet"], rows: [["Ethereum", "1", "Sepolia (11155111)"], ["Base", "8453", "Base Sepolia (84532)"], ["Arbitrum One", "42161", "Arbitrum Sepolia (421614)"], ["Optimism", "10", "OP Sepolia (11155420)"], ["Polygon", "137", "Amoy (80002)"], ["Avalanche C-Chain", "43114", "Fuji (43113)"], ["BNB Chain", "56", "BSC Testnet (97)"]] },
    ],
  },
  {
    slug: "sdk", section: "Integrate", title: "TypeScript SDK", updated: "Nov 21, 2026",
    lead: "Call your deployed contract from any TypeScript app with full types.",
    blocks: [
      { t: "code", lang: "bash", code: "npm install @chainpilot/sdk viem" },
      { t: "code", lang: "ts", file: "orbit.ts", code: "import { createClient } from \"@chainpilot/sdk\";\nimport { orbit } from \"./generated/orbit\";\n\nconst client = createClient({ chain: \"base\" });\nconst balance = await client.read(orbit.balanceOf, [\"0x7aF3…19bE\"]);\nconsole.log(balance); // 1000000n" },
    ],
  },
  {
    slug: "react-hooks", section: "Integrate", title: "React hooks", updated: "Nov 21, 2026",
    lead: "Drop-in hooks for reading state and sending transactions.",
    blocks: [
      { t: "code", lang: "tsx", file: "MintButton.tsx", code: "import { useWrite } from \"@chainpilot/react\";\nimport { lumenPass } from \"./generated/lumen-pass\";\n\nexport function MintButton() {\n  const { write, isPending } = useWrite(lumenPass.mint);\n  return <button onClick={() => write({ value: 20000000000000000n })}>\n    {isPending ? \"Minting…\" : \"Mint pass\"}\n  </button>;\n}" },
      { t: "note", tone: "info", text: "Hooks work with any wagmi-compatible wallet connector." },
    ],
  },
  {
    slug: "api", section: "Reference", title: "REST API", updated: "Nov 19, 2026",
    lead: "Manage deployments programmatically.",
    blocks: [
      { t: "table", head: ["Method", "Endpoint", "Description"], rows: [["GET", "/v1/deployments", "List deployments"], ["GET", "/v1/deployments/:id", "Get one deployment"], ["POST", "/v1/contracts/generate", "Generate a contract from a prompt"], ["POST", "/v1/contracts/:id/simulate", "Run a simulation"]] },
      { t: "code", lang: "bash", code: "curl https://api.chainpilot.dev/v1/deployments \\\n  -H \"Authorization: Bearer $CHAINPILOT_KEY\"" },
    ],
  },
  {
    slug: "faq", section: "Reference", title: "FAQ", updated: "Nov 15, 2026",
    lead: "Answers to the questions we hear most.",
    blocks: [
      { t: "h2", id: "own", text: "Who owns the contract?" },
      { t: "p", text: "You do. The deployer and owner is the wallet you sign with. ChainPilot has no admin rights." },
      { t: "h2", id: "upgrade", text: "Can I change a contract after deploying?" },
      { t: "p", text: "Deployed contracts are immutable. Deploy a new version and migrate, or choose an upgradeable template up front." },
      { t: "h2", id: "audit", text: "Is this a substitute for a professional audit?" },
      { t: "p", text: "For high-value contracts, no. Our checks catch common issues; for large treasuries we recommend an independent audit." },
    ],
  },
];
