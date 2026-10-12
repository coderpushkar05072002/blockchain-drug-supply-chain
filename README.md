Blockchain-Based Drug Inventory and Supply Chain Tracking System

Project Overview

This repository contains the Solidity smart contract prototype for a blockchain-based drug inventory and supply chain tracking system. The contract demonstrates batch registration, role-based permissions, shipment dispatch and receipt, ownership tracking, condition-status reporting, discrepancy reporting, storage-reference updates, and basic customer verification.

The current implementation is designed as a functional prototype demonstrated using the Remix Ethereum IDE and Remix Virtual Machine.

# Technology Stack

- Solidity `^0.8.24`
- Remix Ethereum IDE
- Ethereum Virtual Machine (EVM)-compatible smart contract architecture

# Core Features

- Role Management: Admin assigns Manufacturer, Distributor, and Retailer roles.
- Batch Registration: Manufacturers register medicine batches with a product code and quantity.
- Shipment Tracking: Authorized participants dispatch and receive shipments.
- Custody Tracking: Batch ownership changes when the designated receiver accepts a shipment.
- Condition Reporting: Authorized users can record condition status and report condition breaches.
- Discrepancy Reporting: The contract emits events for reported shipment quantity mismatches.
- Storage References: Authorized users can update a batch's storage reference.
- Customer Verification: A basic function checks batch existence and emits a verification event.

# Requirements

- A modern web browser
- Internet access
- Access to the Remix Ethereum IDE

No local Solidity compiler installation is required for the basic Remix demonstration.

# Installation and Setup

1. Open [Remix IDE](https://remix.ethereum.org/).
2. Create a Solidity file named `DrugSupplyChain.sol`.
3. Copy the contract source code from this repository into the file.
4. Open the Solidity Compiler panel.
5. Select a compatible Solidity compiler version, such as `0.8.24`.
6. Compile the contract and confirm that no compilation errors are reported.

# Deployment Instructions

1. Open the Deploy & Run Transactions panel in Remix.
2. Select Remix VM as the execution environment.
3. Select an account to deploy the contract. This account becomes the administrator.
4. Select `DrugSupplyChain` from the contract dropdown.
5. Click Deploy.
6. Expand the deployed contract to access its functions.

The Remix VM is a local simulated blockchain environment. This procedure does not deploy the contract to a public Ethereum network.

# Demonstration Workflow

1. Assign Manufacturer, Distributor, and Retailer roles using `assignRole`.
2. Register a batch using `createBatch`.
3. Record an initial condition status using `verifyCondition`.
4. Update the storage reference using `updateStorage`.
5. Dispatch a shipment using `dispatchShipment`.
6. Receive the shipment from the designated receiver account using `receiveShipment`.
7. Repeat the dispatch and receipt process to demonstrate the custody chain.
8. Report a quantity discrepancy using `reportMismatch`.
9. Record a condition breach using `reportConditionBreach`.
10. Update the storage reference and perform basic customer verification.
11. Query the final batch and shipment records using `getBatch` and `getShipment`.

For successful shipment receipt, the caller must be the receiver address recorded in the shipment. Each shipment should be received only once.

# Architecture and Data Handling

The smart contract records critical state and audit events on-chain, including batch details, shipment status, ownership transitions, condition flags, and storage references.

A proposed application architecture may use a frontend and backend with an off-chain database for detailed operational records, documents, and telemetry metadata. Live IoT integration, continuous sensor ingestion, and a production frontend/backend are not implemented in this contract.

# Current Limitations

- Condition references are supplied as function inputs; live IoT sensors are not integrated.
- Quantity mismatch reporting emits an event but does not modify batch quantity or automatically reject a shipment.
- Customer verification checks batch existence and does not independently authenticate physical medicine packaging.
- The prototype has not been represented as a production-audited or publicly deployed contract.
- Automated testing, security auditing, and production deployment are separate engineering activities.

# License

No license has been specified for this repository. Contact the project owner before reusing or redistributing the code.
