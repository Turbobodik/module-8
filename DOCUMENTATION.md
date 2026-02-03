# Multi-Signature Wallet Documentation

## Overview

This is a multi-sig wallet contract that requires multiple owner confirmations before executing transactions.

## Design Decisions

**Auto-confirmation**: When you submit a transaction, it auto-confirms for easy demonstration purpose.

## Security

**What's protected:**
- Only owners can submit
- Can't execute same transaction twice
- Validates all inputs (zero addresses, thresholds, etc.)
- External call failures are handled properly
