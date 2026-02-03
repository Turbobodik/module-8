const hre = require("hardhat");

async function main() {
  console.log("Deploying MultiSigWallet...");

  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log("Account balance:", hre.ethers.formatEther(balance), "ETH");

  const owners = [
    "0xC05e953eAc836853d0a7F84B670fAcC3F3caa603",
    "0x488588d40192Cd32b52624724b42e0A5559aAa86",
    "0x3D169e2aFC00288904CCD28ca15e3f399d72a906"
  ];

  const numConfirmationsRequired = 2;

  if (owners.length === 0) {
    throw new Error("At least one owner is required");
  }
  if (numConfirmationsRequired === 0 || numConfirmationsRequired > owners.length) {
    throw new Error("Invalid confirmation threshold");
  }

  const MultiSigWallet = await hre.ethers.getContractFactory("MultiSigWallet");
  const multiSigWallet = await MultiSigWallet.deploy(owners, numConfirmationsRequired);

  await multiSigWallet.waitForDeployment();

  const address = await multiSigWallet.getAddress();
  console.log("\n✅ MultiSigWallet deployed to:", address);
  console.log("Network:", hre.network.name);
  console.log("Owners:", owners);
  console.log("Required confirmations:", numConfirmationsRequired);

  if (hre.network.name !== "hardhat" && hre.network.name !== "localhost") {
    console.log("\nWaiting for block confirmations...");
    await multiSigWallet.deploymentTransaction()?.wait(5);
  }

  console.log("\n📝 Contract Deployment Summary:");
  console.log("=========================================");
  console.log("Contract Address:", address);
  console.log("Deployer:", deployer.address);
  console.log("Owners Count:", owners.length);
  console.log("Confirmation Threshold:", numConfirmationsRequired);
  console.log("=========================================\n");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
