const hre = require("hardhat");

const CONTRACT_ADDRESS = "0xbEda36c0Fe83B2bd772F409c84FcC1baBb7f2bC1";

async function main() {
  if (CONTRACT_ADDRESS === "YOUR_CONTRACT_ADDRESS_HERE") {
    console.error("❌ Error: Please set CONTRACT_ADDRESS in scripts/interact.js");
    console.error("   Replace 'YOUR_CONTRACT_ADDRESS_HERE' with your deployed contract address");
    process.exit(1);
  }

  console.log("Interacting with MultiSigWallet...\n");
  console.log("Contract Address:", CONTRACT_ADDRESS, "\n");

  const signers = await hre.ethers.getSigners();
  const owner1 = signers[0];
  const owner2 = signers[1];
  const owner3 = signers[2];
  const recipient = signers[signers.length - 1] || owner1;

  console.log("Available signers:", signers.length);
  console.log("Primary signer (Owner 1):", owner1.address);
  if (owner2) console.log("Owner 2:", owner2.address);
  if (owner3) console.log("Owner 3:", owner3.address);

  const MultiSigWallet = await hre.ethers.getContractFactory("MultiSigWallet");
  const multiSigWallet = MultiSigWallet.attach(CONTRACT_ADDRESS);

  console.log("\n--- Owners ---");
  const owners = await multiSigWallet.getOwners();
  console.log("Owners:", owners);
  console.log("Required confirmations:", await multiSigWallet.numConfirmationsRequired());

  const balance = await hre.ethers.provider.getBalance(CONTRACT_ADDRESS);
  console.log("\nContract balance:", hre.ethers.formatEther(balance), "ETH");

  console.log("\n--- Submitting Transaction ---");
  
  const contractBalance = await hre.ethers.provider.getBalance(CONTRACT_ADDRESS);
  const txValue = hre.ethers.parseEther("0.1");
  const txData = "0x";
  
  if (contractBalance < txValue) {
    console.log(`⚠️  Warning: Contract balance (${hre.ethers.formatEther(contractBalance)} ETH) is less than transaction value (${hre.ethers.formatEther(txValue)} ETH)`);
    console.log("   Transaction can still be submitted, but execution will fail if balance is insufficient.");
  }

  const initialTxCount = await multiSigWallet.getTransactionCount();
  console.log("Initial transaction count:", initialTxCount.toString());
  console.log("Recipient:", recipient.address);
  console.log("Amount:", hre.ethers.formatEther(txValue), "ETH");

  let submitTx;
  try {
    submitTx = await multiSigWallet.connect(owner1).submitTransaction(
      recipient.address,
      txValue,
      txData
    );
    console.log("Transaction submitted, waiting for confirmation...");
    console.log("Transaction hash:", submitTx.hash);
    
    const receipt = await submitTx.wait();
    console.log("✅ Transaction confirmed in block:", receipt.blockNumber);
    
    if (receipt.status === 0) {
      console.log("❌ Transaction reverted!");
      return;
    }
    
    await new Promise(resolve => setTimeout(resolve, 1000));
  } catch (error) {
    console.error("❌ Error submitting transaction:", error.message);
    if (error.reason) {
      console.error("Reason:", error.reason);
    }
    if (submitTx) {
      console.log("Transaction hash:", submitTx.hash);
    }
    return;
  }

  const txCount = await multiSigWallet.getTransactionCount();
  console.log("Current transaction count:", txCount.toString());
  
  if (txCount === 0n) {
    console.log("\n⚠️  No transactions found. Transaction may not have been processed yet.");
    console.log("   This could happen if:");
    console.log("   1. The transaction is still being mined");
    console.log("   2. The transaction reverted");
    console.log("   3. There's a network delay");
    console.log("\n   Try running the script again in a few moments, or check the transaction hash on Etherscan.");
    console.log("   Transaction hash:", submitTx?.hash || "N/A");
    return;
  }
  
  const txIndex = txCount - 1n;
  console.log("\n✅ New transaction index:", txIndex.toString());
  
  let executed, numConfirmations, to, value, data;
  try {
    [to, value, data, executed, numConfirmations] = 
      await multiSigWallet.getTransaction(txIndex);
  
    console.log("\n--- Transaction Details ---");
    console.log("Transaction Index:", txIndex.toString());
    console.log("To:", to);
    console.log("Value:", hre.ethers.formatEther(value), "ETH");
    console.log("Executed:", executed);
    console.log("Confirmations:", numConfirmations.toString());
  } catch (error) {
    console.error("❌ Error fetching transaction details:", error.message);
    return;
  }

  const requiredConfirmations = await multiSigWallet.numConfirmationsRequired();
  if (!executed && numConfirmations < requiredConfirmations && owner2) {
    console.log("\n--- Confirming Transaction ---");
    try {
      const confirmTx = await multiSigWallet.connect(owner2).confirmTransaction(txIndex);
      await confirmTx.wait();
      console.log("Transaction confirmed by owner2");
    } catch (error) {
      console.log("Note: Could not confirm with owner2 (may not be an owner or already confirmed)");
    }
  }

  const [, , , executedAfter, confirmationsAfter] = 
    await multiSigWallet.getTransaction(txIndex);
  
  if (!executedAfter && confirmationsAfter >= requiredConfirmations) {
    console.log("\n--- Executing Transaction ---");
    try {
      const executeTx = await multiSigWallet.connect(owner1).executeTransaction(txIndex);
      await executeTx.wait();
      console.log("Transaction executed!");
    } catch (error) {
      console.log("Note: Could not execute transaction. Error:", error.message);
    }
  } else if (!executedAfter) {
    console.log(`\n⚠️  Transaction needs ${requiredConfirmations} confirmations but only has ${confirmationsAfter}.`);
    console.log("Note: Use owner2 or owner3 accounts to confirm if available.");
  }

  console.log("\n--- All Transactions ---");
  const totalTxs = await multiSigWallet.getTransactionCount();
  for (let i = 0; i < totalTxs; i++) {
    const [txTo, txValue, txData, txExecuted, txConfirmations] = 
      await multiSigWallet.getTransaction(i);
    console.log(`Tx ${i}:`, {
      to: txTo,
      value: hre.ethers.formatEther(txValue),
      executed: txExecuted,
      confirmations: txConfirmations.toString()
    });
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
