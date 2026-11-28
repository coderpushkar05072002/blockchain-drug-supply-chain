/**
 * Demo seed for PharmaTrace.
 *
 * Creates multi-org accounts, drugs, batches, shipments, conditions,
 * storage, alerts, and IoT readings. Idempotent: skips if DEMO-MFG-001 exists.
 *
 * Run: npm run db:seed:demo
 */
import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client/client';

const PASSWORD = 'Password@123';
const DEMO_MARKER = 'DEMO-MFG-001';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.POSTGRESQL_URI! }),
});

async function hash(password: string) {
  return bcrypt.hash(password, await bcrypt.genSalt(10));
}

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

function daysAgo(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function upsertUser(input: {
  email: string;
  name: string;
  role: 'super_admin' | 'org_admin' | 'org_staff';
  passwordHash: string;
}) {
  return prisma.user.upsert({
    where: { email: input.email },
    create: {
      email: input.email,
      name: input.name,
      role: input.role,
      password: input.passwordHash,
      isActive: true,
    },
    update: {
      name: input.name,
      role: input.role,
      password: input.passwordHash,
      isActive: true,
    },
  });
}

async function main() {
  const existing = await prisma.organization.findUnique({
    where: { licenseNo: DEMO_MARKER },
  });
  if (existing) {
    console.log('Demo data already present (DEMO-MFG-001). Skipping.');
    console.log('Delete that organization (or wipe DB) to re-seed.');
    return;
  }

  const passwordHash = await hash(PASSWORD);
  const adminEmail =
    process.env.SUPER_ADMIN_EMAIL || 'admin@pharma-trace.local';
  const adminPassword = process.env.SUPER_ADMIN_PASSWORD || 'change-me';

  console.log('Seeding demo data...');

  // --- Users ---
  const superAdmin = await upsertUser({
    email: adminEmail,
    name: 'Super Admin',
    role: 'super_admin',
    passwordHash: await hash(adminPassword),
  });

  const makerAdmin = await upsertUser({
    email: 'maker.admin@demo.local',
    name: 'Maker Admin',
    role: 'org_admin',
    passwordHash,
  });
  const makerStaff = await upsertUser({
    email: 'maker.staff@demo.local',
    name: 'Maker Staff',
    role: 'org_staff',
    passwordHash,
  });
  const maker2Admin = await upsertUser({
    email: 'maker2.admin@demo.local',
    name: 'Maker2 Admin',
    role: 'org_admin',
    passwordHash,
  });
  const distAdmin = await upsertUser({
    email: 'dist.admin@demo.local',
    name: 'Distributor Admin',
    role: 'org_admin',
    passwordHash,
  });
  const distStaff = await upsertUser({
    email: 'dist.staff@demo.local',
    name: 'Distributor Staff',
    role: 'org_staff',
    passwordHash,
  });
  const retailAdmin = await upsertUser({
    email: 'retail.admin@demo.local',
    name: 'Retailer Admin',
    role: 'org_admin',
    passwordHash,
  });

  // --- Organizations ---
  const maker = await prisma.organization.create({
    data: {
      name: 'Demo Pharma Labs',
      type: 'manufacturer',
      status: 'approved',
      licenseNo: DEMO_MARKER,
      walletAddress: '0x1111111111111111111111111111111111111111',
    },
  });
  const maker2 = await prisma.organization.create({
    data: {
      name: 'Other Pharma Co',
      type: 'manufacturer',
      status: 'approved',
      licenseNo: 'DEMO-MFG-002',
      walletAddress: '0x2222222222222222222222222222222222222222',
    },
  });
  const distributor = await prisma.organization.create({
    data: {
      name: 'Demo Distribution Hub',
      type: 'distributor',
      status: 'approved',
      licenseNo: 'DEMO-DST-001',
      walletAddress: '0x3333333333333333333333333333333333333333',
    },
  });
  const retailer = await prisma.organization.create({
    data: {
      name: 'Demo Retail Pharmacy',
      type: 'retailer',
      status: 'approved',
      licenseNo: 'DEMO-RTL-001',
      walletAddress: '0x4444444444444444444444444444444444444444',
    },
  });
  const pendingOrg = await prisma.organization.create({
    data: {
      name: 'Pending Startup Labs',
      type: 'manufacturer',
      status: 'pending',
      licenseNo: 'DEMO-MFG-PENDING',
    },
  });

  // --- Memberships ---
  const memberships = [
    { userId: makerAdmin.id, orgId: maker.id, role: 'org_admin' as const },
    { userId: makerStaff.id, orgId: maker.id, role: 'org_staff' as const },
    { userId: maker2Admin.id, orgId: maker2.id, role: 'org_admin' as const },
    { userId: distAdmin.id, orgId: distributor.id, role: 'org_admin' as const },
    { userId: distStaff.id, orgId: distributor.id, role: 'org_staff' as const },
    { userId: retailAdmin.id, orgId: retailer.id, role: 'org_admin' as const },
  ];
  for (const m of memberships) {
    await prisma.membership.create({ data: { ...m, isActive: true } });
  }

  // --- Drugs ---
  const drugA = await prisma.drug.create({
    data: {
      skuCode: 'DEMO-SKU-PARA',
      name: 'Paracetamol 500mg',
      ownerOrgId: maker.id,
      tempMin: 2,
      tempMax: 8,
      humidityMin: 30,
      humidityMax: 60,
    },
  });
  const drugB = await prisma.drug.create({
    data: {
      skuCode: 'DEMO-SKU-AMOX',
      name: 'Amoxicillin 250mg',
      ownerOrgId: maker.id,
      tempMin: 15,
      tempMax: 25,
      humidityMin: 20,
      humidityMax: 50,
    },
  });
  const drugOther = await prisma.drug.create({
    data: {
      skuCode: 'DEMO-SKU-OTHER',
      name: 'Other Org Syrup',
      ownerOrgId: maker2.id,
      tempMin: 2,
      tempMax: 8,
      humidityMin: 30,
      humidityMax: 60,
    },
  });

  // --- Batches ---
  // Batch still at manufacturer (inventory)
  const batchInventory = await prisma.batch.create({
    data: {
      batchNo: 'DEMO-BATCH-INV',
      skuId: drugA.id,
      manufacturerOrgId: maker.id,
      ownerOrgId: maker.id,
      manufactureDate: daysAgo(30),
      expiryDate: daysAgo(-365),
      quantity: 500,
      status: 'approved',
    },
  });
  await prisma.qrRecord.create({
    data: {
      qrIdentifier: batchInventory.batchNo,
      entityType: 'batch',
      entityId: batchInventory.id,
    },
  });
  await prisma.custodyTransfer.create({
    data: {
      batchId: batchInventory.id,
      toOrgId: maker.id,
      quantity: batchInventory.quantity,
    },
  });

  // Batch in transit to distributor
  const batchTransit = await prisma.batch.create({
    data: {
      batchNo: 'DEMO-BATCH-TRANSIT',
      skuId: drugA.id,
      manufacturerOrgId: maker.id,
      ownerOrgId: maker.id,
      manufactureDate: daysAgo(20),
      expiryDate: daysAgo(-300),
      quantity: 200,
      status: 'approved',
    },
  });
  await prisma.qrRecord.create({
    data: {
      qrIdentifier: batchTransit.batchNo,
      entityType: 'batch',
      entityId: batchTransit.id,
    },
  });
  await prisma.custodyTransfer.create({
    data: {
      batchId: batchTransit.id,
      toOrgId: maker.id,
      quantity: batchTransit.quantity,
    },
  });
  const shipmentTransit = await prisma.shipment.create({
    data: {
      batchId: batchTransit.id,
      fromOrgId: maker.id,
      toOrgId: distributor.id,
      quantity: batchTransit.quantity,
      status: 'in_transit',
      vehicleDetails: 'Truck DEMO-12, Refrigerated',
      driverDetails: 'Ravi Kumar, DL-DEMO-1',
      dispatchedAt: hoursAgo(6),
    },
  });

  // Batch delivered to distributor
  const batchAtDist = await prisma.batch.create({
    data: {
      batchNo: 'DEMO-BATCH-DIST',
      skuId: drugB.id,
      manufacturerOrgId: maker.id,
      ownerOrgId: distributor.id,
      manufactureDate: daysAgo(40),
      expiryDate: daysAgo(-400),
      quantity: 150,
      status: 'approved',
    },
  });
  await prisma.qrRecord.create({
    data: {
      qrIdentifier: batchAtDist.batchNo,
      entityType: 'batch',
      entityId: batchAtDist.id,
    },
  });
  const shipmentDelivered = await prisma.shipment.create({
    data: {
      batchId: batchAtDist.id,
      fromOrgId: maker.id,
      toOrgId: distributor.id,
      quantity: 150,
      status: 'delivered',
      vehicleDetails: 'Van DEMO-7',
      driverDetails: 'S. Patel',
      dispatchedAt: daysAgo(5),
      receivedAt: daysAgo(4),
    },
  });
  await prisma.custodyTransfer.create({
    data: {
      batchId: batchAtDist.id,
      shipmentId: shipmentDelivered.id,
      fromOrgId: maker.id,
      toOrgId: distributor.id,
      quantity: 150,
      transferredAt: daysAgo(4),
    },
  });

  // Low-stock batch at manufacturer (triggers alert threshold)
  const batchLow = await prisma.batch.create({
    data: {
      batchNo: 'DEMO-BATCH-LOW',
      skuId: drugB.id,
      manufacturerOrgId: maker.id,
      ownerOrgId: maker.id,
      manufactureDate: daysAgo(10),
      expiryDate: daysAgo(-200),
      quantity: 8,
      status: 'approved',
    },
  });
  await prisma.qrRecord.create({
    data: {
      qrIdentifier: batchLow.batchNo,
      entityType: 'batch',
      entityId: batchLow.id,
    },
  });
  await prisma.alert.create({
    data: {
      recipientOrgId: maker.id,
      type: 'low_stock',
      severity: 'medium',
      status: 'open',
      entityType: 'batch',
      entityId: batchLow.id,
    },
  });

  // Other manufacturer's batch (isolation)
  const batchOther = await prisma.batch.create({
    data: {
      batchNo: 'DEMO-BATCH-OTHER',
      skuId: drugOther.id,
      manufacturerOrgId: maker2.id,
      ownerOrgId: maker2.id,
      manufactureDate: daysAgo(15),
      expiryDate: daysAgo(-250),
      quantity: 80,
      status: 'approved',
    },
  });
  await prisma.qrRecord.create({
    data: {
      qrIdentifier: batchOther.batchNo,
      entityType: 'batch',
      entityId: batchOther.id,
    },
  });

  // --- Conditions ---
  const safeReading = await prisma.conditionReading.create({
    data: {
      batchId: batchInventory.id,
      temperature: 5,
      humidity: 45,
      recordedByUserId: makerStaff.id,
      source: 'manual',
      recordedAt: hoursAgo(3),
    },
  });
  await prisma.conditionResult.create({
    data: {
      readingId: safeReading.id,
      result: 'safe',
      thresholdRef: 'temp 2-8 / humidity 30-60',
    },
  });

  const unsafeReading = await prisma.conditionReading.create({
    data: {
      batchId: batchTransit.id,
      shipmentId: shipmentTransit.id,
      temperature: 18,
      humidity: 70,
      recordedByUserId: makerAdmin.id,
      source: 'manual',
      recordedAt: hoursAgo(2),
    },
  });
  await prisma.conditionResult.create({
    data: {
      readingId: unsafeReading.id,
      result: 'unsafe',
      thresholdRef: 'temp 2-8 / humidity 30-60',
      breachRef: 'temperature,humidity',
    },
  });
  await prisma.alert.create({
    data: {
      recipientOrgId: maker.id,
      type: 'condition_breach',
      severity: 'high',
      status: 'open',
      entityType: 'batch',
      entityId: batchTransit.id,
    },
  });

  // --- Storage ---
  await prisma.storageRecord.create({
    data: {
      batchId: batchInventory.id,
      orgId: maker.id,
      location: 'Cold Room A, Rack 3',
      conditionSummary: '2-8C controlled storage',
      updatedByUserId: makerStaff.id,
    },
  });
  await prisma.storageRecord.create({
    data: {
      batchId: batchAtDist.id,
      orgId: distributor.id,
      location: 'Hub Warehouse B',
      conditionSummary: 'Ambient 15-25C',
      updatedByUserId: distStaff.id,
    },
  });

  // --- Audit samples ---
  await prisma.auditEvent.createMany({
    data: [
      {
        orgId: maker.id,
        event: 'batch.created',
        actorUserId: makerAdmin.id,
        entityType: 'batch',
        entityId: batchInventory.id,
        occurredAt: daysAgo(30),
      },
      {
        orgId: maker.id,
        event: 'shipment.dispatched',
        actorUserId: makerAdmin.id,
        entityType: 'shipment',
        entityId: shipmentTransit.id,
        occurredAt: hoursAgo(6),
      },
      {
        orgId: distributor.id,
        event: 'shipment.received',
        actorUserId: distAdmin.id,
        entityType: 'shipment',
        entityId: shipmentDelivered.id,
        occurredAt: daysAgo(4),
      },
    ],
  });

  // --- IoT readings (today + older for date-range demos) ---
  const iotRows = [
    // DEMO-BATCH-INV — today
    {
      sensorId: 'DHT22_WAREHOUSE_A',
      batchNo: batchInventory.batchNo,
      temperature: 4.2,
      humidity: 42.5,
      latitude: 28.6139,
      longitude: 77.209,
      recordedAt: hoursAgo(1),
    },
    {
      sensorId: 'DHT22_WAREHOUSE_A',
      batchNo: batchInventory.batchNo,
      temperature: 5.1,
      humidity: 44.0,
      latitude: 28.614,
      longitude: 77.2091,
      recordedAt: hoursAgo(4),
    },
    // DEMO-BATCH-TRANSIT — today (in transit truck)
    {
      sensorId: 'DHT22_TRUCK_12',
      batchNo: batchTransit.batchNo,
      temperature: 6.8,
      humidity: 48.2,
      latitude: 28.7041,
      longitude: 77.1025,
      recordedAt: hoursAgo(2),
    },
    {
      sensorId: 'DHT22_TRUCK_12',
      batchNo: batchTransit.batchNo,
      temperature: 17.5,
      humidity: 72.0,
      latitude: 28.5355,
      longitude: 77.391,
      recordedAt: hoursAgo(0.5),
    },
    // DEMO-BATCH-DIST — today + yesterday
    {
      sensorId: 'DHT22_HUB_B',
      batchNo: batchAtDist.batchNo,
      temperature: 20.1,
      humidity: 35.5,
      latitude: 19.076,
      longitude: 72.8777,
      recordedAt: hoursAgo(3),
    },
    {
      sensorId: 'DHT22_HUB_B',
      batchNo: batchAtDist.batchNo,
      temperature: 19.4,
      humidity: 38.0,
      latitude: 19.076,
      longitude: 72.8777,
      recordedAt: daysAgo(1),
    },
    // DEMO-BATCH-OTHER — isolation batch
    {
      sensorId: 'DHT22_OTHER',
      batchNo: batchOther.batchNo,
      temperature: 3.5,
      humidity: 40.0,
      latitude: 12.9716,
      longitude: 77.5946,
      recordedAt: hoursAgo(2),
    },
  ];

  await prisma.iotReading.createMany({ data: iotRows });

  console.log('\nDemo seed complete.\n');
  console.log('=== Accounts (password for org users: Password@123) ===');
  console.log(`Super Admin : ${adminEmail} / ${adminPassword}`);
  console.log('Maker Admin : maker.admin@demo.local');
  console.log('Maker Staff : maker.staff@demo.local');
  console.log('Maker2 Admin: maker2.admin@demo.local  (isolation org)');
  console.log('Dist Admin  : dist.admin@demo.local');
  console.log('Dist Staff  : dist.staff@demo.local');
  console.log('Retail Admin: retail.admin@demo.local');
  console.log('\n=== Org IDs (use as x-org-id) ===');
  console.log(`Manufacturer : ${maker.id}`);
  console.log(`Manufacturer2: ${maker2.id}`);
  console.log(`Distributor  : ${distributor.id}`);
  console.log(`Retailer     : ${retailer.id}`);
  console.log(`Pending org  : ${pendingOrg.id}`);
  console.log('\n=== Sample batches ===');
  console.log('DEMO-BATCH-INV     — at manufacturer inventory');
  console.log('DEMO-BATCH-TRANSIT — in transit to distributor');
  console.log('DEMO-BATCH-DIST    — with distributor');
  console.log('DEMO-BATCH-LOW     — low stock at manufacturer');
  console.log('DEMO-BATCH-OTHER   — other manufacturer (isolation)');
  console.log(`\nSuper admin id: ${superAdmin.id}`);
  console.log(`Shipment in transit: ${shipmentTransit.id}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
