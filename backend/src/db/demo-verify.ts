/**
 * Smoke / isolation checks against a running API + demo seed.
 *
 * Requires: server running, demo seed applied.
 * Run: npm run db:verify:demo
 */
import 'dotenv/config';

const BASE = process.env.API_URL || 'http://localhost:3000';
const PASSWORD = 'Password@123';

type Json = {
  success?: boolean;
  statusCode?: number;
  message?: string;
  data?: Record<string, unknown>;
};

async function req(
  method: string,
  path: string,
  opts: {
    token?: string;
    orgId?: string;
    body?: unknown;
  } = {},
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.orgId) headers['x-org-id'] = opts.orgId;

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const json = (await res.json()) as Json;
  return { status: res.status, json };
}

async function login(email: string, password = PASSWORD) {
  const { status, json } = await req('POST', '/api/auth/login', {
    body: { email, password },
  });
  if (status !== 200 || !json.data?.accessToken) {
    throw new Error(`Login failed for ${email}: ${status} ${json.message}`);
  }
  return json.data.accessToken as string;
}

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`  OK  ${msg}`);
}

async function main() {
  console.log(`Verifying against ${BASE}\n`);

  const health = await req('GET', '/');
  assert(health.status === 200, 'GET / healthy');

  const adminEmail =
    process.env.SUPER_ADMIN_EMAIL || 'admin@pharma-trace.local';
  const adminPass = process.env.SUPER_ADMIN_PASSWORD || 'change-me';
  const adminToken = await login(adminEmail, adminPass);
  console.log('  OK  super admin login');

  const orgs = await req('GET', '/api/admin/organizations?limit=50', {
    token: adminToken,
  });
  assert(orgs.status === 200, 'admin lists organizations');
  const items = (
    orgs.json.data as { items: Array<{ id: string; licenseNo: string }> }
  ).items;
  const maker = items.find((o) => o.licenseNo === 'DEMO-MFG-001');
  const maker2 = items.find((o) => o.licenseNo === 'DEMO-MFG-002');
  const dist = items.find((o) => o.licenseNo === 'DEMO-DST-001');
  assert(maker && maker2 && dist, 'demo orgs present');

  const makerToken = await login('maker.admin@demo.local');
  const maker2Token = await login('maker2.admin@demo.local');
  const distToken = await login('dist.admin@demo.local');
  const staffToken = await login('maker.staff@demo.local');

  // Org cannot call admin
  const blocked = await req('GET', '/api/admin/dashboard', {
    token: makerToken,
  });
  assert(blocked.status === 403, 'org admin blocked from /api/admin');

  // Maker sees own batches, not OTHER only
  const makerBatches = await req('GET', '/api/org/batches?limit=50', {
    token: makerToken,
    orgId: maker!.id,
  });
  assert(makerBatches.status === 200, 'maker lists batches');
  const makerBatchNos = (
    makerBatches.json.data as { items: Array<{ batchNo: string }> }
  ).items.map((b) => b.batchNo);
  assert(makerBatchNos.includes('DEMO-BATCH-INV'), 'maker sees DEMO-BATCH-INV');
  assert(
    !makerBatchNos.includes('DEMO-BATCH-OTHER'),
    'maker does NOT see DEMO-BATCH-OTHER',
  );

  // Maker2 isolation
  const maker2Batches = await req('GET', '/api/org/batches?limit=50', {
    token: maker2Token,
    orgId: maker2!.id,
  });
  const maker2BatchNos = (
    maker2Batches.json.data as { items: Array<{ batchNo: string }> }
  ).items.map((b) => b.batchNo);
  assert(maker2BatchNos.includes('DEMO-BATCH-OTHER'), 'maker2 sees OTHER');
  assert(
    !maker2BatchNos.includes('DEMO-BATCH-INV'),
    'maker2 does NOT see maker INV',
  );

  // Cross-org header abuse
  const cross = await req('GET', '/api/org/batches', {
    token: maker2Token,
    orgId: maker!.id,
  });
  assert(cross.status === 403, 'maker2 cannot use maker x-org-id');

  // Drugs isolation
  const drugs = await req('GET', '/api/org/drugs?limit=50', {
    token: makerToken,
    orgId: maker!.id,
  });
  const skus = (
    drugs.json.data as { items: Array<{ skuCode: string }> }
  ).items.map((d) => d.skuCode);
  assert(skus.includes('DEMO-SKU-PARA'), 'maker sees own drug');
  assert(!skus.includes('DEMO-SKU-OTHER'), 'maker does NOT see other org drug');

  // IoT org isolation
  const makerIot = await req('GET', '/api/org/iot-readings?limit=50', {
    token: makerToken,
    orgId: maker!.id,
  });
  assert(makerIot.status === 200, 'maker lists iot readings');
  const makerIotNos = (
    makerIot.json.data as { items: Array<{ batchNo: string }> }
  ).items.map((r) => r.batchNo);
  assert(
    makerIotNos.every((n) => n !== 'DEMO-BATCH-OTHER'),
    'maker iot has no OTHER batch readings',
  );
  assert(
    makerIotNos.some(
      (n) => n === 'DEMO-BATCH-INV' || n === 'DEMO-BATCH-TRANSIT',
    ),
    'maker iot includes own batch readings',
  );

  const maker2Iot = await req('GET', '/api/org/iot-readings?limit=50', {
    token: maker2Token,
    orgId: maker2!.id,
  });
  const maker2IotNos = (
    maker2Iot.json.data as { items: Array<{ batchNo: string }> }
  ).items.map((r) => r.batchNo);
  assert(
    maker2IotNos.every((n) => n === 'DEMO-BATCH-OTHER'),
    'maker2 iot only OTHER batch',
  );

  // Distributor sees transit shipment batch via visibility
  const distIot = await req('GET', '/api/org/iot-readings?limit=50', {
    token: distToken,
    orgId: dist!.id,
  });
  const distIotNos = (
    distIot.json.data as { items: Array<{ batchNo: string }> }
  ).items.map((r) => r.batchNo);
  assert(
    distIotNos.includes('DEMO-BATCH-TRANSIT') ||
      distIotNos.includes('DEMO-BATCH-DIST'),
    'distributor sees shipment-related iot readings',
  );
  assert(
    !distIotNos.includes('DEMO-BATCH-OTHER'),
    'distributor does NOT see OTHER iot',
  );

  // Staff can read org data, cannot invite
  const staffBatches = await req('GET', '/api/org/batches', {
    token: staffToken,
    orgId: maker!.id,
  });
  assert(staffBatches.status === 200, 'staff can list batches');
  const staffInvite = await req('POST', '/api/org/invitations', {
    token: staffToken,
    orgId: maker!.id,
    body: { email: 'nobody@demo.local', role: 'org_staff' },
  });
  assert(staffInvite.status === 403, 'staff cannot create invitations');

  // Public IoT by batchNo works
  const publicIot = await req('GET', '/api/iot/readings/DEMO-BATCH-INV');
  assert(publicIot.status === 200, 'public get readings by batchNo');
  assert(
    ((publicIot.json.data as { items: unknown[] }).items?.length ?? 0) > 0,
    'public readings returned for DEMO-BATCH-INV',
  );

  // Public verify
  const verify = await req('GET', '/api/public/verify/DEMO-BATCH-INV');
  assert(verify.status === 200, 'public verify batch');

  // Admin sees all iot
  const adminIot = await req('GET', '/api/admin/iot-readings?limit=50', {
    token: adminToken,
  });
  assert(adminIot.status === 200, 'admin lists all iot readings');
  const adminNos = (
    adminIot.json.data as { items: Array<{ batchNo: string }> }
  ).items.map((r) => r.batchNo);
  assert(
    adminNos.includes('DEMO-BATCH-OTHER') &&
      adminNos.includes('DEMO-BATCH-INV'),
    'admin sees readings across orgs',
  );

  // No token on protected route
  const noAuth = await req('GET', '/api/org/batches');
  assert(noAuth.status === 401, 'missing token rejected');

  console.log('\nAll smoke / isolation checks passed.');
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
