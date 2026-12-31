import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { bearer, createTestApp, invoiceBody } from './helpers';

describe('Invoice history (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (path: string) => request(app.getHttpServer()).get(`/api/v1/invoices/${path}`);

  it('returns history and milestones publicly', async () => {
    const auth = bearer(app, 'GSME');
    const { body: invoice } = await request(app.getHttpServer())
      .post('/api/v1/invoices').set('authorization', auth).send(invoiceBody).expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/marketplace/fund').set('authorization', bearer(app, 'GINVESTOR'))
      .send({ invoiceId: invoice.id, amount: 250 }).expect(201);

    const history = await get(`${invoice.id}/history?type=funded&page=1`).expect(200);
    expect(history.body).toMatchObject({ total: 1, data: [{ amount: 250 }] });
    expect(history.text).not.toContain('GINVESTOR');

    const milestones = await get(`${invoice.id}/history/milestones`).expect(200);
    expect(milestones.body.fundingCount).toBe(1);
  });

  it('rejects unknown invoices and invalid filters', async () => {
    await get('nope/history').expect(404);
    await get('nope/history?type=stolen').expect(400);
  });
});
