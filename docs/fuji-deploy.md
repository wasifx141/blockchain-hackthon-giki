# Deploy SimpleVault to Avalanche Fuji

Phase 1 / default path uses **your** wallet key locally on **Fuji**. Never commit `.env` or paste a private key into chat.

Avalanche C-Chain mainnet is a supported registry entry but is **not** the default deploy path — do not treat mainnet deploy as routine documentation here.

## Prerequisites

```bash
export PATH="$PATH:$HOME/.foundry/bin"
forge --version   # expect forge installed
```

Copy [`.env.example`](../.env.example) → `.env` and fill in:

```bash
PRIVATE_KEY=0xyour_deployer_private_key
FUJI_RPC_URL=https://api.avax-test.network/ext/bc/C/rpc
SNOWTRACE_API_KEY=verify
```

Fund that address with Fuji AVAX (faucet) before broadcasting.

## Run tests locally

```bash
forge test -vv
```

## Deploy + verify on Fuji

```bash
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

Copy the logged `SimpleVault deployed at:` address (also under `broadcast/`).

If automatic verify fails, open [Snowtrace Fuji verify](https://testnet.snowtrace.io/verifycontract) or retry:

```bash
forge verify-contract <DEPLOYED_ADDRESS> contracts/SimpleVault.sol:SimpleVault \
  --chain-id 43113 \
  --verifier etherscan \
  --verifier-url https://api-testnet.snowtrace.io/api \
  --etherscan-api-key "${SNOWTRACE_API_KEY:-verify}" \
  --watch
```

## Confirm `owner()` is your wallet

```bash
cast call <DEPLOYED_ADDRESS> "owner()(address)" --rpc-url "$FUJI_RPC_URL"
cast wallet address --private-key "$PRIVATE_KEY"
```

The two addresses must match.
