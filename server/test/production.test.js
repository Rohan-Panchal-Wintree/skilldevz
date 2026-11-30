import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import Stripe from 'stripe';
import supertest from 'supertest';
import { createApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { execution } from '../services/execution.js';
import * as models from '../models/index.js';
import { seed } from '../seeders/index.js';

const config = {
  NODE_ENV: 'production', JWT_SECRET: 'practice-secret-for-local-production-tests-only',
  CLIENT_ORIGIN: 'https://learn.example.test', PUBLIC_URL: 'https://learn.example.test',
  PAYMENT_MODE: 'stripe', STRIPE_SECRET_KEY: 'sk_test_local_fixture', STRIPE_WEBHOOK_SECRET: 'whsec_local_fixture',
};
const stripe = new Stripe(config.STRIPE_SECRET_KEY);
const sessions = new Map();
const idempotency = new Map();
const delivered = [];
const data = response => response.body.data;
const password = 'StarterPassword!2026';
let db, server, url;
const reportSlug = 'retail-performance-benchmark';
const courseSlug = 'project-management-fundamentals';
const fakeStripe = {
  webhooks: stripe.webhooks,
  checkout: { sessions: {
    async create(fields, { idempotencyKey }) {
      if (idempotency.has(idempotencyKey)) return idempotency.get(idempotencyKey);
      const id = 'cs_test_' + (1 + sessions.size);
      const line = fields.line_items[0];
      const session = { id, livemode: false, status: 'open', mode: fields.mode, metadata: fields.metadata,
        url: 'https://checkout.stripe.com/c/pay/' + id, currency: line.price_data.currency,
        amount_total: line.price_data.unit_amount, payment_status: 'unpaid', success_url: fields.success_url,
        payment_intent: 'pi_' + id, cancel_url: fields.cancel_url };
      sessions.set(id, session);
      idempotency.set(idempotencyKey, session);
      return session;
    },
    async retrieve(id) { return sessions.get(id); },
    async expire(id) {
      const session = sessions.get(id);
      session.status = 'expired';
      return session;
    },
    async list({ payment_intent }) { return { data: [...sessions.values()].filter(item => item.payment_intent === payment_intent) }; },
  } },
};
before(async () => {
  db = await MongoMemoryServer.create();
  await mongoose.connect(db.getUri());
  await Promise.all(Object.values(models).map(Model => Model.init()));
  await seed();
  ({ server } = createApp(config, { stripe: fakeStripe, sendMail: async mail => delivered.push(mail) }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
  await db?.stop();
});

async function register(email) {
  const response = await supertest(url).post('/api/auth/register').set('Origin', config.PUBLIC_URL)
    .send({ email, name: 'Production Learner', password, confirmPassword: password }).expect(201);
  assert.match(response.headers['set-cookie'][0], /^__Host-skillpath=.*Secure/);
  return response.headers['set-cookie'][0].split(';')[0];
}
const userGet = (path, cookie) => supertest(url).get(path).set('Cookie', cookie);
const userPost = (path, cookie) => supertest(url).post(path).set('Cookie', cookie).set('Origin', config.PUBLIC_URL);
function webhook(type, object, live = false) {
  const payload = JSON.stringify({ type, livemode: live, data: { object } });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: config.STRIPE_WEBHOOK_SECRET });
  return supertest(url).post('/api/payments/webhook').set('Stripe-Signature', signature)
    .set('Content-Type', 'application/json').send(payload);
}

test('production settings enforce HTTPS, disable demo checkout and probe MongoDB', async () => {
  const values = { ...config, MONGODB_URI: db.getUri() };
  assert.equal(loadConfig(values).PAYMENT_MODE, 'stripe');
  assert.throws(() => loadConfig({ ...values, PUBLIC_URL: 'http://learn.example.test', CLIENT_ORIGIN: 'http://learn.example.test' }), /HTTPS/);
  assert.throws(() => loadConfig({ ...values, PAYMENT_MODE: 'demo' }), /stripe or disabled/);
  await supertest(url).get('/health/live').expect(200);
  await supertest(url).get('/health/ready').expect(200);
  assert.equal(data(await supertest(url).get('/api/settings').expect(200)).payment, 'stripe');
  assert.equal(execution(config).mode, 'unavailable');
  const cookie = await register('no-demo@example.test');
  await userPost('/api/checkout/' + courseSlug, cookie).expect(404);
});

test('Render sets the public origin with an optional custom domain override', () => {
  const values = {
    NODE_ENV: 'production', MONGODB_URI: db.getUri(), JWT_SECRET: config.JWT_SECRET,
    RENDER_EXTERNAL_HOSTNAME: 'skilldevz.onrender.com', PORT: '10000',
  };
  const hosted = loadConfig(values);
  assert.equal(hosted.CLIENT_ORIGIN, 'https://skilldevz.onrender.com');
  assert.equal(hosted.PUBLIC_URL, hosted.CLIENT_ORIGIN);
  assert.equal(hosted.PORT, 10000);
  assert.equal(hosted.PAYMENT_MODE, 'disabled');
  assert.equal(loadConfig({ ...values, SKILLPATH_DOMAIN: 'learn.example.test' }).PUBLIC_URL, config.PUBLIC_URL);
});

test('only a signed, matching payment unlocks the correct account and full refunds revoke access', async () => {
  const buyer = await register('stripe-buyer@example.test');
  const other = await register('stripe-other@example.test');
  const product = '/api/payments/report/' + reportSlug;
  const pdf = '/api/reports/' + reportSlug + '/pdf';
  // Checkout must use the catalogue price even if a client supplies a different amount.
  const link = data(await userPost(product, buyer).send({ amount: 1 }).expect(201));
  const id = link.url.split('/').at(-1);
  const checkout = sessions.get(id);
  assert.equal(checkout.amount_total, 1900);
  assert.equal(checkout.cancel_url, config.PUBLIC_URL + '/business-reports/' + reportSlug);
  assert.equal(data(await userPost(product, buyer).expect(200)).url, link.url);
  const orderPath = '/api/payments/orders/' + checkout.metadata.skillpathOrder;
  assert.equal(data(await userGet(orderPath, buyer).expect(200)).state, 'pending');
  await userGet(orderPath, other).expect(404);
  await userGet(pdf, buyer).expect(403);
  await supertest(url).post('/api/payments/webhook').set('Content-Type', 'application/json').send('{}').expect(400);
  await webhook('checkout.session.completed', { ...checkout, payment_status: 'paid', amount_total: 1 }).expect(409);
  await webhook('checkout.session.completed', { ...checkout, payment_status: 'paid' }, true).expect(400);
  await webhook('checkout.session.completed', checkout).expect(200);
  await userGet(pdf, buyer).expect(403);

  checkout.status = 'complete';
  checkout.payment_status = 'paid';
  const deliveries = await Promise.all([webhook('checkout.session.completed', checkout), webhook('checkout.session.completed', checkout)]);
  assert.ok(deliveries.every(response => response.status === 200));
  assert.equal(await models.ReportTransaction.countDocuments({ status: 'paid' }), 1);
  assert.equal(data(await userGet(orderPath, buyer).expect(200)).state, 'paid');
  await userGet(pdf, buyer).expect(200);
  await userGet(pdf, other).expect(403);
  await webhook('charge.refunded', { refunded: false, payment_intent: checkout.payment_intent }).expect(200);
  await userGet(pdf, buyer).expect(200);
  await webhook('charge.refunded', { refunded: true, payment_intent: checkout.payment_intent }).expect(200);
  await webhook('checkout.session.completed', checkout).expect(200);
  assert.equal(data(await userGet(orderPath, buyer).expect(200)).state, 'refunded');
  await userGet(pdf, buyer).expect(403);

  const courseLink = data(await userPost('/api/payments/course/' + courseSlug, buyer).expect(201));
  const previous = sessions.get(courseLink.url.split('/').at(-1));
  assert.equal(previous.currency, 'eur');
  await userPost('/api/payments/course/' + courseSlug, buyer).send({ currency: 'AED', expectedAmount: 14900 }).expect(409);
  const localized = data(await userPost('/api/payments/course/' + courseSlug, buyer)
    .send({ currency: 'AED', expectedAmount: 59500 }).expect(201));
  const course = sessions.get(localized.url.split('/').at(-1));
  assert.equal(previous.status, 'expired');
  assert.equal(course.currency, 'aed');
  assert.equal(course.amount_total, 59500);
  course.payment_status = 'paid';
  course.status = 'complete';
  await webhook('checkout.session.completed', course).expect(200);
  await userGet('/api/learning/' + courseSlug, buyer).expect(200);
  await userGet('/api/learning/' + courseSlug, other).expect(403);
  await webhook('charge.refunded', { refunded: true, payment_intent: course.payment_intent }).expect(200);
  await userGet('/api/learning/' + courseSlug, buyer).expect(403);
});

test('password recovery uses a single-use email link and invalidates existing sessions', async () => {
  const email = 'recover@example.test';
  const cookie = await register(email);
  const requestReset = address => supertest(url).post('/api/auth/forgot-password').set('Origin', config.PUBLIC_URL)
    .send({ email: address }).expect(200);
  const [known, unknown] = await Promise.all([requestReset(email), requestReset('unknown@example.test')]);
  assert.deepEqual(known.body, unknown.body);
  for (let attempt = 0; !delivered.length && attempt < 30; attempt++) await pause(20);
  const message = delivered.find(item => item.to === email);
  assert.ok(message);
  const link = new URL(message.text.match(/https:\/\/\S+/)[0]);
  assert.equal(link.pathname, '/reset-password');
  const token = link.hash.slice(1);
  const stored = await models.User.findOne({ email }).select('+resetTokenHash');
  assert.ok(stored.resetTokenHash);
  assert.notEqual(stored.resetTokenHash, token);
  const changed = { token, password: 'ReplacementPassword!2026', confirmPassword: 'ReplacementPassword!2026' };
  const reset = () => userPost('/api/auth/reset-password', cookie).send(changed);
  await reset().expect(200);
  await reset().expect(400);
  assert.equal(data(await userGet('/api/auth/me', cookie).expect(200)), null);
  const login = fields => supertest(url).post('/api/auth/login').set('Origin', config.PUBLIC_URL).send(fields);
  await login({ email, password }).expect(401);
  await login({ email, password: changed.password }).expect(200);
});
