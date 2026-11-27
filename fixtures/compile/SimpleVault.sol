// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Fixture copy for `npm run test:compile` / POST /api/compile.
// Keep behavior aligned with contracts/SimpleVault.sol (reference implementation).

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title SimpleVault
 * @notice Native-gas vault reference implementation for ChainPilot.
 * @dev Intended networks (see lib/chains.ts):
 *      - Avalanche Fuji Testnet (43113) — primary / default
 *      - Avalanche C-Chain (43114) — when the user acknowledges mainnet risk
 *
 *      EVM-portable: uses msg.value / call{value:} only — no Avalanche-specific
 *      opcodes or precompiles. Follows prompts/system-contract-rules.md:
 *      - Ownable + Pausable + ReentrancyGuard
 *      - pause() blocks new deposits only; withdraw/refund always work
 *      - Constructor sets deployer (msg.sender) as owner
 *      - No selfdestruct / delegatecall / unguarded external calls
 *      - Checks-effects-interactions on all value outflows
 */
contract SimpleVault is Ownable, Pausable, ReentrancyGuard {
    /// @notice Per-user AVAX credit tracked by this vault.
    mapping(address => uint256) public balances;

    /// @dev Emitted when `account` deposits `amount` wei of AVAX.
    event Deposited(address indexed account, uint256 amount);

    /// @dev Emitted when `account` withdraws `amount` wei of AVAX.
    event Withdrawn(address indexed account, uint256 amount);

    error ZeroAmount();
    error InsufficientBalance(uint256 requested, uint256 available);
    error TransferFailed(address to, uint256 amount);
    error DirectDepositsDisabled();

    constructor() Ownable(msg.sender) {}

    /**
     * @notice Deposit native AVAX into the caller's vault balance.
     * @dev Blocked while paused so new contributions can be halted in an emergency.
     *      Existing balances remain withdrawable via {withdraw} / {refund}.
     */
    function deposit() external payable nonReentrant whenNotPaused {
        if (msg.value == 0) {
            revert ZeroAmount();
        }

        balances[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    /**
     * @notice Withdraw a specific amount of AVAX from the caller's balance.
     * @dev Intentionally NOT gated by whenNotPaused — funds must never be trapped.
     * @param amount Wei to withdraw. Must be > 0 and <= balances[msg.sender].
     */
    function withdraw(uint256 amount) external nonReentrant {
        _withdraw(amount);
    }

    /**
     * @notice Withdraw the caller's entire remaining balance.
     * @dev Intentionally NOT gated by whenNotPaused — emergency exit path.
     */
    function refund() external nonReentrant {
        _withdraw(balances[msg.sender]);
    }

    /**
     * @notice Pause new deposits. Only the owner may call this.
     * @dev Withdraw and refund remain available while paused.
     */
    function pause() external onlyOwner {
        _pause();
    }

    /**
     * @notice Resume deposits. Only the owner may call this.
     */
    function unpause() external onlyOwner {
        _unpause();
    }

    /**
     * @dev Shared withdraw path for msg.sender only (never an arbitrary recipient).
     *      Uses checks-effects-interactions; emit before the external call.
     *      Callers must already hold `nonReentrant` — this helper is not guarded.
     */
    function _withdraw(uint256 amount) internal {
        if (amount == 0) {
            revert ZeroAmount();
        }

        uint256 available = balances[msg.sender];
        if (amount > available) {
            revert InsufficientBalance(amount, available);
        }

        // Effects + event before interaction.
        balances[msg.sender] = available - amount;
        emit Withdrawn(msg.sender, amount);

        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok) {
            revert TransferFailed(msg.sender, amount);
        }
    }

    /**
     * @dev Reject bare AVAX transfers so accounting cannot desync from deposit().
     */
    receive() external payable {
        revert DirectDepositsDisabled();
    }

    fallback() external payable {
        revert DirectDepositsDisabled();
    }
}
