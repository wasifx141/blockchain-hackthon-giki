export type DeploymentStatus = "active" | "paused" | "archived";
export type ChainId = "ethereum" | "base" | "arbitrum" | "optimism" | "polygon" | "bnb" | "avalanche";

export interface Chain {
  id: ChainId;
  name: string;
  short: string;
  color: string; // token name used for the dot
  testnet: string;
  avgFee: string;
  mainnetId: number;
  testnetId: number;
}

export const chains: Chain[] = [
  { id: "ethereum", name: "Ethereum", short: "ETH", color: "chart-1", testnet: "Sepolia", avgFee: "$2.41", mainnetId: 1, testnetId: 11155111 },
  { id: "base", name: "Base", short: "BASE", color: "primary", testnet: "Base Sepolia", avgFee: "$0.02", mainnetId: 8453, testnetId: 84532 },
  { id: "arbitrum", name: "Arbitrum", short: "ARB", color: "chart-2", testnet: "Arbitrum Sepolia", avgFee: "$0.04", mainnetId: 42161, testnetId: 421614 },
  { id: "optimism", name: "Optimism", short: "OP", color: "destructive", testnet: "OP Sepolia", avgFee: "$0.03", mainnetId: 10, testnetId: 11155420 },
  { id: "polygon", name: "Polygon", short: "POL", color: "chart-5", testnet: "Amoy", avgFee: "$0.01", mainnetId: 137, testnetId: 80002 },
  { id: "bnb", name: "BNB Chain", short: "BNB", color: "warning", testnet: "BSC Testnet", avgFee: "$0.06", mainnetId: 56, testnetId: 97 },
  { id: "avalanche", name: "Avalanche", short: "AVAX", color: "destructive", testnet: "Fuji", avgFee: "$0.05", mainnetId: 43114, testnetId: 43113 },
];

export const chainById = (id: ChainId): Chain => chains.find((c) => c.id === id) ?? chains[0]!;

export interface Deployment {
  id: string;
  name: string;
  type: string;
  chain: ChainId;
  network: "mainnet" | "testnet";
  address: string;
  status: DeploymentStatus;
  deployedAt: string;
  txCount: number;
  gasUsed: string;
  verified: boolean;
  txHash: string;
  deployer: string;
  prompt: string;
}

