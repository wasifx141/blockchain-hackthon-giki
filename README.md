# ChainPilot

Deploy real, pre-tested smart contracts on **Avalanche Fuji** (chain ID `43113`) with **your own wallet**. Phase 1 proves the stack: Next.js + RainbowKit/wagmi + Foundry `SimpleVault`.

Quality rules and future AI Solidity constraints live in [`rules.md`](rules.md).

---

## Prerequisites

- Node.js 20.9+
- npm
- Foundry (`forge`, `cast`, `anvil`)

```bash
# Install Foundry if needed
curl -L https://foundry.paradigm.xyz | bash
export PATH="$PATH:$HOME/.foundry/bin"
foundryup
forge --version
```

---

## Setup

```bash
git clone <this-repo>
cd blockchain-hackthon-giki

npm install
forge install

cp .env.example .env
cp .env.example .env.local
```

Edit both env files:

| Variable | Where used | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | Frontend | From [cloud.walletconnect.com](https://cloud.walletconnect.com) |
| `NEXT_PUBLIC_FUJI_RPC_URL` | Frontend | Defaults to public Fuji RPC |
| `PRIVATE_KEY` | Foundry only | `0x…` hex. **Never** use `NEXT_PUBLIC_` |
| `FUJI_RPC_URL` | Foundry | Same public RPC is fine for Phase 1 |
| `SNOWTRACE_API_KEY` | Verify | Placeholder `verify` often works on Fuji |

---

## Get Fuji test AVAX

Fund the address that owns `PRIVATE_KEY` (gas for deploy):

1. [Avalanche community faucet](https://faucet-community.avax-test.network/)
2. [Chainlink Fuji faucet](https://faucets.chain.link/fuji)
3. [QuickNode Fuji faucet](https://faucet.quicknode.com/avalanche/fuji)

Confirm balance:

```bash
source .env
cast balance $(cast wallet address --private-key "$PRIVATE_KEY") --rpc-url "$FUJI_RPC_URL"
```

---

## Run Foundry tests

```bash
export PATH="$PATH:$HOME/.foundry/bin"
forge test -vv
```

Expect all `SimpleVault` tests to pass.

---

## Deploy SimpleVault to Fuji

Full notes: [`docs/fuji-deploy.md`](docs/fuji-deploy.md).

```bash
export PATH="$PATH:$HOME/.foundry/bin"
source .env

forge script script/DeploySimpleVault.s.sol:DeploySimpleVault \
  --rpc-url "$FUJI_RPC_URL" \
  --private-key "$PRIVATE_KEY" \
  --broadcast \
  --verify \
  --chain 43113 \
  --verifier etherscan \
  --verifier-url https://api-testnet.snowtrace.io/api \
  --etherscan-api-key "${SNOWTRACE_API_KEY:-verify}"
```

Copy the logged **SimpleVault deployed at:** address.

Explorer: [https://testnet.snowtrace.io](https://testnet.snowtrace.io)

If `--verify` fails, retry with `forge verify-contract` (see `docs/fuji-deploy.md`) or use the [Snowtrace verify UI](https://testnet.snowtrace.io/verifycontract).

### Confirm `owner()` via cast

```bash
cast call <DEPLOYED_ADDRESS> "owner()(address)" --rpc-url "$FUJI_RPC_URL"
cast wallet address --private-key "$PRIVATE_KEY"
```

Both addresses must match.

---

## Run the Next.js app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000):

1. Connect your wallet (same account as `PRIVATE_KEY`)
2. Click **Switch to Fuji** if needed
3. Paste the deployed contract address
4. Confirm `owner()` matches your connected address

---

## Project layout (Phase 1)

```text
app/                     Next.js App Router UI
components/              Providers, Switch-to-Fuji, OwnerChecker
lib/wagmi.ts             Fuji-only RainbowKit/wagmi config
lib/abis/                Minimal ABIs for reads
contracts/SimpleVault.sol
test/SimpleVault.t.sol
script/DeploySimpleVault.s.sol
docs/fuji-deploy.md
rules.md
.env.example
```

---

## Phase 1 checklist

- [ ] `forge test` green
- [ ] Fuji AVAX in deployer wallet
- [ ] Contract deployed; address on Snowtrace Fuji
- [ ] `cast call … owner()` equals deployer
- [ ] UI: connected on Fuji; owner check shows **Match**
