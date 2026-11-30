import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { Router, raw } from 'express';
import { z } from 'zod';
import { CheckoutOrder, DemoTransaction, Enrollment, ReportTransaction } from '../models/index.js';
import { HttpError, id, input, ok, requireUser } from '../middleware/http.js';
import { findCourse } from './curriculum.js';
import { grantCourse } from '../routes/courses.js';
import { publishedReport } from '../routes/reports.js';
import { checkoutPriceInput, quote } from './pricing.js';

const purchaseKinds = {
  course: { find: findCourse, Model: DemoTransaction, field: 'course', back: '/checkout/' },
  report: { find: publishedReport, Model: ReportTransaction, field: 'report', back: '/business-reports/' },
};
const paidEvents = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded']);

export function stripeCheckout(config, stripe = new Stripe(config.STRIPE_SECRET_KEY, { timeout: 8000, maxNetworkRetries: 2 })) {
  const router = Router();
  const live = config.STRIPE_SECRET_KEY.includes('_live_');
  function key(order) {
    return {
      user: order.user, [purchaseKinds[order.kind].field]: order.item,
      requestId: order.attempt, reference: 'STRIPE-' + order._id,
    };
  }
  async function refund(order) {
    const model = purchaseKinds[order.kind].Model;
    await model.updateOne(key(order), { $set: { status: 'refunded' } });
    if (order.kind === 'course') {
      await Enrollment.updateOne({ user: order.user, course: order.item, transactionReference: key(order).reference }, {
        $set: { status: 'revoked' },
      });
    }
  }

  async function fulfil(session, refunded = false) {
    const orderId = session.metadata?.skillpathOrder;
    if (typeof orderId !== 'string' || !/^[a-f\d]{24}$/i.test(orderId)) return;
    const order = await CheckoutOrder.findOne({ _id: orderId, attempt: session.metadata.skillpathAttempt }).lean();
    if (!order || (order.sessionId && order.sessionId !== session.id)) return;
    if (session.mode !== 'payment' || session.amount_total !== order.amount || session.currency !== order.currency.toLowerCase()) {
      throw new HttpError(409, 'Payment details did not match the order.');
    }
    if (refunded || order.state === 'refunded') {
      const revoked = await CheckoutOrder.findOneAndUpdate({ _id: order._id, attempt: order.attempt }, {
        $set: { state: 'refunded', sessionId: session.id },
      }, { new: true }).lean();
      if (revoked) await refund(revoked);
      return;
    }
    const settled = session.payment_status === 'paid' || (order.amount === 0 && session.payment_status === 'no_payment_required');
    if (!settled) return;
    const accepted = await CheckoutOrder.findOneAndUpdate({ _id: order._id, attempt: order.attempt, state: 'open' }, {
      $set: { state: 'paid', paidAt: new Date(), sessionId: session.id },
    }, { new: true }).lean() ?? await CheckoutOrder.findOne({ _id: order._id, attempt: order.attempt, state: 'paid' }).lean();
    if (!accepted) return;

    const match = key(accepted);
    const { Model } = purchaseKinds[accepted.kind];
    let transaction;
    try {
      transaction = await Model.findOneAndUpdate(match, { $setOnInsert: {
        status: 'paid', amount: accepted.amount, currency: accepted.currency,
      } }, { upsert: true, new: true, runValidators: true }).lean();
    } catch (error) {
      if (error.code !== 11000) throw error;
      transaction = await Model.findOne(match).lean();
      if (!transaction) throw error;
    }
    if (accepted.kind === 'course' && transaction.status === 'paid') {
      await grantCourse({ user: accepted.user, course: accepted.item }, transaction);
    }
    if (await CheckoutOrder.exists({ _id: accepted._id, state: 'refunded' })) await refund(accepted);
  }

  const webhook = Router();
  webhook.post('/', raw({ type: 'application/json', limit: '256kb' }), async (req, res) => {
    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, req.get('stripe-signature'), config.STRIPE_WEBHOOK_SECRET);
    } catch {
      throw new HttpError(400, 'Invalid payment signature.');
    }
    if (event.livemode !== live) throw new HttpError(400, 'Payment environment mismatch.');
    if (paidEvents.has(event.type)) await fulfil(event.data.object);
    if (event.type === 'charge.refunded' && event.data.object.refunded && typeof event.data.object.payment_intent === 'string') {
      const found = await stripe.checkout.sessions.list({ payment_intent: event.data.object.payment_intent, limit: 5 });
      for (const session of found.data) await fulfil(session, true);
    }
    res.json({ received: true });
  });

  router.use(requireUser);
  router.get('/orders/:id', async (req, res) => {
    const order = await CheckoutOrder.findOne({ _id: id(req.params.id), user: req.user._id }).lean();
    if (!order) throw new HttpError(404, 'Order not found.');
    const transaction = await purchaseKinds[order.kind].Model.findOne(key(order)).lean();
    const enrolled = order.kind !== 'course' || Boolean(await Enrollment.exists({
      user: order.user, course: order.item, status: 'active', paymentStatus: 'paid',
    }));
    const state = order.state === 'refunded' ? 'refunded' : transaction?.status === 'paid' && enrolled ? 'paid' : 'pending';
    ok(res, { state, kind: order.kind, title: order.title });
  });
  router.post('/:kind/:slug', async (req, res) => {
    const kind = z.enum(['course', 'report']).parse(req.params.kind);
    const { currency, expectedAmount } = input(checkoutPriceInput, req);
    const { Model, field, find, back } = purchaseKinds[kind];
    const item = await find(req.params.slug);
    const scope = { user: req.user._id, kind, item: item._id };
    const transactionScope = { user: req.user._id, [field]: item._id };
    if (kind === 'course') {
      const enrollment = await Enrollment.findOne(transactionScope).lean();
      if (enrollment?.status === 'revoked') throw new HttpError(409, 'Contact support about enrollment access.');
      if (enrollment?.status === 'active') return ok(res, { owned: true });
    } else if (await Model.exists({ ...transactionScope, status: 'paid' })) {
      return ok(res, { owned: true });
    }

    const price = quote(item, currency);
    if (expectedAmount !== undefined && expectedAmount !== price.price) throw new HttpError(409, 'The price changed. Refresh the order to review the new total.');
    const snapshot = { attempt: randomUUID(), amount: price.price, currency, title: item.title, itemSlug: item.slug };
    let order;
    try {
      order = await CheckoutOrder.findOneAndUpdate(scope, { $setOnInsert: { ...snapshot, state: 'open' } }, {
        new: true, upsert: true, runValidators: true,
      }).lean();
    } catch (error) {
      if (error.code !== 11000) throw error;
      order = await CheckoutOrder.findOne(scope).lean();
      if (!order) throw error;
    }

    if (order.state === 'refunded') throw new HttpError(409, 'Contact support to repurchase a refunded item.');
    if (order.state === 'paid') return ok(res, { orderId: order._id });
    const samePrice = order.amount === snapshot.amount && order.currency === snapshot.currency;
    if (order.sessionId) {
      const current = await stripe.checkout.sessions.retrieve(order.sessionId);
      if (current.status === 'complete') return ok(res, { orderId: order._id });
      if (current.status === 'open' && samePrice && current.url) return ok(res, { url: current.url });
      if (current.status === 'open' && !samePrice) {
        try {
          await stripe.checkout.sessions.expire(order.sessionId);
        } catch (error) {
          const latest = await stripe.checkout.sessions.retrieve(order.sessionId);
          if (latest.status === 'complete') return ok(res, { orderId: order._id });
          if (latest.status !== 'expired') throw error;
        }
      } else if (current.status !== 'expired') {
        throw new HttpError(409, 'Your previous checkout is still being processed.');
      }
      const updated = await CheckoutOrder.findOneAndUpdate({ ...scope, _id: order._id, attempt: order.attempt, state: 'open' }, {
        $set: snapshot, $unset: { sessionId: 1 },
      }, { new: true }).lean();
      if (!updated) throw new HttpError(409, 'Your previous checkout just changed. Try again.');
      order = updated;
    } else if (!samePrice) {
      throw new HttpError(409, 'A previous checkout is being prepared. Try again in a moment.');
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'payment', payment_method_types: ['card'], adaptive_pricing: { enabled: false },
      customer_email: req.user.email,
      metadata: { skillpathOrder: String(order._id), skillpathAttempt: order.attempt },
      line_items: [{ quantity: 1, price_data: {
        currency: order.currency.toLowerCase(), unit_amount: order.amount,
        product_data: { name: order.title },
      } }],
      success_url: new URL('/payment/confirmation/' + order._id, config.PUBLIC_URL).href,
      cancel_url: new URL(back + order.itemSlug, config.PUBLIC_URL).href,
    }, { idempotencyKey: String(order._id) + ':' + order.attempt });

    await CheckoutOrder.updateOne({ _id: order._id, attempt: order.attempt, state: 'open' }, {
      $set: { sessionId: session.id },
    });
    if (!session.url) throw new HttpError(503, 'The payment provider could not open checkout. Try again shortly.');
    ok(res, { url: session.url }, 201);
  });
  return { router, webhook };
}
