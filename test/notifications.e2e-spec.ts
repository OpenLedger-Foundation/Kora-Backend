import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { bearer, createTestApp, invoiceBody } from './helpers';

describe('Notifications (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const call = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, wallet = 'GSME') =>
    request(app.getHttpServer())[method](`/api/v1${path}`).set('authorization', bearer(app, wallet));

  it('notifies the issuer when an invoice is funded', async () => {
    const { body: invoice } = await call('post', '/invoices').send(invoiceBody).expect(201);
    const fund = () =>
      call('post', '/marketplace/fund', 'GINVESTOR').send({ invoiceId: invoice.id, amount: 100 }).expect(201);
    await fund();

    const { body } = await call('get', '/notifications?unread=true&limit=5').expect(200);
    expect(body).toMatchObject({ total: 1, data: [{ type: 'invoice_funded', invoiceId: invoice.id }] });
    const { id } = body.data[0];

    await call('patch', `/notifications/${id}/read`, 'GINVESTOR').expect(404);
    await call('patch', `/notifications/${id}/read`).expect(200);
    expect((await call('get', '/notifications/unread-count').expect(200)).body).toEqual({ unread: 0 });
    await call('delete', `/notifications/${id}`).expect(204);

    await call('put', '/notifications/preferences').send({ mutedTypes: ['invoice_funded'] }).expect(200);
    await fund();
    expect((await call('get', '/notifications').expect(200)).body.total).toBe(0);
    expect((await call('post', '/notifications/read-all').expect(200)).body).toEqual({ updated: 0 });
  });

  it('requires a JWT and valid input', async () => {
    await request(app.getHttpServer()).get('/api/v1/notifications').expect(401);
    await call('put', '/notifications/preferences').send({ mutedTypes: ['everything'] }).expect(400);
  });
});
