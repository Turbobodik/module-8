// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title MultiSigWallet
 * @notice A multi-signature wallet contract that requires multiple owner confirmations
 *         before executing transactions. Provides secure collective control over funds
 *         and contract interactions.
 */
contract MultiSigWallet {
    event Deposit(address indexed sender, uint256 amount, uint256 balance);
    event SubmitTransaction(
        address indexed owner,
        uint256 indexed txIndex,
        address indexed to,
        uint256 value,
        bytes data
    );
    event ConfirmTransaction(address indexed owner, uint256 indexed txIndex);
    event RevokeConfirmation(address indexed owner, uint256 indexed txIndex);
    event ExecuteTransaction(address indexed owner, uint256 indexed txIndex);
    event OwnerAddition(address indexed owner);
    event OwnerRemoval(address indexed owner);
    event RequirementChange(uint256 required);

    // Custom errors for gas-efficient reverts
    error NotOwner();
    error TxDoesNotExist();
    error TxAlreadyExecuted();
    error TxAlreadyConfirmed();
    error InvalidConfirmationThreshold();
    error InvalidOwnerAddress();
    error DuplicateOwner();
    error TxExecutionFailed();
    error InsufficientConfirmations();
    error NotEnoughOwners();
    error AlreadyOwner();
    error NotConfirmed();

    // State variables
    address[] public owners;                                    // Array of owner addresses
    mapping(address => bool) public isOwner;                    // Mapping to check if address is owner
    uint256 public numConfirmationsRequired;                   // Minimum confirmations needed to execute

    struct Transaction {
        address to;                                             // Destination address
        uint256 value;                                          // Amount of Ether to send
        bytes data;                                             // Transaction data payload
        bool executed;                                          // Execution status
        uint256 numConfirmations;                               // Current confirmation count
    }

    mapping(uint256 => mapping(address => bool)) public isConfirmed;  // Transaction index => Owner => Confirmed
    Transaction[] public transactions;                         // Array of all transactions

    // Access control modifier
    modifier onlyOwner() {
        if (!isOwner[msg.sender]) revert NotOwner();
        _;
    }

    modifier txExists(uint256 _txIndex) {
        if (_txIndex >= transactions.length) revert TxDoesNotExist();
        _;
    }

    modifier notExecuted(uint256 _txIndex) {
        if (transactions[_txIndex].executed) revert TxAlreadyExecuted();
        _;
    }

    modifier notConfirmed(uint256 _txIndex) {
        if (isConfirmed[_txIndex][msg.sender]) revert TxAlreadyConfirmed();
        _;
    }

    /**
     * @notice Initializes the multi-sig wallet with owners and confirmation threshold
     * @param _owners Array of owner addresses
     * @param _numConfirmationsRequired Minimum number of confirmations required to execute transactions
     * @dev Validates that owners array is non-empty, threshold is valid, and no duplicate/zero addresses
     */
    constructor(address[] memory _owners, uint256 _numConfirmationsRequired) {
        if (_owners.length == 0) revert NotEnoughOwners();
        if (_numConfirmationsRequired == 0 || _numConfirmationsRequired > _owners.length) {
            revert InvalidConfirmationThreshold();
        }

        for (uint256 i = 0; i < _owners.length; i++) {
            address owner = _owners[i];

            if (owner == address(0)) revert InvalidOwnerAddress();
            if (isOwner[owner]) revert DuplicateOwner();

            isOwner[owner] = true;
            owners.push(owner);
        }

        numConfirmationsRequired = _numConfirmationsRequired;
    }

    /**
     * @notice Allows the contract to receive Ether via direct transfer
     */
    receive() external payable {
        emit Deposit(msg.sender, msg.value, address(this).balance);
    }

    /**
     * @notice Fallback function to receive Ether with data
     */
    fallback() external payable {
        emit Deposit(msg.sender, msg.value, address(this).balance);
    }

    /**
     * @notice Submits a new transaction proposal
     * @param _to Destination address for the transaction
     * @param _value Amount of Ether to send (in wei)
     * @param _data Transaction data (function call or empty for simple transfer)
     * @return txIndex Index of the newly created transaction
     * @dev Automatically confirms the transaction by the submitter
     */
    function submitTransaction(
        address _to,
        uint256 _value,
        bytes memory _data
    ) public onlyOwner returns (uint256) {
        uint256 txIndex = transactions.length;

        transactions.push(
            Transaction({
                to: _to,
                value: _value,
                data: _data,
                executed: false,
                numConfirmations: 0
            })
        );

        emit SubmitTransaction(msg.sender, txIndex, _to, _value, _data);

        confirmTransaction(txIndex);  // Auto-confirm by submitter

        return txIndex;
    }

    /**
     * @notice Confirms a pending transaction
     * @param _txIndex Index of the transaction to confirm
     * @dev Requires caller to be owner, transaction to exist, not be executed, and not already confirmed
     */
    function confirmTransaction(uint256 _txIndex)
        public
        onlyOwner
        txExists(_txIndex)
        notExecuted(_txIndex)
        notConfirmed(_txIndex)
    {
        Transaction storage transaction = transactions[_txIndex];
        transaction.numConfirmations += 1;
        isConfirmed[_txIndex][msg.sender] = true;

        emit ConfirmTransaction(msg.sender, _txIndex);
    }

    /**
     * @notice Executes a transaction that has received sufficient confirmations
     * @param _txIndex Index of the transaction to execute
     * @dev Requires sufficient confirmations, marks transaction as executed, and performs external call
     * @dev Reverts if external call fails
     */
    function executeTransaction(uint256 _txIndex)
        public
        onlyOwner
        txExists(_txIndex)
        notExecuted(_txIndex)
    {
        Transaction storage transaction = transactions[_txIndex];

        if (transaction.numConfirmations < numConfirmationsRequired) {
            revert InsufficientConfirmations();
        }

        transaction.executed = true;

        (bool success, ) = transaction.to.call{value: transaction.value}(
            transaction.data
        );
        if (!success) revert TxExecutionFailed();

        emit ExecuteTransaction(msg.sender, _txIndex);
    }

    /**
     * @notice Revokes a previously given confirmation
     * @param _txIndex Index of the transaction to revoke confirmation from
     * @dev Allows owners to change their mind before execution
     */
    function revokeConfirmation(uint256 _txIndex)
        public
        onlyOwner
        txExists(_txIndex)
        notExecuted(_txIndex)
    {
        if (!isConfirmed[_txIndex][msg.sender]) revert NotConfirmed();

        Transaction storage transaction = transactions[_txIndex];
        transaction.numConfirmations -= 1;
        isConfirmed[_txIndex][msg.sender] = false;

        emit RevokeConfirmation(msg.sender, _txIndex);
    }

    /**
     * @notice Adds a new owner to the wallet
     * @param _newOwner Address of the new owner to add
     * @dev Validates address is not zero and not already an owner
     */
    function addOwner(address _newOwner) public onlyOwner {
        if (_newOwner == address(0)) revert InvalidOwnerAddress();
        if (isOwner[_newOwner]) revert AlreadyOwner();

        isOwner[_newOwner] = true;
        owners.push(_newOwner);

        emit OwnerAddition(_newOwner);
    }

    /**
     * @notice Removes an owner from the wallet
     * @param _owner Address of the owner to remove
     * @dev Ensures at least one owner remains and threshold remains valid after removal
     */
    function removeOwner(address _owner) public onlyOwner {
        if (!isOwner[_owner]) revert NotOwner();
        if (owners.length <= 1) revert NotEnoughOwners();
        if (numConfirmationsRequired > owners.length - 1) {
            revert InvalidConfirmationThreshold();
        }

        isOwner[_owner] = false;
        
        // Remove from owners array using swap-and-pop pattern
        for (uint256 i = 0; i < owners.length; i++) {
            if (owners[i] == _owner) {
                owners[i] = owners[owners.length - 1];
                owners.pop();
                break;
            }
        }

        emit OwnerRemoval(_owner);
    }

    /**
     * @notice Changes the number of required confirmations
     * @param _numConfirmationsRequired New confirmation threshold
     * @dev Validates threshold is between 1 and current owner count
     */
    function changeRequirement(uint256 _numConfirmationsRequired) public onlyOwner {
        if (_numConfirmationsRequired == 0 || _numConfirmationsRequired > owners.length) {
            revert InvalidConfirmationThreshold();
        }

        numConfirmationsRequired = _numConfirmationsRequired;
        emit RequirementChange(_numConfirmationsRequired);
    }

    /**
     * @notice Returns the list of all owners
     * @return Array of owner addresses
     */
    function getOwners() public view returns (address[] memory) {
        return owners;
    }

    /**
     * @notice Returns the total number of transactions
     * @return Total transaction count
     */
    function getTransactionCount() public view returns (uint256) {
        return transactions.length;
    }

    /**
     * @notice Returns transaction details by index
     * @param _txIndex Index of the transaction
     * @return to Destination address
     * @return value Amount in wei
     * @return data Transaction data
     * @return executed Execution status
     * @return numConfirmations Current confirmation count
     */
    function getTransaction(uint256 _txIndex)
        public
        view
        returns (
            address to,
            uint256 value,
            bytes memory data,
            bool executed,
            uint256 numConfirmations
        )
    {
        Transaction storage transaction = transactions[_txIndex];
        return (
            transaction.to,
            transaction.value,
            transaction.data,
            transaction.executed,
            transaction.numConfirmations
        );
    }
}
