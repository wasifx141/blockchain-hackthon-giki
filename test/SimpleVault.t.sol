// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

import {SimpleVault} from "../contracts/SimpleVault.sol";

/**
 * @title SimpleVaultTest
 * @notice Phase 1 Foundry suite — ownership, accounting, and pause-safe exits.
 */
contract SimpleVaultTest is Test {
    SimpleVault internal vault;

    address internal owner = makeAddr("owner");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");

    event Deposited(address indexed account, uint256 amount);
    event Withdrawn(address indexed account, uint256 amount);

    function setUp() public {
        vm.prank(owner);
        vault = new SimpleVault();

        vm.deal(alice, 100 ether);
        vm.deal(bob, 100 ether);
    }

    // -------------------------------------------------------------------------
    // Ownership
    // -------------------------------------------------------------------------

    function test_DeployerIsOwner() public view {
        assertEq(vault.owner(), owner);
    }

    function test_OnlyOwnerCanPause() public {
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice)
        );
        vault.pause();
    }

    function test_OnlyOwnerCanUnpause() public {
        vm.prank(owner);
        vault.pause();

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice)
        );
        vault.unpause();
    }

    // -------------------------------------------------------------------------
    // Deposit / withdraw / refund accounting
    // -------------------------------------------------------------------------

    function test_DepositCreditsBalanceAndContractBalance() public {
        vm.prank(alice);
        vm.expectEmit(true, false, false, true);
        emit Deposited(alice, 1 ether);
        vault.deposit{value: 1 ether}();

        assertEq(vault.balances(alice), 1 ether);
        assertEq(address(vault).balance, 1 ether);
        assertEq(alice.balance, 99 ether);
    }

    function test_DepositRevertsOnZeroValue() public {
        vm.prank(alice);
        vm.expectRevert(SimpleVault.ZeroAmount.selector);
        vault.deposit{value: 0}();
    }

    function test_PartialWithdraw() public {
        vm.prank(alice);
        vault.deposit{value: 5 ether}();

        vm.prank(alice);
        vm.expectEmit(true, false, false, true);
        emit Withdrawn(alice, 2 ether);
        vault.withdraw(2 ether);

        assertEq(vault.balances(alice), 3 ether);
        assertEq(address(vault).balance, 3 ether);
        assertEq(alice.balance, 97 ether);
    }

    function test_RefundWithdrawsFullBalance() public {
        vm.prank(alice);
        vault.deposit{value: 3 ether}();

        uint256 aliceBefore = alice.balance;

        vm.prank(alice);
        vault.refund();

        assertEq(vault.balances(alice), 0);
        assertEq(address(vault).balance, 0);
        assertEq(alice.balance, aliceBefore + 3 ether);
    }

    function test_WithdrawRevertsOnZeroAmount() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        vm.prank(alice);
        vm.expectRevert(SimpleVault.ZeroAmount.selector);
        vault.withdraw(0);
    }

    function test_WithdrawRevertsOnInsufficientBalance() public {
        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(SimpleVault.InsufficientBalance.selector, 2 ether, 1 ether)
        );
        vault.withdraw(2 ether);
    }

    function test_RefundRevertsWhenBalanceIsZero() public {
        vm.prank(alice);
        vm.expectRevert(SimpleVault.ZeroAmount.selector);
        vault.refund();
    }

    function test_BalancesAreIsolatedPerUser() public {
        vm.prank(alice);
        vault.deposit{value: 2 ether}();

        vm.prank(bob);
        vault.deposit{value: 4 ether}();

        assertEq(vault.balances(alice), 2 ether);
        assertEq(vault.balances(bob), 4 ether);
        assertEq(address(vault).balance, 6 ether);

        vm.prank(alice);
        vault.withdraw(1 ether);

        assertEq(vault.balances(alice), 1 ether);
        assertEq(vault.balances(bob), 4 ether);
        assertEq(address(vault).balance, 5 ether);
    }

    // -------------------------------------------------------------------------
    // Pause semantics — deposits blocked, exits always available
    // -------------------------------------------------------------------------

    function test_DepositRevertsWhenPaused() public {
        vm.prank(owner);
        vault.pause();

        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.deposit{value: 1 ether}();
    }

    function test_WithdrawWorksWhilePaused() public {
        vm.prank(alice);
        vault.deposit{value: 2 ether}();

        vm.prank(owner);
        vault.pause();

        vm.prank(alice);
        vault.withdraw(1 ether);

        assertEq(vault.balances(alice), 1 ether);
        assertEq(alice.balance, 99 ether);
    }

    function test_RefundWorksWhilePaused() public {
        vm.prank(alice);
        vault.deposit{value: 2 ether}();

        vm.prank(owner);
        vault.pause();

        vm.prank(alice);
        vault.refund();

        assertEq(vault.balances(alice), 0);
        assertEq(address(vault).balance, 0);
        assertEq(alice.balance, 100 ether);
    }

    function test_DepositWorksAgainAfterUnpause() public {
        vm.prank(owner);
        vault.pause();
        vm.prank(owner);
        vault.unpause();

        vm.prank(alice);
        vault.deposit{value: 1 ether}();

        assertEq(vault.balances(alice), 1 ether);
    }

    // -------------------------------------------------------------------------
    // Direct transfers rejected
    // -------------------------------------------------------------------------

    function test_ReceiveRejectsBareTransfer() public {
        // Low-level calls swallow reverts into (success=false); assert that path.
        vm.prank(alice);
        (bool ok,) = address(vault).call{value: 1 ether}("");
        assertFalse(ok, "bare receive must revert");
        assertEq(address(vault).balance, 0);
        assertEq(vault.balances(alice), 0);
    }

    function test_FallbackRejectsUnknownCallWithValue() public {
        vm.prank(alice);
        (bool ok,) = address(vault).call{value: 1 ether}(abi.encodeWithSignature("nope()"));
        assertFalse(ok, "unknown payable fallback must revert");
        assertEq(address(vault).balance, 0);
        assertEq(vault.balances(alice), 0);
    }
}
