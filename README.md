# Multi-Signature Wallet

A secure multi-signature wallet smart contract built with Solidity and Hardhat.

## Documentation

For comprehensive documentation including design decisions, security analysis, and detailed usage instructions, see [DOCUMENTATION.md](./DOCUMENTATION.md).

## Installation

```bash
npm install
```

## Environment Variables

Create a `.env` file in the root directory with the following variables:

```env
PRIVATE_KEY=your_private_key_here
OPTIMISM_SEPOLIA_RPC_URL=https://sepolia.optimism.io
OPTIMISTIC_ETHERSCAN_API_KEY=your_api_key_here
```

```bash
npm run compile
```

## Test

```bash
npm run test
```

## Deploy

Deploy to Optimism Sepolia:
```bash
npm run deploy
```

Or deploy to local Hardhat network:
```bash
npx hardhat run scripts/deploy.js
```

## Local Development

Start a local Hardhat node:
```bash
npm run node
```

Run scripts:
```bash
npx hardhat run scripts/deploy.js --network optimismSepolia
```