export const deployments: Deployment[] = [
  { id: "dep_01", name: "Lumen Membership Pass", type: "ERC-721", chain: "base", network: "mainnet", address: "0x7a3F9c21E4b0D5a8e6C1f2B9d4E8a7c3b5F1e9D2", status: "active", deployedAt: "2026-11-26T14:12:00Z", txCount: 1842, gasUsed: "0.0041 ETH", verified: true, txHash: "0x67b5748a1ec9fd01c7ea042311fc0bda15d9d7f7316d1f576eeddb259c8985e7", deployer: "0x7aF3c9E21d4B8a6F0e5C2b9D41e8A7c319bE", prompt: "NFT membership pass for my design studio. 5,000 max, 0.02 ETH mint, 5% royalties to our treasury." },
  { id: "dep_02", name: "Orbit Reward Token", type: "ERC-20", chain: "arbitrum", network: "mainnet", address: "0x3B8e2D7f1A9c4E6b0F5d8C2a7E1b9D4f6A3c8E5b", status: "active", deployedAt: "2026-11-24T09:41:00Z", txCount: 12930, gasUsed: "0.0128 ETH", verified: true, txHash: "0xbd93486e7e9aa49127f16d89febd0059963db922e7b94817e1e7e17db26860ee", deployer: "0x7aF3c9E21d4B8a6F0e5C2b9D41e8A7c319bE", prompt: "Reward token called Orbit. 100M supply, holders can burn." },
  { id: "dep_03", name: "Studio Split Payments", type: "Payment Splitter", chain: "ethereum", network: "mainnet", address: "0x9C1d4E7a2B8f5D3c6A0e9F1b4D7c2A8e5B3f6D1a", status: "paused", deployedAt: "2026-11-20T18:05:00Z", txCount: 214, gasUsed: "0.0310 ETH", verified: true, txHash: "0x610406bd2dbb62b7f41cdb76b4fe933379f15d60ea681b3be36f2d60d9bfafdc", deployer: "0x7aF3c9E21d4B8a6F0e5C2b9D41e8A7c319bE", prompt: "Split incoming payments 50/30/20 between three studio partners." },
  { id: "dep_04", name: "Genesis Drop Allowlist", type: "Merkle Claim", chain: "base", network: "testnet", address: "0x4E6b9D2f7C1a8E3d5B0c6F9a2D4e7B1c8A5f3E6d", status: "active", deployedAt: "2026-11-19T11:27:00Z", txCount: 77, gasUsed: "0.0006 ETH", verified: false, txHash: "0xc05a3ec9e8350195901a0303ab2ecedab98341a06864527222dc5bedcde3f1c2", deployer: "0x7aF3c9E21d4B8a6F0e5C2b9D41e8A7c319bE", prompt: "Allowlist claim for our genesis drop using a merkle root, one claim per wallet." },
  { id: "dep_05", name: "DAO Treasury Vault", type: "Multisig 3/5", chain: "optimism", network: "mainnet", address: "0x1F8a3C6e9B2d5A7f0E4c1D8b6A3e9C2f5B7d4A1e", status: "active", deployedAt: "2026-11-15T16:50:00Z", txCount: 58, gasUsed: "0.0022 ETH", verified: true, txHash: "0x736c06bf074544c42c4c3b8d9328a4f34ed47e9bcf1273091e29439d1ca8c2de", deployer: "0x7aF3c9E21d4B8a6F0e5C2b9D41e8A7c319bE", prompt: "Treasury multisig, 3 of 5 signers required to move funds." },
  { id: "dep_06", name: "Pixel Pals Collection", type: "ERC-1155", chain: "polygon", network: "mainnet", address: "0x6D2c8F1b4A7e3C9d5B0f2E8a6C1d4F7b9A3e5C2f", status: "archived", deployedAt: "2026-10-30T08:14:00Z", txCount: 4120, gasUsed: "1.84 POL", verified: true, txHash: "0xbdfb4972228011055f553607ae44dfd388799749138c84f0d0bdb13c0abcf1bd", deployer: "0x7aF3c9E21d4B8a6F0e5C2b9D41e8A7c319bE", prompt: "ERC-1155 collection of 12 pixel pals with 500 editions each." },
  { id: "dep_07", name: "Creator Vesting Schedule", type: "Token Vesting", chain: "arbitrum", network: "testnet", address: "0x8B5e1A4d7F2c9E6b3D0a8C5f1E4b7A2d9C6e3F8a", status: "paused", deployedAt: "2026-10-22T13:33:00Z", txCount: 12, gasUsed: "0.0003 ETH", verified: false, txHash: "0x74ac0cddc6fa2aa5274ea507294cc6565277aced462b237d8932165245dca71f", deployer: "0x7aF3c9E21d4B8a6F0e5C2b9D41e8A7c319bE", prompt: "Vesting for creators: 12-month cliff, then linear release over 24 months." },
  { id: "dep_08", name: "Event Ticketing v2", type: "ERC-721", chain: "avalanche", network: "mainnet", address: "0x2A9f6C3e8D1b4F7a0E5c2B9d6F3a8C1e4D7b0A5c", status: "archived", deployedAt: "2026-10-11T19:02:00Z", txCount: 960, gasUsed: "0.21 AVAX", verified: true, txHash: "0xa2c10433e0a663ad7e0816d7511740a28f88d13d7bd18050444b25658df65851", deployer: "0x7aF3c9E21d4B8a6F0e5C2b9D41e8A7c319bE", prompt: "Event tickets as NFTs, 2,000 supply, transfers locked 24h before the event." },
];

