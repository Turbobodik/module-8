const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("MultiSigWallet", function () {
  let MultiSigWallet;
  let multiSigWallet;
  let owner1, owner2, owner3, nonOwner;
  let owners;
  let numConfirmationsRequired = 2;

  beforeEach(async function () {
    [owner1, owner2, owner3, nonOwner] = await ethers.getSigners();
    owners = [owner1.address, owner2.address, owner3.address];

    MultiSigWallet = await ethers.getContractFactory("MultiSigWallet");
    multiSigWallet = await MultiSigWallet.deploy(owners, numConfirmationsRequired);
    await multiSigWallet.waitForDeployment();
  });

  describe("Deployment", function () {
    it("Should deploy with correct owners and threshold", async function () {
      const deployedOwners = await multiSigWallet.getOwners();
      expect(deployedOwners).to.have.lengthOf(3);
      expect(deployedOwners).to.include.members(owners);

      const threshold = await multiSigWallet.numConfirmationsRequired();
      expect(threshold).to.equal(numConfirmationsRequired);
    });

    it("Should set owners correctly", async function () {
      expect(await multiSigWallet.isOwner(owner1.address)).to.be.true;
      expect(await multiSigWallet.isOwner(owner2.address)).to.be.true;
      expect(await multiSigWallet.isOwner(owner3.address)).to.be.true;
      expect(await multiSigWallet.isOwner(nonOwner.address)).to.be.false;
    });

    it("Should reject deployment with zero owners", async function () {
      await expect(
        MultiSigWallet.deploy([], numConfirmationsRequired)
      ).to.be.revertedWithCustomError(multiSigWallet, "NotEnoughOwners");
    });

    it("Should reject deployment with invalid threshold (0)", async function () {
      await expect(
        MultiSigWallet.deploy(owners, 0)
      ).to.be.revertedWithCustomError(multiSigWallet, "InvalidConfirmationThreshold");
    });

    it("Should reject deployment with threshold > owners", async function () {
      await expect(
        MultiSigWallet.deploy(owners, 4)
      ).to.be.revertedWithCustomError(multiSigWallet, "InvalidConfirmationThreshold");
    });

    it("Should reject deployment with zero address owner", async function () {
      const invalidOwners = [owner1.address, ethers.ZeroAddress, owner2.address];
      await expect(
        MultiSigWallet.deploy(invalidOwners, numConfirmationsRequired)
      ).to.be.revertedWithCustomError(multiSigWallet, "InvalidOwnerAddress");
    });

    it("Should reject deployment with duplicate owners", async function () {
      const duplicateOwners = [owner1.address, owner1.address, owner2.address];
      await expect(
        MultiSigWallet.deploy(duplicateOwners, numConfirmationsRequired)
      ).to.be.revertedWithCustomError(multiSigWallet, "DuplicateOwner");
    });
  });

  describe("Receiving Ether", function () {
    it("Should receive and store Ether via receive function", async function () {
      const amount = ethers.parseEther("1.0");
      await expect(
        owner1.sendTransaction({
          to: await multiSigWallet.getAddress(),
          value: amount,
        })
      ).to.emit(multiSigWallet, "Deposit");

      const balance = await ethers.provider.getBalance(await multiSigWallet.getAddress());
      expect(balance).to.equal(amount);
    });

    it("Should receive and store Ether via fallback function", async function () {
      const amount = ethers.parseEther("0.5");
      await expect(
        owner1.sendTransaction({
          to: await multiSigWallet.getAddress(),
          value: amount,
          data: "0x1234",
        })
      ).to.emit(multiSigWallet, "Deposit");

      const balance = await ethers.provider.getBalance(await multiSigWallet.getAddress());
      expect(balance).to.equal(amount);
    });
  });

  describe("Submitting Transactions", function () {
    it("Should allow owner to submit a transaction", async function () {
      const recipient = nonOwner.address;
      const value = ethers.parseEther("0.1");
      const data = "0x";

      await expect(
        multiSigWallet.connect(owner1).submitTransaction(recipient, value, data)
      )
        .to.emit(multiSigWallet, "SubmitTransaction")
        .withArgs(owner1.address, 0, recipient, value, data)
        .to.emit(multiSigWallet, "ConfirmTransaction")
        .withArgs(owner1.address, 0);

      const txCount = await multiSigWallet.getTransactionCount();
      expect(txCount).to.equal(1);

      const [to, txValue, txData, executed, confirmations] = 
        await multiSigWallet.getTransaction(0);
      expect(to).to.equal(recipient);
      expect(txValue).to.equal(value);
      expect(executed).to.be.false;
      expect(confirmations).to.equal(1);
    });

    it("Should auto-confirm transaction by submitter", async function () {
      await multiSigWallet.connect(owner1).submitTransaction(
        nonOwner.address,
        ethers.parseEther("0.1"),
        "0x"
      );

      const confirmed = await multiSigWallet.isConfirmed(0, owner1.address);
      expect(confirmed).to.be.true;

      const [to, value, data, executed, confirmations] = 
        await multiSigWallet.getTransaction(0);
      expect(confirmations).to.equal(1);
    });

    it("Should reject transaction submission by non-owner", async function () {
      await expect(
        multiSigWallet.connect(nonOwner).submitTransaction(
          nonOwner.address,
          ethers.parseEther("0.1"),
          "0x"
        )
      ).to.be.revertedWithCustomError(multiSigWallet, "NotOwner");
    });

    it("Should allow multiple transactions to be submitted", async function () {
      await multiSigWallet.connect(owner1).submitTransaction(
        owner2.address,
        ethers.parseEther("0.1"),
        "0x"
      );

      await multiSigWallet.connect(owner2).submitTransaction(
        owner3.address,
        ethers.parseEther("0.2"),
        "0x"
      );

      const txCount = await multiSigWallet.getTransactionCount();
      expect(txCount).to.equal(2);
    });
  });

  describe("Confirming Transactions", function () {
    beforeEach(async function () {
      await owner1.sendTransaction({
        to: await multiSigWallet.getAddress(),
        value: ethers.parseEther("1.0"),
      });

      await multiSigWallet.connect(owner1).submitTransaction(
        nonOwner.address,
        ethers.parseEther("0.1"),
        "0x"
      );
    });

    it("Should allow owner to confirm transaction", async function () {
      await expect(
        multiSigWallet.connect(owner2).confirmTransaction(0)
      )
        .to.emit(multiSigWallet, "ConfirmTransaction")
        .withArgs(owner2.address, 0);

      const confirmed = await multiSigWallet.isConfirmed(0, owner2.address);
      expect(confirmed).to.be.true;

      const [to, value, data, executed, confirmations] = 
        await multiSigWallet.getTransaction(0);
      expect(confirmations).to.equal(2);
    });

    it("Should reject confirmation by non-owner", async function () {
      await expect(
        multiSigWallet.connect(nonOwner).confirmTransaction(0)
      ).to.be.revertedWithCustomError(multiSigWallet, "NotOwner");
    });

    it("Should reject duplicate confirmation", async function () {
      await multiSigWallet.connect(owner2).confirmTransaction(0);
      
      await expect(
        multiSigWallet.connect(owner2).confirmTransaction(0)
      ).to.be.revertedWithCustomError(multiSigWallet, "TxAlreadyConfirmed");
    });

    it("Should reject confirmation of non-existent transaction", async function () {
      await expect(
        multiSigWallet.connect(owner2).confirmTransaction(999)
      ).to.be.revertedWithCustomError(multiSigWallet, "TxDoesNotExist");
    });

    it("Should reject confirmation of executed transaction", async function () {
      await multiSigWallet.connect(owner2).confirmTransaction(0);
      await multiSigWallet.connect(owner1).executeTransaction(0);

      await expect(
        multiSigWallet.connect(owner3).confirmTransaction(0)
      ).to.be.revertedWithCustomError(multiSigWallet, "TxAlreadyExecuted");
    });

    it("Should allow multiple owners to confirm", async function () {
      await multiSigWallet.connect(owner2).confirmTransaction(0);
      await multiSigWallet.connect(owner3).confirmTransaction(0);

      const [to, value, data, executed, confirmations] = 
        await multiSigWallet.getTransaction(0);
      expect(confirmations).to.equal(3);
    });
  });

  describe("Executing Transactions", function () {
    beforeEach(async function () {
      await owner1.sendTransaction({
        to: await multiSigWallet.getAddress(),
        value: ethers.parseEther("1.0"),
      });
    });

    it("Should execute transaction with sufficient confirmations", async function () {
      const recipient = nonOwner.address;
      const amount = ethers.parseEther("0.5");
      const initialBalance = await ethers.provider.getBalance(recipient);

      await multiSigWallet.connect(owner1).submitTransaction(recipient, amount, "0x");
      
      await multiSigWallet.connect(owner2).confirmTransaction(0);

      await expect(
        multiSigWallet.connect(owner1).executeTransaction(0)
      )
        .to.emit(multiSigWallet, "ExecuteTransaction")
        .withArgs(owner1.address, 0);

      const [to, value, data, executed, confirmations] = 
        await multiSigWallet.getTransaction(0);
      expect(executed).to.be.true;

      const finalBalance = await ethers.provider.getBalance(recipient);
      expect(finalBalance - initialBalance).to.equal(amount);
    });

    it("Should reject execution without sufficient confirmations", async function () {
      await multiSigWallet.connect(owner1).submitTransaction(
        nonOwner.address,
        ethers.parseEther("0.1"),
        "0x"
      );

      await expect(
        multiSigWallet.connect(owner1).executeTransaction(0)
      ).to.be.revertedWithCustomError(multiSigWallet, "InsufficientConfirmations");
    });

    it("Should reject execution by non-owner", async function () {
      await multiSigWallet.connect(owner1).submitTransaction(
        nonOwner.address,
        ethers.parseEther("0.1"),
        "0x"
      );
      await multiSigWallet.connect(owner2).confirmTransaction(0);

      await expect(
        multiSigWallet.connect(nonOwner).executeTransaction(0)
      ).to.be.revertedWithCustomError(multiSigWallet, "NotOwner");
    });

    it("Should reject execution of non-existent transaction", async function () {
      await expect(
        multiSigWallet.connect(owner1).executeTransaction(999)
      ).to.be.revertedWithCustomError(multiSigWallet, "TxDoesNotExist");
    });

    it("Should reject execution of already executed transaction", async function () {
      await multiSigWallet.connect(owner1).submitTransaction(
        nonOwner.address,
        ethers.parseEther("0.1"),
        "0x"
      );
      await multiSigWallet.connect(owner2).confirmTransaction(0);
      await multiSigWallet.connect(owner1).executeTransaction(0);

      await expect(
        multiSigWallet.connect(owner1).executeTransaction(0)
      ).to.be.revertedWithCustomError(multiSigWallet, "TxAlreadyExecuted");
    });

    it("Should handle failed transaction execution", async function () {
      const FailingContract = await ethers.getContractFactory("FailingContract");
      const failingContract = await FailingContract.deploy();
      
      await multiSigWallet.connect(owner1).submitTransaction(
        await failingContract.getAddress(),
        ethers.parseEther("0.1"),
        "0x"
      );
      await multiSigWallet.connect(owner2).confirmTransaction(0);

      await expect(
        multiSigWallet.connect(owner1).executeTransaction(0)
      ).to.be.revertedWithCustomError(multiSigWallet, "TxExecutionFailed");
    });
  });

  describe("Revoking Confirmations", function () {
    beforeEach(async function () {
      await multiSigWallet.connect(owner1).submitTransaction(
        nonOwner.address,
        ethers.parseEther("0.1"),
        "0x"
      );
    });

    it("Should allow owner to revoke their confirmation", async function () {
      await multiSigWallet.connect(owner2).confirmTransaction(0);

      await expect(
        multiSigWallet.connect(owner2).revokeConfirmation(0)
      )
        .to.emit(multiSigWallet, "RevokeConfirmation")
        .withArgs(owner2.address, 0);

      const confirmed = await multiSigWallet.isConfirmed(0, owner2.address);
      expect(confirmed).to.be.false;

      const [to, value, data, executed, confirmations] = 
        await multiSigWallet.getTransaction(0);
      expect(confirmations).to.equal(1);
    });

    it("Should reject revocation by non-owner", async function () {
      await expect(
        multiSigWallet.connect(nonOwner).revokeConfirmation(0)
      ).to.be.revertedWithCustomError(multiSigWallet, "NotOwner");
    });

    it("Should reject revocation of non-confirmed transaction", async function () {
      await expect(
        multiSigWallet.connect(owner2).revokeConfirmation(0)
      ).to.be.revertedWithCustomError(multiSigWallet, "NotConfirmed");
    });

    it("Should reject revocation of executed transaction", async function () {
      await multiSigWallet.connect(owner2).confirmTransaction(0);
      
      await owner1.sendTransaction({
        to: await multiSigWallet.getAddress(),
        value: ethers.parseEther("1.0"),
      });
      await multiSigWallet.connect(owner1).executeTransaction(0);

      await expect(
        multiSigWallet.connect(owner2).revokeConfirmation(0)
      ).to.be.revertedWithCustomError(multiSigWallet, "TxAlreadyExecuted");
    });
  });

  describe("Owner Management", function () {
    it("Should allow adding a new owner", async function () {
      await expect(
        multiSigWallet.connect(owner1).addOwner(nonOwner.address)
      )
        .to.emit(multiSigWallet, "OwnerAddition")
        .withArgs(nonOwner.address);

      expect(await multiSigWallet.isOwner(nonOwner.address)).to.be.true;
      
      const allOwners = await multiSigWallet.getOwners();
      expect(allOwners).to.have.lengthOf(4);
      expect(allOwners).to.include(nonOwner.address);
    });

    it("Should reject adding zero address as owner", async function () {
      await expect(
        multiSigWallet.connect(owner1).addOwner(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(multiSigWallet, "InvalidOwnerAddress");
    });

    it("Should reject adding existing owner", async function () {
      await expect(
        multiSigWallet.connect(owner1).addOwner(owner2.address)
      ).to.be.revertedWithCustomError(multiSigWallet, "AlreadyOwner");
    });

    it("Should allow removing an owner", async function () {
      await expect(
        multiSigWallet.connect(owner1).removeOwner(owner3.address)
      )
        .to.emit(multiSigWallet, "OwnerRemoval")
        .withArgs(owner3.address);

      expect(await multiSigWallet.isOwner(owner3.address)).to.be.false;
      
      const allOwners = await multiSigWallet.getOwners();
      expect(allOwners).to.have.lengthOf(2);
      expect(allOwners).to.not.include(owner3.address);
    });

    it("Should reject removing last owner", async function () {
      await multiSigWallet.connect(owner1).changeRequirement(1);
      
      await multiSigWallet.connect(owner1).removeOwner(owner3.address);
      await multiSigWallet.connect(owner1).removeOwner(owner2.address);

      await expect(
        multiSigWallet.connect(owner1).removeOwner(owner1.address)
      ).to.be.revertedWithCustomError(multiSigWallet, "NotEnoughOwners");
    });

    it("Should reject removing non-existent owner", async function () {
      await expect(
        multiSigWallet.connect(owner1).removeOwner(nonOwner.address)
      ).to.be.revertedWithCustomError(multiSigWallet, "NotOwner");
    });
  });

  describe("Changing Requirements", function () {
    it("Should allow changing confirmation threshold", async function () {
      await expect(
        multiSigWallet.connect(owner1).changeRequirement(3)
      )
        .to.emit(multiSigWallet, "RequirementChange")
        .withArgs(3);

      const newThreshold = await multiSigWallet.numConfirmationsRequired();
      expect(newThreshold).to.equal(3);
    });

    it("Should reject setting threshold to zero", async function () {
      await expect(
        multiSigWallet.connect(owner1).changeRequirement(0)
      ).to.be.revertedWithCustomError(multiSigWallet, "InvalidConfirmationThreshold");
    });

    it("Should reject setting threshold greater than owner count", async function () {
      await expect(
        multiSigWallet.connect(owner1).changeRequirement(4)
      ).to.be.revertedWithCustomError(multiSigWallet, "InvalidConfirmationThreshold");
    });

    it("Should reject removing owner if it would invalidate threshold", async function () {
      await multiSigWallet.connect(owner1).changeRequirement(3);

      await expect(
        multiSigWallet.connect(owner1).removeOwner(owner3.address)
      ).to.be.revertedWithCustomError(multiSigWallet, "InvalidConfirmationThreshold");
    });
  });

  describe("Edge Cases and Security", function () {
    it("Should handle transaction with data (function call)", async function () {
      const SimpleContract = await ethers.getContractFactory("SimpleContract");
      const simpleContract = await SimpleContract.deploy();
      const contractAddress = await simpleContract.getAddress();

      const functionData = simpleContract.interface.encodeFunctionData("setValue", [42]);

      await multiSigWallet.connect(owner1).submitTransaction(
        contractAddress,
        0,
        functionData
      );
      await multiSigWallet.connect(owner2).confirmTransaction(0);
      await multiSigWallet.connect(owner1).executeTransaction(0);

      expect(await simpleContract.value()).to.equal(42);
    });

    it("Should maintain correct state after multiple operations", async function () {
      await owner1.sendTransaction({
        to: await multiSigWallet.getAddress(),
        value: ethers.parseEther("2.0"),
      });

      await multiSigWallet.connect(owner1).submitTransaction(
        owner2.address,
        ethers.parseEther("0.5"),
        "0x"
      );
      await multiSigWallet.connect(owner2).submitTransaction(
        owner3.address,
        ethers.parseEther("0.3"),
        "0x"
      );

      await multiSigWallet.connect(owner2).confirmTransaction(0);
      await multiSigWallet.connect(owner1).executeTransaction(0);

      await multiSigWallet.connect(owner3).confirmTransaction(1);

      const tx0 = await multiSigWallet.getTransaction(0);
      const tx1 = await multiSigWallet.getTransaction(1);
      
      expect(tx0.executed).to.be.true;
      expect(tx1.executed).to.be.false;
      expect(tx1.numConfirmations).to.equal(2);
    });

    it("Should get all owners correctly", async function () {
      const allOwners = await multiSigWallet.getOwners();
      expect(allOwners).to.have.lengthOf(3);
      expect(allOwners).to.include.members(owners);
    });

    it("Should get transaction count correctly", async function () {
      expect(await multiSigWallet.getTransactionCount()).to.equal(0);

      await multiSigWallet.connect(owner1).submitTransaction(
        nonOwner.address,
        ethers.parseEther("0.1"),
        "0x"
      );

      expect(await multiSigWallet.getTransactionCount()).to.equal(1);
    });
  });
});
