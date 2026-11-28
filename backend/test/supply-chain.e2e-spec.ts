import { execSync } from 'node:child_process';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';

function dockerIsAvailable() {
  try {
    // Prefer a fast check; Docker Desktop on Windows can hang on `docker info`.
    execSync('docker version --format "{{.Server.Version}}"', {
      stdio: 'ignore',
      timeout: 15_000,
    });
    return true;
  } catch {
    try {
      execSync('docker info', { stdio: 'ignore', timeout: 20_000 });
      return true;
    } catch {
      return false;
    }
  }
}

describe.skipIf(!dockerIsAvailable())('pharma supply chain api', () => {
  let container: StartedPostgreSqlContainer;
  let app: INestApplication;

  const password = 'Password@123';

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:16-alpine').start();
    process.env.NODE_ENV = 'test';
    process.env.PORT = '5001';
    process.env.POSTGRESQL_URI = container.getConnectionUri();
    process.env.REDIS_URI = 'redis://127.0.0.1:6379';
    process.env.API_URL = 'http://localhost:5001';
    process.env.CLIENT_WEB_URL = 'http://localhost:3000';
    process.env.CLIENT_ADMIN_URL = 'http://localhost:3000';
    process.env.CORS_ALLOWED_ORIGINS = 'http://localhost:3000';
    process.env.SUPER_SECRET_KEY = 'b'.repeat(64);
    process.env.SESSION_TOKEN_EXPIRATION = '1';
    process.env.DATA_SEED = 'false';

    execSync('npx prisma migrate deploy', {
      cwd: path.resolve(__dirname, '..'),
      env: process.env,
      stdio: 'pipe',
    });

    const { Test } = await import('@nestjs/testing');
    const { FastifyAdapter } = await import('@nestjs/platform-fastify');
    const { AppModule } = await import('../src/app.module.js');
    const { ResponseInterceptor } = await import(
      '../src/common/interceptors/response.interceptor.js'
    );
    const { ExceptionFilter } = await import(
      '../src/common/filters/exception.filter.js'
    );
    const { EncryptionUtil } = await import('../src/utils/encryption.util.js');
    const { PrismaService } = await import('../src/db/prisma.service.js');

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const nestApp = moduleRef.createNestApplication(new FastifyAdapter());
    nestApp.useGlobalInterceptors(new ResponseInterceptor());
    nestApp.useGlobalFilters(new ExceptionFilter());
    await nestApp.init();
    await nestApp.getHttpAdapter().getInstance().ready();
    app = nestApp;

    const prisma = nestApp.get(PrismaService);
    const encryption = nestApp.get(EncryptionUtil);
    await prisma.user.create({
      data: {
        email: 'admin@pharma.test',
        name: 'Platform Admin',
        password: await encryption.hashPassword(password),
        role: 'super_admin',
        isActive: true,
      },
    });
  });

  afterAll(async () => {
    await app?.close();
    await container?.stop();
  });

  it('runs the manufacturer to retailer custody flow', async () => {
    const server = app.getHttpServer();
    const health = await request(server).get('/');
    expect(health.status).toBe(200);
    expect(health.body.data.healthy).toBe(true);

    const adminLogin = await request(server)
      .post('/api/auth/login')
      .send({ email: 'admin@pharma.test', password });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.data.accessToken as string;
    expect(adminLogin.body.data).not.toHaveProperty('refreshToken');

    const manufacturer = await request(server)
      .post('/api/admin/organizations')
      .set('authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Maker Labs',
        type: 'manufacturer',
        licenseNo: 'MFG-001',
      });
    expect(manufacturer.status).toBe(201);
    const manufacturerId = manufacturer.body.data.organization.id as string;

    const distributor = await request(server)
      .post('/api/admin/organizations')
      .set('authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Distribution Co',
        type: 'distributor',
        licenseNo: 'DST-001',
      });
    const distributorId = distributor.body.data.organization.id as string;

    await request(server)
      .patch(`/api/admin/organizations/${manufacturerId}/status`)
      .set('authorization', `Bearer ${adminToken}`)
      .send({ status: 'approved' })
      .expect(200);
    await request(server)
      .patch(`/api/admin/organizations/${distributorId}/status`)
      .set('authorization', `Bearer ${adminToken}`)
      .send({ status: 'approved' })
      .expect(200);

    const invited = await request(server)
      .post(`/api/admin/organizations/${manufacturerId}/admins`)
      .set('authorization', `Bearer ${adminToken}`)
      .send({ email: 'maker@pharma.test' });
    expect(invited.status).toBe(201);

    await request(server)
      .post('/api/auth/invitations/accept')
      .send({
        token: invited.body.data.invitation.token,
        name: 'Maker Admin',
        password,
      })
      .expect(200);

    const makerLogin = await request(server)
      .post('/api/auth/login')
      .send({ email: 'maker@pharma.test', password });
    const makerToken = makerLogin.body.data.accessToken as string;

    const drug = await request(server)
      .post('/api/org/drugs')
      .set('authorization', `Bearer ${makerToken}`)
      .set('x-org-id', manufacturerId)
      .send({
        skuCode: 'SKU-001',
        name: 'Sample Tablet',
        tempMin: 2,
        tempMax: 8,
        humidityMin: 30,
        humidityMax: 60,
      });
    expect(drug.status).toBe(201);

    const batch = await request(server)
      .post('/api/org/batches')
      .set('authorization', `Bearer ${makerToken}`)
      .set('x-org-id', manufacturerId)
      .send({
        batchNo: 'BATCH-001',
        skuId: drug.body.data.drug.id,
        manufactureDate: '2026-01-01',
        expiryDate: '2027-01-01',
        quantity: 25,
      });
    expect(batch.status).toBe(201);

    const dispatched = await request(server)
      .post(`/api/org/batches/${batch.body.data.batch.id}/dispatch`)
      .set('authorization', `Bearer ${makerToken}`)
      .set('x-org-id', manufacturerId)
      .send({
        toOrgId: distributorId,
        vehicleDetails: 'Van 12',
        driverDetails: 'A. Driver',
        temperature: 4,
        humidity: 40,
      });
    expect(dispatched.status).toBe(201);

    const verification = await request(server).get(
      '/api/public/verify/BATCH-001',
    );
    expect(verification.status).toBe(200);
    expect(verification.body.data.verification.productName).toBe('Sample Tablet');
    expect(verification.body.data.verification.conditionStatus).toBe('safe');

    const blocked = await request(server)
      .post('/api/admin/organizations')
      .set('authorization', `Bearer ${makerToken}`)
      .send({ name: 'Nope', type: 'retailer', licenseNo: 'NO-1' });
    expect(blocked.status).toBe(403);
  });

  async function adminToken() {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@pharma.test', password });
    expect(login.status).toBe(200);
    return login.body.data.accessToken as string;
  }

  async function approvedOrg(
    token: string,
    input: {
      name: string;
      type: 'manufacturer' | 'distributor' | 'retailer';
      licenseNo: string;
    },
  ) {
    const created = await request(app.getHttpServer())
      .post('/api/admin/organizations')
      .set('authorization', `Bearer ${token}`)
      .send(input);
    expect(created.status).toBe(201);
    const id = created.body.data.organization.id as string;
    await request(app.getHttpServer())
      .patch(`/api/admin/organizations/${id}/status`)
      .set('authorization', `Bearer ${token}`)
      .send({ status: 'approved' })
      .expect(200);
    return id;
  }

  async function orgAdminToken(token: string, orgId: string, email: string, name: string) {
    const invited = await request(app.getHttpServer())
      .post(`/api/admin/organizations/${orgId}/admins`)
      .set('authorization', `Bearer ${token}`)
      .send({ email });
    expect(invited.status).toBe(201);
    await request(app.getHttpServer())
      .post('/api/auth/invitations/accept')
      .send({
        token: invited.body.data.invitation.token,
        name,
        password,
      })
      .expect(200);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password });
    expect(login.status).toBe(200);
    return login.body.data.accessToken as string;
  }

  it('rejects a missing or invalid access token', async () => {
    const server = app.getHttpServer();
    const missing = await request(server).get('/api/auth/me');
    expect(missing.status).toBe(401);
    expect(missing.body.success).toBe(false);

    const invalid = await request(server)
      .get('/api/auth/me')
      .set('authorization', 'Bearer not-a-jwt');
    expect(invalid.status).toBe(401);
    expect(invalid.body).toEqual(
      expect.objectContaining({
        success: false,
        statusCode: 401,
      }),
    );
  });

  it('blocks a member of one organization from another organization product', async () => {
    const token = await adminToken();
    const makerA = await approvedOrg(token, {
      name: 'Maker A',
      type: 'manufacturer',
      licenseNo: 'MFG-A',
    });
    const makerB = await approvedOrg(token, {
      name: 'Maker B',
      type: 'manufacturer',
      licenseNo: 'MFG-B',
    });
    const makerAToken = await orgAdminToken(
      token,
      makerA,
      'maker-a@pharma.test',
      'Maker A Admin',
    );
    const makerBToken = await orgAdminToken(
      token,
      makerB,
      'maker-b@pharma.test',
      'Maker B Admin',
    );

    const drug = await request(app.getHttpServer())
      .post('/api/org/drugs')
      .set('authorization', `Bearer ${makerAToken}`)
      .set('x-org-id', makerA)
      .send({
        skuCode: 'SKU-A',
        name: 'Maker A Tablet',
        tempMin: 2,
        tempMax: 8,
        humidityMin: 30,
        humidityMax: 60,
      });
    expect(drug.status).toBe(201);
    const drugId = drug.body.data.drug.id as string;

    const foreignHeader = await request(app.getHttpServer())
      .get(`/api/org/drugs/${drugId}`)
      .set('authorization', `Bearer ${makerBToken}`)
      .set('x-org-id', makerA);
    expect(foreignHeader.status).toBe(403);

    const ownHeader = await request(app.getHttpServer())
      .get(`/api/org/drugs/${drugId}`)
      .set('authorization', `Bearer ${makerBToken}`)
      .set('x-org-id', makerB);
    expect(ownHeader.status).toBe(404);
  });

  it('lets the intended receiver complete a shipment', async () => {
    const token = await adminToken();
    const makerId = await approvedOrg(token, {
      name: 'Receive Maker',
      type: 'manufacturer',
      licenseNo: 'MFG-RCV',
    });
    const distributorId = await approvedOrg(token, {
      name: 'Receive Distributor',
      type: 'distributor',
      licenseNo: 'DST-RCV',
    });
    const makerToken = await orgAdminToken(
      token,
      makerId,
      'receive-maker@pharma.test',
      'Receive Maker',
    );
    const distributorToken = await orgAdminToken(
      token,
      distributorId,
      'receive-distributor@pharma.test',
      'Receive Distributor',
    );

    const drug = await request(app.getHttpServer())
      .post('/api/org/drugs')
      .set('authorization', `Bearer ${makerToken}`)
      .set('x-org-id', makerId)
      .send({
        skuCode: 'SKU-RCV',
        name: 'Receive Tablet',
        tempMin: 2,
        tempMax: 8,
        humidityMin: 30,
        humidityMax: 60,
      });
    expect(drug.status).toBe(201);

    const batch = await request(app.getHttpServer())
      .post('/api/org/batches')
      .set('authorization', `Bearer ${makerToken}`)
      .set('x-org-id', makerId)
      .send({
        batchNo: 'BATCH-RCV',
        skuId: drug.body.data.drug.id,
        manufactureDate: '2026-01-01',
        expiryDate: '2027-01-01',
        quantity: 25,
      });
    expect(batch.status).toBe(201);

    const dispatched = await request(app.getHttpServer())
      .post(`/api/org/batches/${batch.body.data.batch.id}/dispatch`)
      .set('authorization', `Bearer ${makerToken}`)
      .set('x-org-id', makerId)
      .send({
        toOrgId: distributorId,
        vehicleDetails: 'Van 12',
        driverDetails: 'A. Driver',
      });
    expect(dispatched.status).toBe(201);
    const shipmentId = dispatched.body.data.shipment.id as string;

    const wrongReceiver = await request(app.getHttpServer())
      .post(`/api/org/shipments/${shipmentId}/receive`)
      .set('authorization', `Bearer ${makerToken}`)
      .set('x-org-id', makerId)
      .send({ receivedQuantity: 25 });
    expect(wrongReceiver.status).toBe(403);

    const received = await request(app.getHttpServer())
      .post(`/api/org/shipments/${shipmentId}/receive`)
      .set('authorization', `Bearer ${distributorToken}`)
      .set('x-org-id', distributorId)
      .send({ receivedQuantity: 25, temperature: 4, humidity: 40 });
    expect(received.status).toBe(200);
    expect(received.body.data.shipment.status).toBe('delivered');
  });

  describe('IoT readings', () => {
    it('records a public IoT reading and retrieves it by batch number', async () => {
      const server = app.getHttpServer();
      const token = await adminToken();

      // Create manufacturer and batch
      const makerId = await approvedOrg(token, {
        name: 'IoT Maker',
        type: 'manufacturer',
        licenseNo: 'MFG-IOT',
      });
      const makerToken = await orgAdminToken(
        token,
        makerId,
        'iot-maker@pharma.test',
        'IoT Maker Admin',
      );

      const drug = await request(server)
        .post('/api/org/drugs')
        .set('authorization', `Bearer ${makerToken}`)
        .set('x-org-id', makerId)
        .send({
          skuCode: 'SKU-IOT',
          name: 'IoT Tablet',
          tempMin: 2,
          tempMax: 8,
          humidityMin: 30,
          humidityMax: 60,
        });
      expect(drug.status).toBe(201);

      const batch = await request(server)
        .post('/api/org/batches')
        .set('authorization', `Bearer ${makerToken}`)
        .set('x-org-id', makerId)
        .send({
          batchNo: 'BATCH-IOT-001',
          skuId: drug.body.data.drug.id,
          manufactureDate: '2026-01-01',
          expiryDate: '2027-01-01',
          quantity: 100,
        });
      expect(batch.status).toBe(201);

      // Record IoT reading (public, no auth)
      const reading = await request(server)
        .post('/api/iot/readings')
        .send({
          sensor_id: 'DHT22_TEST',
          batchNo: 'BATCH-IOT-001',
          temperature: '25.5°C',
          humidity: '60.2%',
          location: {
            latitude: 28.6139,
            longitude: 77.209,
          },
        });
      expect(reading.status).toBe(200);
      expect(reading.body.data.reading).toMatchObject({
        sensorId: 'DHT22_TEST',
        batchNo: 'BATCH-IOT-001',
        temperature: 25.5,
        humidity: 60.2,
        latitude: 28.6139,
        longitude: 77.209,
      });

      // Retrieve readings by batch number (public)
      const readings = await request(server)
        .get('/api/iot/readings/BATCH-IOT-001');
      expect(readings.status).toBe(200);
      expect(readings.body.data.items).toHaveLength(1);
      expect(readings.body.data.items[0].sensorId).toBe('DHT22_TEST');
      expect(readings.body.data.dateRange).toHaveProperty('from');
      expect(readings.body.data.dateRange).toHaveProperty('to');
    });

    it('returns 404 for readings of non-existent batch', async () => {
      const server = app.getHttpServer();

      const reading = await request(server)
        .post('/api/iot/readings')
        .send({
          sensor_id: 'DHT22_TEST',
          batchNo: 'NONEXISTENT-BATCH',
          temperature: 25.5,
          humidity: 60.2,
        });
      expect(reading.status).toBe(404);

      const readings = await request(server)
        .get('/api/iot/readings/NONEXISTENT-BATCH');
      expect(readings.status).toBe(404);
    });

    it('admin can list all IoT readings', async () => {
      const server = app.getHttpServer();
      const token = await adminToken();

      const readings = await request(server)
        .get('/api/admin/iot-readings')
        .set('authorization', `Bearer ${token}`);
      expect(readings.status).toBe(200);
      expect(readings.body.data).toHaveProperty('items');
      expect(readings.body.data).toHaveProperty('pagination');
      expect(readings.body.data).toHaveProperty('dateRange');
    });

    it('org user can list IoT readings for their batches', async () => {
      const server = app.getHttpServer();
      const token = await adminToken();

      // Create manufacturer
      const makerId = await approvedOrg(token, {
        name: 'IoT Org Maker',
        type: 'manufacturer',
        licenseNo: 'MFG-IOT-ORG',
      });
      const makerToken = await orgAdminToken(
        token,
        makerId,
        'iot-org-maker@pharma.test',
        'IoT Org Maker Admin',
      );

      // Create drug and batch
      const drug = await request(server)
        .post('/api/org/drugs')
        .set('authorization', `Bearer ${makerToken}`)
        .set('x-org-id', makerId)
        .send({
          skuCode: 'SKU-IOT-ORG',
          name: 'IoT Org Tablet',
          tempMin: 2,
          tempMax: 8,
          humidityMin: 30,
          humidityMax: 60,
        });
      expect(drug.status).toBe(201);

      const batch = await request(server)
        .post('/api/org/batches')
        .set('authorization', `Bearer ${makerToken}`)
        .set('x-org-id', makerId)
        .send({
          batchNo: 'BATCH-IOT-ORG-001',
          skuId: drug.body.data.drug.id,
          manufactureDate: '2026-01-01',
          expiryDate: '2027-01-01',
          quantity: 50,
        });
      expect(batch.status).toBe(201);

      // Record IoT reading
      await request(server)
        .post('/api/iot/readings')
        .send({
          sensor_id: 'DHT22_ORG',
          batchNo: 'BATCH-IOT-ORG-001',
          temperature: 22,
          humidity: 55,
        });

      // Org user retrieves their readings
      const orgReadings = await request(server)
        .get('/api/org/iot-readings')
        .set('authorization', `Bearer ${makerToken}`)
        .set('x-org-id', makerId);
      expect(orgReadings.status).toBe(200);
      expect(orgReadings.body.data.items.length).toBeGreaterThanOrEqual(1);
      expect(orgReadings.body.data.items.some((r: { batchNo: string }) => r.batchNo === 'BATCH-IOT-ORG-001')).toBe(true);
    });

    it('org user cannot see readings for batches of other organizations', async () => {
      const server = app.getHttpServer();
      const token = await adminToken();

      // Create two manufacturers
      const makerAId = await approvedOrg(token, {
        name: 'IoT Maker A',
        type: 'manufacturer',
        licenseNo: 'MFG-IOT-A',
      });
      const makerBId = await approvedOrg(token, {
        name: 'IoT Maker B',
        type: 'manufacturer',
        licenseNo: 'MFG-IOT-B',
      });

      const makerAToken = await orgAdminToken(
        token,
        makerAId,
        'iot-maker-a@pharma.test',
        'IoT Maker A Admin',
      );
      const makerBToken = await orgAdminToken(
        token,
        makerBId,
        'iot-maker-b@pharma.test',
        'IoT Maker B Admin',
      );

      // Maker A creates batch
      const drugA = await request(server)
        .post('/api/org/drugs')
        .set('authorization', `Bearer ${makerAToken}`)
        .set('x-org-id', makerAId)
        .send({
          skuCode: 'SKU-IOT-A',
          name: 'IoT A Tablet',
          tempMin: 2,
          tempMax: 8,
          humidityMin: 30,
          humidityMax: 60,
        });
      expect(drugA.status).toBe(201);

      const batchA = await request(server)
        .post('/api/org/batches')
        .set('authorization', `Bearer ${makerAToken}`)
        .set('x-org-id', makerAId)
        .send({
          batchNo: 'BATCH-IOT-A-001',
          skuId: drugA.body.data.drug.id,
          manufactureDate: '2026-01-01',
          expiryDate: '2027-01-01',
          quantity: 50,
        });
      expect(batchA.status).toBe(201);

      // Record IoT reading for Maker A's batch
      await request(server)
        .post('/api/iot/readings')
        .send({
          sensor_id: 'DHT22_A',
          batchNo: 'BATCH-IOT-A-001',
          temperature: 20,
          humidity: 50,
        });

      // Maker B should NOT see Maker A's readings
      const makerBReadings = await request(server)
        .get('/api/org/iot-readings')
        .set('authorization', `Bearer ${makerBToken}`)
        .set('x-org-id', makerBId);
      expect(makerBReadings.status).toBe(200);
      expect(
        makerBReadings.body.data.items.some((r: { batchNo: string }) => r.batchNo === 'BATCH-IOT-A-001'),
      ).toBe(false);
    });
  });
});
