import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { signKycPayload } from '../src/kyc/guards/kyc-webhook.guard';
import { bearer, createTestApp, invoiceBody } from './helpers';

const SECRET = 'e2e-secret';

describe('KYC (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.KYC_WEBHOOK_SECRET = SECRET;
    process.env.KYC_REQUIRED = 'true';
    app = await createTestApp();
  });

  afterAll(async () => {
    delete process.env.KYC_WEBHOOK_SECRET;
    delete process.env.KYC_REQUIRED;
    await app.close();
  });

  const send = (body: object, { secret = SECRET, at = Date.now() } = {}) => {
    const raw = JSON.stringify(body);
    const timestamp = String(Math.floor(at / 1000));
    return request(app.getHttpServer())
      .post('/api/v1/kyc/webhook')
      .set('content-type', 'application/json')
      .set('x-kyc-timestamp', timestamp)
      .set('x-kyc-signature', signKycPayload(secret, timestamp, raw))
      .send(raw);
  };

  const createInvoice = (auth: string) =>
    request(app.getHttpServer()).post('/api/v1/invoices').set('authorization', auth).send(invoiceBody);

  it('requires a JWT to start or read status', async () => {
    await request(app.getHttpServer()).post('/api/v1/kyc/start').send({ subjectType: 'business' }).expect(401);
    await request(app.getHttpServer()).get('/api/v1/kyc/status').expect(401);
  });

  it('unlocks invoice creation once the provider approves the wallet', async () => {
    const auth = bearer(app, 'GSME');
    await createInvoice(auth).expect(403);

    const { body } = await request(app.getHttpServer())
      .post('/api/v1/kyc/start').set('authorization', auth).send({ subjectType: 'business' }).expect(201);
    await send({
      eventId: 'evt-1', referenceId: body.referenceId, status: 'approved', occurredAt: new Date().toISOString(),
    }).expect(200);

    const status = await request(app.getHttpServer())
      .get('/api/v1/kyc/status').set('authorization', auth).expect(200);
    expect(status.body.status).toBe('approved');
    await createInvoice(auth).expect(201);
  });

  it('rejects webhooks that are unsigned, wrongly signed or too old', async () => {
    const body = { eventId: 'e', referenceId: 'r', status: 'approved', occurredAt: '2026-01-01T00:00:00Z' };
    await request(app.getHttpServer()).post('/api/v1/kyc/webhook').send(body).expect(401);
    await send(body, { secret: 'wrong' }).expect(401);
    await send(body, { at: Date.now() - 10 * 60 * 1000 }).expect(401);
  });

  it('refuses webhooks when no secret is configured', async () => {
    delete process.env.KYC_WEBHOOK_SECRET;
    const unconfigured = await createTestApp();
    await request(unconfigured.getHttpServer()).post('/api/v1/kyc/webhook').send({}).expect(503);
    await unconfigured.close();
    process.env.KYC_WEBHOOK_SECRET = SECRET;
  });
});
