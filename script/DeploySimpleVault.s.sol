// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";

import {SimpleVault} from "../contracts/SimpleVault.sol";

/**
 * @title DeploySimpleVault
 * @notice Broadcasts a SimpleVault deployment using the caller's key.
 * @dev Never hard-code a private key. Pass --private-key or use Foundry keystore.
 *
 * Example (Fuji):
 *
 *   source .env
 *   forge script script/DeploySimpleVault.s.sol:DeploySimpleVault \
 *     --rpc-url "$FUJI_RPC_URL" \
 *     --private-key "$PRIVATE_KEY" \
 *     --broadcast \
 *     --verify \
 *     --chain 43113 \
 *     --verifier etherscan \
 *     --verifier-url https://api-testnet.snowtrace.io/api \
 *     --etherscan-api-key "${SNOWTRACE_API_KEY:-verify}"
 *
 * Confirm owner after deploy:
 *
 *   cast call <DEPLOYED_ADDRESS> "owner()(address)" --rpc-url "$FUJI_RPC_URL"
 */
contract DeploySimpleVault is Script {
    function run() external returns (SimpleVault vault) {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);

        console2.log("Deployer:", deployer);
        console2.log("Chain ID:", block.chainid);

        vm.startBroadcast(deployerKey);
        vault = new SimpleVault();
        vm.stopBroadcast();

        console2.log("SimpleVault deployed at:", address(vault));
        console2.log("owner():", vault.owner());

        require(vault.owner() == deployer, "owner mismatch: expected deployer");
    }
}