export type ActivityKind = "deploy" | "verify" | "pause" | "transfer" | "upgrade" | "chat" | "archive";

export interface Activity {
  id: string;
  kind: ActivityKind;
  title: string;
  detail: string;
  chain?: ChainId;
  hash?: string;
  at: string;
}

export const activity: Activity[] = [
  { id: "a1", kind: "deploy", title: "Deployed Lumen Membership Pass", detail: "ERC-721 · 5,000 max supply", chain: "base", hash: "0xa41c…9e2f", at: "2026-11-26T14:12:00Z" },
  { id: "a2", kind: "verify", title: "Source verified on Basescan", detail: "Lumen Membership Pass", chain: "base", at: "2026-11-26T14:14:00Z" },
  { id: "a3", kind: "chat", title: "Generated vesting contract draft", detail: "12-month cliff, linear release", at: "2026-11-25T21:40:00Z" },
  { id: "a4", kind: "transfer", title: "Ownership transferred", detail: "Orbit Reward Token → 0x91F…c3A0", chain: "arbitrum", hash: "0x5d72…b10a", at: "2026-11-24T10:02:00Z" },
  { id: "a5", kind: "deploy", title: "Deployed Orbit Reward Token", detail: "ERC-20 · 100,000,000 supply", chain: "arbitrum", hash: "0x8e30…44cd", at: "2026-11-24T09:41:00Z" },
  { id: "a6", kind: "pause", title: "Paused Studio Split Payments", detail: "Paused by 0x7aF…19bE", chain: "ethereum", hash: "0xc9a1…07fe", at: "2026-11-21T08:17:00Z" },
  { id: "a7", kind: "upgrade", title: "Upgraded DAO Treasury Vault", detail: "Implementation v1.2.0", chain: "optimism", hash: "0x12bd…ae93", at: "2026-11-17T12:30:00Z" },
  { id: "a8", kind: "archive", title: "Archived Pixel Pals Collection", detail: "Hidden from dashboard", chain: "polygon", at: "2026-11-05T15:00:00Z" },
];

export const weeklyDeploys = [
  { day: "Mon", deploys: 4, txs: 820 },
  { day: "Tue", deploys: 7, txs: 1240 },
  { day: "Wed", deploys: 5, txs: 1010 },
  { day: "Thu", deploys: 9, txs: 1680 },
  { day: "Fri", deploys: 6, txs: 1490 },
  { day: "Sat", deploys: 3, txs: 760 },
  { day: "Sun", deploys: 8, txs: 1920 },
];

export interface Conversation { id: string; title: string; preview: string; at: string }
export const conversations: Conversation[] = [
  { id: "c1", title: "Membership NFT with royalties", preview: "Deployed to Base", at: "2h" },
  { id: "c2", title: "Vesting for core contributors", preview: "Draft ready for review", at: "1d" },
  { id: "c3", title: "Reward token with burn", preview: "Deployed to Arbitrum", at: "3d" },
  { id: "c4", title: "Multisig treasury 3 of 5", preview: "Deployed to Optimism", at: "1w" },
];

export const sampleContract = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract LumenPass is ERC721, ERC2981, Ownable {
    uint256 public constant MAX_SUPPLY = 5_000;
    uint256 public price = 0.02 ether;
    uint256 private _nextId;

    constructor(address royaltyReceiver)
        ERC721("Lumen Membership Pass", "LUMEN")
        Ownable(msg.sender)
    {
        _setDefaultRoyalty(royaltyReceiver, 500); // 5%
    }

    function mint() external payable {
        require(_nextId < MAX_SUPPLY, "Sold out");
        require(msg.value >= price, "Insufficient payment");
        _safeMint(msg.sender, _nextId++);
    }
}`;

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export const chainIdOf = (d: Deployment) => (d.network === "mainnet" ? chainById(d.chain).mainnetId : chainById(d.chain).testnetId);
