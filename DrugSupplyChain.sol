pragma solidity ^0.8.24;

contract DrugSupplyChain {
    enum Role {
        None,
        Admin,
        Manufacturer,
        Distributor,
        Retailer
    }

    enum ShipmentStatus {
        None,
        Dispatched,
        Received
    }

    struct Batch {
        uint256 id;
        string productCode;
        uint256 quantity;
        address manufacturer;
        address currentOwner;
        bool exists;
        bool isSafe;
        bool conditionVerified;
        string storageRef;
    }

    struct Shipment {
        uint256 id;
        uint256 batchId;
        uint256 quantity;
        address from;
        address to;
        ShipmentStatus status;
    }

    address public admin;
    uint256 public nextBatchId = 1;
    uint256 public nextShipmentId = 1;

    mapping(address => Role) public roles;
    mapping(uint256 => Batch) private batches;
    mapping(uint256 => Shipment) private shipments;
    mapping(uint256 => bool) public shipmentPending;

    event RoleAssigned(address indexed account, Role role);
    event BatchCreated(uint256 indexed batchId, string productCode, uint256 quantity, address indexed manufacturer);
    event ShipmentDispatched(uint256 indexed shipmentId, uint256 indexed batchId, address indexed from, address to, uint256 quantity);
    event ShipmentReceived(uint256 indexed shipmentId, uint256 indexed batchId, address indexed receiver, uint256 quantity);
    event OwnershipTransferred(uint256 indexed batchId, address indexed from, address indexed to);
    event ConditionVerified(uint256 indexed batchId, bool isSafe, string conditionRef, address indexed verifier);
    event ConditionBreach(uint256 indexed batchId, string conditionRef, address indexed reporter);
    event MismatchReported(uint256 indexed shipmentId, uint256 expectedQuantity, uint256 receivedQuantity, address indexed reporter);
    event StorageUpdated(uint256 indexed batchId, string storageRef, address indexed updater);
    event CustomerVerified(uint256 indexed batchId, address indexed customer, bool authentic);

    modifier onlyAdmin() {
        require(msg.sender == admin, "Admin only");
        _;
    }

    modifier onlyRole(Role role) {
        require(roles[msg.sender] == role, "Unauthorized role");
        _;
    }

    modifier batchExists(uint256 batchId) {
        require(batches[batchId].exists, "Batch not found");
        _;
    }

    constructor() {
        admin = msg.sender;
        roles[msg.sender] = Role.Admin;
        emit RoleAssigned(msg.sender, Role.Admin);
    }

    function assignRole(address account, Role role) external onlyAdmin {
        require(account != address(0), "Invalid address");
        require(role != Role.Admin, "Admin role is fixed");
        require(role != Role.None, "Invalid role");

        roles[account] = role;
        emit RoleAssigned(account, role);
    }

    function createBatch(
        string calldata productCode,
        uint256 quantity
    ) external onlyRole(Role.Manufacturer) returns (uint256) {
        require(bytes(productCode).length > 0, "Product code required");
        require(quantity > 0, "Invalid quantity");

        uint256 batchId = nextBatchId++;

        batches[batchId] = Batch({
            id: batchId,
            productCode: productCode,
            quantity: quantity,
            manufacturer: msg.sender,
            currentOwner: msg.sender,
            exists: true,
            isSafe: false,
            conditionVerified: false,
            storageRef: ""
        });

        emit BatchCreated(batchId, productCode, quantity, msg.sender);

        return batchId;
    }

    function dispatchShipment(
        uint256 batchId,
        address receiver,
        uint256 quantity
    ) external batchExists(batchId) returns (uint256) {
        Batch storage batch = batches[batchId];

        require(batch.currentOwner == msg.sender, "Not current owner");
        require(
            roles[msg.sender] == Role.Manufacturer ||
            roles[msg.sender] == Role.Distributor,
            "Sender cannot dispatch"
        );
        require(
            roles[receiver] == Role.Distributor ||
            roles[receiver] == Role.Retailer,
            "Invalid receiver role"
        );
        require(receiver != msg.sender, "Invalid receiver");
        require(quantity == batch.quantity, "Quantity must match batch");
        require(!shipmentPending[batchId], "Shipment already pending");

        uint256 shipmentId = nextShipmentId++;

        shipments[shipmentId] = Shipment({
            id: shipmentId,
            batchId: batchId,
            quantity: quantity,
            from: msg.sender,
            to: receiver,
            status: ShipmentStatus.Dispatched
        });

        shipmentPending[batchId] = true;

        emit ShipmentDispatched(
            shipmentId,
            batchId,
            msg.sender,
            receiver,
            quantity
        );

        return shipmentId;
    }

    function receiveShipment(
        uint256 shipmentId
    ) external returns (bool) {
        Shipment storage shipment = shipments[shipmentId];

        require(
            shipment.status == ShipmentStatus.Dispatched,
            "Invalid shipment"
        );
        require(shipment.to == msg.sender, "Not authorized receiver");

        Batch storage batch = batches[shipment.batchId];

        shipment.status = ShipmentStatus.Received;
        batch.currentOwner = msg.sender;
        shipmentPending[shipment.batchId] = false;

        emit ShipmentReceived(
            shipmentId,
            shipment.batchId,
            msg.sender,
            shipment.quantity
        );

        emit OwnershipTransferred(
            shipment.batchId,
            shipment.from,
            msg.sender
        );

        return true;
    }

    function transferOwnership(
        uint256 batchId,
        address newOwner
    ) external batchExists(batchId) returns (bool) {
        Batch storage batch = batches[batchId];

        require(batch.currentOwner == msg.sender, "Not current owner");
        require(!shipmentPending[batchId], "Shipment pending");
        require(newOwner != address(0), "Invalid address");
        require(
            roles[newOwner] == Role.Distributor ||
            roles[newOwner] == Role.Retailer,
            "Invalid new owner"
        );

        address previousOwner = batch.currentOwner;
        batch.currentOwner = newOwner;

        emit OwnershipTransferred(batchId, previousOwner, newOwner);

        return true;
    }

    function verifyCondition(
        uint256 batchId,
        bool isSafe,
        string calldata conditionRef
    ) external batchExists(batchId) returns (bool) {
        Batch storage batch = batches[batchId];

        require(
            batch.currentOwner == msg.sender || msg.sender == admin,
            "Not authorized"
        );

        batch.isSafe = isSafe;
        batch.conditionVerified = true;

        emit ConditionVerified(batchId, isSafe, conditionRef, msg.sender);

        if (!isSafe) {
            emit ConditionBreach(batchId, conditionRef, msg.sender);
        }

        return isSafe;
    }

    function reportConditionBreach(
        uint256 batchId,
        string calldata conditionRef
    ) external batchExists(batchId) {
        Batch storage batch = batches[batchId];

        require(
            batch.currentOwner == msg.sender || msg.sender == admin,
            "Not authorized"
        );

        batch.isSafe = false;
        batch.conditionVerified = true;

        emit ConditionBreach(batchId, conditionRef, msg.sender);
        emit ConditionVerified(batchId, false, conditionRef, msg.sender);
    }

    function reportMismatch(
        uint256 shipmentId,
        uint256 receivedQuantity
    ) external {
        Shipment storage shipment = shipments[shipmentId];

        require(
            shipment.status != ShipmentStatus.None,
            "Shipment not found"
        );
        require(
            msg.sender == shipment.from ||
            msg.sender == shipment.to ||
            msg.sender == admin,
            "Not authorized"
        );
        require(receivedQuantity != shipment.quantity, "No mismatch");

        emit MismatchReported(
            shipmentId,
            shipment.quantity,
            receivedQuantity,
            msg.sender
        );
    }

    function updateStorage(
        uint256 batchId,
        string calldata storageRef
    ) external batchExists(batchId) {
        Batch storage batch = batches[batchId];

        require(
            batch.currentOwner == msg.sender || msg.sender == admin,
            "Not authorized"
        );
        require(bytes(storageRef).length > 0, "Storage reference required");

        batch.storageRef = storageRef;

        emit StorageUpdated(batchId, storageRef, msg.sender);
    }

    function verifyCustomer(
        uint256 batchId
    ) external batchExists(batchId) returns (bool) {
        emit CustomerVerified(batchId, msg.sender, true);
        return true;
    }

    function getBatch(
        uint256 batchId
    ) external view batchExists(batchId) returns (Batch memory) {
        return batches[batchId];
    }

    function getShipment(
        uint256 shipmentId
    ) external view returns (Shipment memory) {
        require(
            shipments[shipmentId].status != ShipmentStatus.None,
            "Shipment not found"
        );

        return shipments[shipmentId];
    }
}
