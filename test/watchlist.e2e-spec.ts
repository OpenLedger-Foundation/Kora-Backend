import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { bearer, createTestApp, invoiceBody } from './helpers';

describe('Watchlist (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const call = (method: 'get' | 'post' | 'patch' | 'delete', path: string, wallet = 'GINVESTOR') =>
    request(app.getHttpServer())[method](`/api/v1${path}`).set('authorization', bearer(app, wallet));

  it('follows an invoice from adding to removal', async () => {
    const { body: invoice } = await call('post', '/invoices', 'GSME').send(invoiceBody).expect(201);
    await call('post', '/watchlist').send({ invoiceId: invoice.id }).expect(201);
    await call('post', '/watchlist').send({ invoiceId: invoice.id }).expect(409);
    await call('patch', `/watchlist/${invoice.id}`).send({ note: 'Watch closely' }).expect(200);

    const list = await call('get', '/watchlist?status=pending&limit=5').expect(200);
    expect(list.body).toMatchObject({ total: 1, data: [{ invoiceId: invoice.id, note: 'Watch closely' }] });
    const summary = await call('get', '/watchlist/summary').expect(200);
    expect(summary.body.total).toBe(1);

    await call('delete', `/watchlist/${invoice.id}`).expect(204);
    await call('delete', `/watchlist/${invoice.id}`).expect(404);
  });

  it('requires a JWT and valid filters', async () => {
    await request(app.getHttpServer()).get('/api/v1/watchlist').expect(401);
    await call('get', '/watchlist?sortBy=password').expect(400);
  });
});
