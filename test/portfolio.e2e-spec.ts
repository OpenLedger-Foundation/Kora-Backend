import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { bearer, createTestApp, invoiceBody } from './helpers';

describe('Portfolio (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const call = (method: 'get' | 'post', path: string, wallet = 'GINVESTOR') =>
    request(app.getHttpServer())[method](`/api/v1${path}`).set('authorization', bearer(app, wallet));

  it('reports on an investment', async () => {
    const { body: invoice } = await call('post', '/invoices', 'GSME').send(invoiceBody).expect(201);
    await call('post', '/marketplace/fund').send({ invoiceId: invoice.id, amount: 1000 }).expect(201);

    const summary = await call('get', '/portfolio').expect(200);
    expect(summary.body).toMatchObject({ holdings: 1, activePrincipal: 1000, expectedYield: 100 });
    expect((await call('get', '/portfolio/holdings').expect(200)).body[0].invoiceId).toBe(invoice.id);
    expect((await call('get', '/portfolio/allocation').expect(200)).body.warnings).toHaveLength(2);
    expect((await call('get', '/portfolio/maturities').expect(200)).body).toEqual([
      { month: '2099-01', holdings: 1, principal: 1000, expectedPayout: 1100 },
    ]);

    const csv = await call('get', '/portfolio/holdings/export').expect(200).expect('content-type', /text\/csv/);
    expect(csv.headers['content-disposition']).toContain('kora-holdings.csv');
    expect(csv.text).toContain(invoice.id);
    expect((await call('get', '/portfolio', 'GOTHER').expect(200)).body.holdings).toBe(0);
  });

  it('requires a JWT', async () => {
    await request(app.getHttpServer()).get('/api/v1/portfolio').expect(401);
    await request(app.getHttpServer()).get('/api/v1/portfolio/holdings/export').expect(401);
  });
});
