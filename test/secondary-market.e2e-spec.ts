import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { bearer, createTestApp, invoiceBody } from './helpers';

const BASE = '/api/v1/secondary-market/listings';

describe('Secondary market (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const post = (path: string, wallet: string, body: object = {}) =>
    request(app.getHttpServer()).post(path).set('authorization', bearer(app, wallet)).send(body);

  it('sells a position from one investor to another', async () => {
    const { body: invoice } = await post('/api/v1/invoices', 'GSME', invoiceBody).expect(201);
    await post('/api/v1/invoices/mint', 'GSME', {
      invoiceId: invoice.id, pdfCid: 'p', metadataCid: 'm', tokenId: 't',
    }).expect(201);
    await post('/api/v1/marketplace/fund', 'GSELLER', { invoiceId: invoice.id, amount: 1000 }).expect(201);

    const { body: listing } = await post(BASE, 'GSELLER', {
      invoiceId: invoice.id, principal: 1000, askPrice: 950,
    }).expect(201);

    const browse = await request(app.getHttpServer())
      .get(BASE).query({ maxPrice: 960, minYield: 5, page: 1, limit: 5 }).expect(200);
    expect(browse.body.data.map((l: { id: string }) => l.id)).toEqual([listing.id]);

    await post(`${BASE}/${listing.id}/buy`, 'GBUYER', { settlementTxHash: 'nope' }).expect(400);
    await post(`${BASE}/${listing.id}/buy`, 'GBUYER', { settlementTxHash: 'b'.repeat(64) }).expect(200);
    await post(`${BASE}/${listing.id}/confirm`, 'GBUYER').expect(403);
    await post(`${BASE}/${listing.id}/confirm`, 'GSELLER').expect(200);

    const positions = await request(app.getHttpServer())
      .get('/api/v1/marketplace/positions').set('authorization', bearer(app, 'GBUYER')).expect(200);
    expect(positions.body).toMatchObject([{ invoiceId: invoice.id, invested: 1000 }]);

    const mine = await request(app.getHttpServer())
      .get(`${BASE}/my`).set('authorization', bearer(app, 'GSELLER')).expect(200);
    expect(mine.body.selling[0].status).toBe('sold');
  });

  it('requires a JWT to trade and validates query params', async () => {
    await request(app.getHttpServer()).post(BASE).send({}).expect(401);
    await request(app.getHttpServer()).get(`${BASE}/my`).expect(401);
    await request(app.getHttpServer()).get(BASE).query({ limit: 1000 }).expect(400);
  });
});
