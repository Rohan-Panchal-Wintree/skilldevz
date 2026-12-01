import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import Stripe from 'stripe';
import supertest from 'supertest';
import { createApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { connectDatabase } from '../runtime.js';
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

test('Transactworld validates the selected environment and credentials at startup', () => {
  const values = {
    ...config, MONGODB_URI: db.getUri(), PAYMENT_MODE: 'transactworld',
    MEMBER_ID: 'fixture', WORKING_KEY: 'fixture-key', TW_GATEWAY_ORIGIN: 'https://sandbox.transactworld.com',
  };
  const gateway = loadConfig(values);
  assert.equal(gateway.TW_GATEWAY_ORIGIN, 'https://sandbox.transactworld.com');
  assert.equal(gateway.TW_CALLBACK_ORIGIN, config.PUBLIC_URL);
  assert.equal(gateway.TW_READY, true);
  assert.equal(loadConfig({ ...values, WORKING_KEY: '' }).TW_READY, false);
  assert.equal(loadConfig({
    ...values, TW_ENVIRONMENT: 'live', TW_GATEWAY_ORIGIN: 'https://secure.gozappay.com', TW_LIVE_MODE_ACTIVATION: 'N',
  }).TW_READY, false);
  assert.throws(() => loadConfig({ ...values, TW_ENVIRONMENT: 'live' }), /TW_ENVIRONMENT/);
  const hosted = loadConfig({
    ...values, TW_ENVIRONMENT: 'live', TW_GATEWAY_ORIGIN: '',
    TW_LIVE_URL: 'https://secure.gozappay.com/transaction/Checkout',
  });
  assert.equal(hosted.TW_GATEWAY_ORIGIN, 'https://secure.gozappay.com');
  assert.equal(hosted.TW_READY, true);
  assert.equal(hosted.TW_INQUIRY_ENABLED, false);
  assert.equal(loadConfig({ ...values, TW_ENVIRONMENT: 'live', TW_LIVE_URL: hosted.TW_CHECKOUT_URL,
    TW_GATEWAY_ORIGIN: '', TW_AUTH_TOKEN: 'merchant.token',
  }).TW_READY, true);
  assert.throws(() => loadConfig({ ...values, TW_TEST_URL: 'https://secure.gozappay.com/transaction/Checkout' }), /TW_TEST_URL/);
  assert.throws(() => loadConfig({ ...values, TW_QUERY_URL: 'https://other.example/inquiry' }), /TW_QUERY_URL/);
  assert.throws(() => loadConfig({ ...values, TW_CALLBACK_ORIGIN: 'http://localhost:4000' }), /public HTTPS/);
});

test('GozapPay accepts a supplied token without username or terminal settings and rejects expired tokens', async () => {
  const values = {
    ...config, MONGODB_URI: db.getUri(), PAYMENT_MODE: 'transactworld', TW_ENVIRONMENT: 'live',
    TW_GATEWAY_ORIGIN: 'https://secure.gozappay.com', MEMBER_ID: 'merchant-fixture', WORKING_KEY: 'fixture-working-key',
  };
  const makeToken = expiresIn => jwt.sign({}, 'gateway-fixture-secret', { expiresIn });
  const buyer = await register('tw-manual-token@example.test');
  const checkout = '/api/payments/course/' + courseSlug;
  let form;
  const makeApp = clockToken => createApp(loadConfig({ ...values, TW_AUTH_TOKEN: clockToken }), {
    gatewayFetch: async (endpoint, options) => {
      assert.equal(endpoint, values.TW_GATEWAY_ORIGIN + '/transactionServices/REST/v1/inquiry');
      assert.equal(options.headers.AuthToken, clockToken);
      return Response.json({
        paymentId: '712350', merchantTransactionId: form.merchantTransactionId, amount: form.amount,
        currency: form.currency, status: 'capturesuccess', transactionStatus: 'Y',
      });
    },
  }).app;
  const expired = await supertest(makeApp(makeToken(-60))).post(checkout).set('Cookie', buyer).send({ currency: 'EUR' }).expect(503);
  assert.match(expired.body.error.message, /token has expired/);
  assert.equal(await models.TransactworldOrder.countDocuments(), 0);

  const request = supertest(makeApp(makeToken(3600)));
  assert.equal(data(await request.get('/api/settings').expect(200)).paymentAvailable, true);
  form = data(await request.post(checkout).set('Cookie', buyer).send({ currency: 'EUR' }).expect(201)).paymentData;
  assert.equal(form.terminalid, undefined);
  assert.equal(form.partnerId, undefined);
  assert.equal(form.paymentType, 'DB');
  assert.equal(form['merchant.username'], undefined);
  const paymentId = '712350';
  const checksum = createHash('md5')
    .update([paymentId, form.merchantTransactionId, form.amount, 'Y', values.WORKING_KEY].join('|')).digest('hex');
  await request.post(new URL(form.notificationUrl).pathname).type('form').send({
    paymentId, merchantTransactionId: form.merchantTransactionId, amount: form.amount, transactionStatus: 'Y', checksum,
  }).expect(200);
  await request.get('/api/learning/' + courseSlug).set('Cookie', buyer).expect(200);
});

test('startup replaces the old checkout index and keeps existing payment references', async () => {
  const collection = models.TransactworldOrder.collection;
  const record = await collection.findOne({});
  const legacy = await collection.createIndex({ environment: 1, user: 1, kind: 1, item: 1 }, { unique: true });
  await connectDatabase({ MONGODB_URI: db.getUri(), PAYMENT_MODE: 'transactworld' });
  await connectDatabase({ MONGODB_URI: db.getUri(), PAYMENT_MODE: 'transactworld' });
  assert.ok(!(await collection.indexes()).some(index => index.name === legacy));
  assert.equal((await collection.findOne({ _id: record._id })).attempt, record.attempt);
});

test('Standard Checkout opens with a member ID and key and waits for an admin to verify capture', async () => {
  const tw = loadConfig({
    ...config, MONGODB_URI: db.getUri(), PAYMENT_MODE: 'transactworld', TW_ENVIRONMENT: 'live',
    TW_GATEWAY_ORIGIN: 'https://secure.gozappay.com', MEMBER_ID: 'hosted-fixture', WORKING_KEY: 'hosted-key', TW_PARTNER_ID: '4',
  });
  const { app, reconcilePayments } = createApp(tw, { gatewayFetch: () => assert.fail('Manual review must not call Inquiry.') });
  const request = supertest(app);
  const buyer = await register('tw-hosted-buyer@example.test');
  const staff = await register('tw-reviewer@example.test');
  await models.User.updateOne({ email: 'tw-reviewer@example.test' }, { $set: { role: 'admin' } });
  const settings = data(await request.get('/api/settings').expect(200));
  assert.equal(settings.paymentAvailable, true);
  assert.equal(settings.paymentVerification, 'manual');
  assert.equal(reconcilePayments, undefined);
  const checkout = '/api/payments/course/' + courseSlug;
  const { paymentData: form } = data(await request.post(checkout).set('Cookie', buyer).send({ currency: 'AED' }).expect(201));
  assert.equal(form.terminalid, undefined);
  assert.equal(form.partnerId, undefined);
  assert.equal(form.paymentType, 'DB');
  assert.equal(form.paymentMode, 'CC');
  assert.equal(form.paymentBrand, 'VISA');
  const order = await models.TransactworldOrder.findOne({ attempt: form.merchantTransactionId }).lean();
  const lookup = '/api/payments/orders/' + order._id;
  assert.equal(data(await request.get(lookup).set('Cookie', buyer).expect(200)).state, 'pending');
  await request.get('/api/learning/' + courseSlug).set('Cookie', buyer).expect(403);
  const paymentId = '712351';
  const pendingChecksum = createHash('md5')
    .update([paymentId, form.merchantTransactionId, form.amount, 'P', tw.WORKING_KEY].join('|')).digest('hex');
  await request.post(new URL(form.notificationUrl).pathname).type('form').send({
    paymentId, merchantTransactionId: form.merchantTransactionId, amount: form.amount, transactionStatus: 'P', checksum: pendingChecksum,
  }).expect(200);
  const second = data(await request.post(checkout).set('Cookie', buyer).send({ currency: 'EUR' }).expect(201));
  assert.equal(second.forwardUrl, tw.TW_CHECKOUT_URL);
  assert.notEqual(second.paymentData.merchantTransactionId, order.attempt);
  assert.equal(second.paymentData.currency, 'EUR');
  assert.equal((await models.TransactworldOrder.findById(order._id).lean()).state, 'abandoned');
  const status = 'capturesuccess';
  const checksum = createHash('md5')
    .update([paymentId, form.merchantTransactionId, form.amount, status, tw.WORKING_KEY].join('|')).digest('hex');
  await request.post(new URL(form.merchantRedirectUrl).pathname).type('form').send({
    paymentId, merchantTransactionId: form.merchantTransactionId, amount: form.amount, currency: form.currency, status, checksum,
  }).expect(303);
  const confirmation = data(await request.get(lookup).set('Cookie', buyer).expect(200));
  assert.equal(confirmation.state, 'pending');
  assert.equal(confirmation.manualReview, true);
  assert.deepEqual(data(await request.post(checkout).set('Cookie', buyer).send({ currency: 'AED' }).expect(200)),
    { orderId: String(order._id), pending: true });
  await request.get('/api/learning/' + courseSlug).set('Cookie', buyer).expect(403);
  await request.post(lookup + '/close-unpaid').set('Cookie', staff)
    .send({ reference: order.attempt, confirmedUnpaid: true }).expect(409);
  const review = { reference: order.attempt, paymentId, currency: order.currency, amount: order.amount, captured: true };
  const reviewAs = (cookie, fields, status) => request.post(lookup + '/review').set('Cookie', cookie).send(fields).expect(status);
  await reviewAs(buyer, review, 403);
  await reviewAs(staff, { ...review, currency: 'EUR' }, 409);
  await reviewAs(staff, { ...review, amount: review.amount - 1 }, 409);
  await reviewAs(staff, { ...review, paymentId: '812351' }, 409);
  await reviewAs(staff, { ...review, captured: false }, 400);
  await reviewAs(staff, review, 200);
  await reviewAs(staff, review, 200);
  assert.equal(await models.DemoTransaction.countDocuments({ reference: 'TW-' + order.attempt }), 1);
  assert.ok((await models.TransactworldOrder.findById(order._id).lean()).reviewedBy);
  await request.get('/api/learning/' + courseSlug).set('Cookie', buyer).expect(200);
  const otherOrder = await models.TransactworldOrder.findOne({ attempt: second.paymentData.merchantTransactionId }).lean();
  const otherReview = { ...review, reference: otherOrder.attempt, paymentId: '712353', currency: otherOrder.currency, amount: otherOrder.amount };
  const additional = await request.post('/api/payments/orders/' + otherOrder._id + '/review').set('Cookie', staff)
    .send(otherReview).expect(200);
  assert.equal(data(additional).state, 'duplicate');
  assert.equal(await models.DemoTransaction.countDocuments({ user: order.user, course: order.item, status: 'paid' }), 1);

  const reportCheckout = '/api/payments/report/' + reportSlug;
  const declined = data(await request.post(reportCheckout).set('Cookie', buyer).send({ currency: 'USD' }).expect(201)).paymentData;
  const declinedId = '712352';
  const declinedChecksum = createHash('md5')
    .update([declinedId, declined.merchantTransactionId, declined.amount, 'N', tw.WORKING_KEY].join('|')).digest('hex');
  await request.post(new URL(declined.notificationUrl).pathname).type('form').send({
    paymentId: declinedId, merchantTransactionId: declined.merchantTransactionId, amount: declined.amount,
    transactionStatus: 'N', checksum: declinedChecksum,
  }).expect(200);
  const retry = data(await request.post(reportCheckout).set('Cookie', buyer).send({ currency: 'USD' }).expect(201)).paymentData;
  assert.notEqual(retry.merchantTransactionId, declined.merchantTransactionId);
  const open = await models.TransactworldOrder.findOne({ attempt: retry.merchantTransactionId }).lean();
  const closePath = '/api/payments/orders/' + open._id + '/close-unpaid';
  const closure = { reference: open.attempt, confirmedUnpaid: true };
  await request.post(closePath).set('Cookie', buyer).send(closure).expect(403);
  await request.post(closePath).set('Cookie', staff).send({ ...closure, confirmedUnpaid: false }).expect(400);
  await request.post(closePath).set('Cookie', staff).send(closure).expect(200);
  const newForm = data(await request.post(reportCheckout).set('Cookie', buyer).send({ currency: 'USD' }).expect(201));
  assert.equal(newForm.forwardUrl, tw.TW_CHECKOUT_URL);
  assert.notEqual(newForm.paymentData.merchantTransactionId, open.attempt);
  await request.post(closePath).set('Cookie', staff).send(closure).expect(409);
  const closed = await models.TransactworldOrder.findById(open._id).lean();
  assert.equal(closed.state, 'failed');
  assert.equal(closed.closedAttempts[0].reference, open.attempt);
  assert.ok(closed.closedAttempts[0].reviewedBy);
});

test('Transactworld authenticates capture, retries callbacks and fulfills course and report orders once', async () => {
  const gatewayOrigin = 'https://secure.gozappay.com';
  const tw = loadConfig({
    ...config, MONGODB_URI: db.getUri(), PAYMENT_MODE: 'transactworld',
    MEMBER_ID: 'merchant-fixture', WORKING_KEY: 'fixture-working-key', TW_SUPPORTED_CURRENCIES: 'USD',
    TW_ENVIRONMENT: 'live', TW_GATEWAY_ORIGIN: gatewayOrigin, TW_LIVE_URL: gatewayOrigin + '/transaction/Checkout',
    TW_PARTNER_ID: '4', TW_TERMINAL_ID: '7462', TW_MERCHANT_USERNAME: 'skilldevzfixture',
    TW_STORE_LANGUAGE: 'English', TW_TITLE: 'Visa/Mastercard', TW_DESCRIPTION: 'Pay securely.', TW_PAYMENT_BRAND: 'MC',
    TW_IP_ADDRESS: '192.0.2.21',
  });
  const outcomes = new Map();
  const md5 = (...fields) => createHash('md5').update(fields.join('|')).digest('hex');
  let inquiryUnavailable = false;
  let tokenRequests = 0;
  const gatewayFetch = async (url, options) => {
    assert.equal(options.redirect, 'error');
    if (url.endsWith('/authToken')) {
      assert.equal(url, tw.TW_GATEWAY_ORIGIN + '/transactionServices/REST/v1/authToken');
      assert.equal(options.body.get('merchant.username'), tw.TW_MERCHANT_USERNAME);
      assert.equal(options.body.get('authentication.partnerId'), tw.TW_PARTNER_ID);
      assert.equal(options.body.get('authentication.sKey'), tw.WORKING_KEY);
      tokenRequests++;
      return Response.json({ AuthToken: 'test.token' });
    }
    assert.equal(url, tw.TW_GATEWAY_ORIGIN + '/transactionServices/REST/v1/inquiry');
    assert.equal(options.headers.AuthToken, 'test.token');
    const reference = options.body.get('merchantTransactionId');
    if (reference) {
      assert.equal(options.body.get('idType'), 'MID');
      assert.equal(options.body.get('authentication.checksum'), md5(tw.MEMBER_ID, tw.WORKING_KEY, reference));
      const rows = [...outcomes.values()].filter(item => item.merchantTransactionId === reference).map(item => ({
        ...item, systemPaymentId: item.paymentId, transactionStatus: item.status,
      }));
      return Response.json({ result: { code: '00029' }, transaction: rows });
    }
    const paymentId = options.body.get('paymentId');
    assert.equal(options.body.get('authentication.checksum'), md5(tw.MEMBER_ID, tw.WORKING_KEY, paymentId));
    return inquiryUnavailable ? new Response(null, { status: 503 }) : Response.json(outcomes.get(paymentId));
  };
  const { app, reconcilePayments } = createApp(tw, { gatewayFetch });
  const gateway = supertest(app);
  const buyer = await register('tw-buyer@example.test');
  const other = await register('tw-other@example.test');
  const purchase = (path, body, status) => gateway.post('/api/payments/' + path)
    .set('Cookie', buyer).set('Origin', tw.PUBLIC_URL).send(body).expect(status);
  const learning = '/api/learning/' + courseSlug;
  const course = 'course/' + courseSlug;
  const report = 'report/' + reportSlug;
  const status = async (order, cookie = buyer) => data(await gateway.get('/api/payments/orders/' + order._id)
    .set('Cookie', cookie).expect(200)).state;
  const formFor = async (path, currency) => {
    const payment = data(await purchase(path, { currency }, 201));
    assert.equal(payment.forwardUrl, tw.TW_GATEWAY_ORIGIN + '/transaction/Checkout');
    const form = payment.paymentData;
    assert.notEqual(form.workingKey, tw.WORKING_KEY);
    assert.equal(form.currency, currency);
    assert.equal(form.TMPL_CURRENCY, currency);
    assert.equal(form.partnerId, undefined);
    assert.equal(form.paymentType, 'DB');
    assert.equal(form.paymentMode, 'CC');
    assert.equal(form.paymentBrand, 'MC');
    assert.equal(form.terminalid, '7462');
    assert.equal(form.language, 'ENG');
    assert.notEqual(form.ip, tw.TW_IP_ADDRESS);
    assert.equal(form.checksum, md5(tw.MEMBER_ID, form.totype, form.amount, form.merchantTransactionId, form.merchantRedirectUrl, tw.WORKING_KEY));
    return form;
  };
  const orderFor = form => models.TransactworldOrder.findOne({ attempt: form.merchantTransactionId }).lean();
  const setResult = (form, paymentId, extra = {}) => {
    const result = {
      merchantTransactionId: form.merchantTransactionId, amount: form.amount, currency: form.currency,
      paymentId, status: 'capturesuccess', transactionStatus: 'Y', ...extra,
    };
    outcomes.set(paymentId, result);
    return result;
  };
  function deliver(form, fields, expected, { hosted = false, checksum } = {}) {
    const callbackUrl = new URL(hosted ? form.merchantRedirectUrl : form.notificationUrl);
    const { paymentId, merchantTransactionId, amount, currency, status, transactionStatus } = fields;
    return gateway.post(callbackUrl.pathname).set('Origin', tw.TW_GATEWAY_ORIGIN).type('form').send({
      paymentId, merchantTransactionId, amount,
      ...(hosted ? { currency, status } : { transactionStatus }),
      checksum: checksum ?? md5(paymentId, merchantTransactionId, amount, hosted ? status : transactionStatus, tw.WORKING_KEY),
    }).expect(expected);
  }
  const settings = await gateway.get('/api/settings').expect(200);
  assert.equal(Object.hasOwn(data(settings), 'paymentCurrencies'), false);
  assert.equal(data(settings).paymentTitle, 'Visa/Mastercard');
  assert.equal(data(settings).paymentAvailable, true);
  assert.match(settings.headers['content-security-policy'], /form-action 'self' https:\/\/secure\.gozappay\.com/);
  const { app: pendingApp } = createApp(loadConfig({ ...tw, WORKING_KEY: '' }), {
    gatewayFetch: () => assert.fail('An unconfigured gateway must never receive a request.'),
  });
  const pending = supertest(pendingApp);
  const unavailable = data(await pending.get('/api/settings').expect(200));
  assert.equal(unavailable.paymentAvailable, false);
  assert.match(unavailable.paymentUnavailable, /merchant credentials/);
  const blocked = await pending.post('/api/payments/' + course).set('Cookie', buyer).send({ currency: 'EUR' }).expect(503);
  assert.equal(blocked.body.error.message, unavailable.paymentUnavailable);
  await gateway.post('/api/auth/login').set('Origin', tw.TW_GATEWAY_ORIGIN).send({}).expect(403);
  const { app: mismatchedLogin } = createApp(tw, {
    gatewayFetch: async () => Response.json({ AuthToken: 'other.token', memberId: 'another-merchant' }),
  });
  await supertest(mismatchedLogin).post('/api/payments/' + course)
    .set('Cookie', buyer).set('Origin', tw.PUBLIC_URL).send({ currency: 'USD' }).expect(503);
  await purchase(course, { currency: 'GBP' }, 400);
  await purchase(course, { currency: 'USD', expectedAmount: 1 }, 409);
  const form = await formFor(course, 'USD');
  const order = await orderFor(form);
  const secondForm = await formFor(course, 'EUR');
  assert.notEqual(secondForm.merchantTransactionId, form.merchantTransactionId);
  const { app: differentMerchant } = createApp(loadConfig({
    ...tw, MEMBER_ID: 'another-merchant',
  }), { gatewayFetch: () => assert.fail('A different account must not verify this pending attempt.') });
  await supertest(differentMerchant).post(new URL(form.notificationUrl).pathname).type('form').send({
    paymentId: '712345', merchantTransactionId: form.merchantTransactionId, amount: form.amount,
    transactionStatus: 'Y', checksum: md5('712345', form.merchantTransactionId, form.amount, 'Y', tw.WORKING_KEY),
  }).expect(404);
  const { app: sandboxApp } = createApp(loadConfig({
    ...tw, TW_ENVIRONMENT: 'sandbox', TW_GATEWAY_ORIGIN: 'https://sandbox.transactworld.com',
    TW_QUERY_URL: undefined,
  }), { gatewayFetch });
  await supertest(sandboxApp).get('/api/payments/orders/' + order._id).set('Cookie', buyer).expect(404);
  const browserReturn = await gateway.get(new URL(form.merchantRedirectUrl).pathname).expect(303);
  assert.equal(browserReturn.headers.location, tw.PUBLIC_URL + '/payment/confirmation/' + order._id);
  assert.equal(await status(order), 'abandoned');
  await gateway.get('/api/payments/orders/' + order._id).set('Cookie', other).expect(404);
  await gateway.get(learning).set('Cookie', buyer).expect(403);

  const preauth = setResult(form, '712345', { status: 'preauthsuccess' });
  await deliver(form, preauth, 400, { checksum: '0'.repeat(32) });
  await deliver(form, { ...preauth, amount: '0.01' }, 409);
  await deliver(form, preauth, 200);
  assert.equal(await status(order), 'pending');
  assert.equal(tokenRequests, 1);

  const captured = setResult(form, '712345');
  inquiryUnavailable = true;
  const returned = await deliver(form, captured, 303, { hosted: true });
  assert.equal(returned.headers.location, tw.PUBLIC_URL + '/payment/confirmation/' + order._id);
  assert.equal(await status(order), 'pending');
  assert.deepEqual(data(await purchase(course, { currency: 'USD' }, 200)), { orderId: String(order._id), pending: true });
  inquiryUnavailable = false;
  await models.TransactworldOrder.updateOne({ _id: order._id }, { $set: { nextInquiryAt: new Date(0) } });
  await reconcilePayments();
  await Promise.all([deliver(form, captured, 200), deliver(form, captured, 303, { hosted: true })]);
  assert.equal(await status(order), 'paid');
  assert.equal(await models.DemoTransaction.countDocuments({ reference: 'TW-' + form.merchantTransactionId }), 1);
  await gateway.get(learning).set('Cookie', buyer).expect(200);
  await gateway.get(learning).set('Cookie', other).expect(403);

  const reportForm = await formFor(report, 'AED');
  assert.equal(reportForm.amount, '75.00');
  const reportOrder = await orderFor(reportForm);
  const wrongCurrency = setResult(reportForm, '712346', { currency: 'EUR' });
  await deliver(reportForm, wrongCurrency, 409);
  assert.equal(await status(reportOrder), 'pending');
  await deliver(reportForm, setResult(reportForm, '712346', { status: 'capturefailed', transactionStatus: 'N' }), 200);
  assert.equal(await status(reportOrder), 'failed');
  const retry = await formFor(report, 'AED');
  assert.notEqual(retry.merchantTransactionId, reportForm.merchantTransactionId);
  const retryOrder = await orderFor(retry);
  await deliver(retry, setResult(retry, '712347'), 200);
  const pdf = '/api/reports/' + reportSlug + '/pdf';
  await gateway.get(pdf).set('Cookie', buyer).expect(200);
  await gateway.get(pdf).set('Cookie', other).expect(403);
  const partial = setResult(retry, '712347', { status: 'refundsuccess', refundamount: '1.00' });
  await deliver(retry, partial, 200);
  await gateway.get(pdf).set('Cookie', buyer).expect(200);
  const refunded = setResult(retry, '712347', { status: 'refundsuccess', refundamount: retry.amount });
  await deliver(retry, refunded, 200);
  await gateway.get(pdf).set('Cookie', buyer).expect(403);
  assert.equal(await status(retryOrder), 'refunded');
  assert.equal(await status(reportOrder), 'failed');

  // An earlier deployment may have sent the form without recording a provider payment ID.
  const legacyPath = 'course/business-analytics';
  const legacyForm = await formFor(legacyPath, 'EUR');
  const legacyOrder = await orderFor(legacyForm);
  await models.TransactworldOrder.updateOne({ _id: legacyOrder._id }, { $unset: { gatewayAccount: 1, nextInquiryAt: 1 } });
  const legacyRetry = await formFor(legacyPath, 'EUR');
  assert.equal(await status(legacyOrder), 'abandoned');
  setResult(legacyForm, '712348', { status: 'capturefailed', transactionStatus: 'N' });
  await models.TransactworldOrder.updateOne({ _id: legacyOrder._id }, { $set: { nextInquiryAt: new Date(0) } });
  assert.notEqual(legacyRetry.merchantTransactionId, legacyForm.merchantTransactionId);
  const legacyRetryOrder = await orderFor(legacyRetry);
  setResult(legacyRetry, '712349');
  await models.TransactworldOrder.updateOne({ _id: legacyRetryOrder._id }, { $set: { nextInquiryAt: new Date(0) } });
  await reconcilePayments();
  assert.equal(await status(legacyRetryOrder), 'paid');
  assert.equal(await status(legacyOrder), 'failed');
  assert.equal(tokenRequests, 1);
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
