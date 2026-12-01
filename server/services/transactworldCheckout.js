import { createHash, randomBytes } from 'node:crypto';
import { Router, json, urlencoded } from 'express';
import { z } from 'zod';
import { CheckoutOrder, TransactworldOrder as Order } from '../models/index.js';
import { HttpError, id, input, ok, permit, requireUser } from '../middleware/http.js';
import { checkoutPriceInput, currencyInput, quote } from './pricing.js';
import { grantPurchase, ownsPurchase, purchaseKinds, purchaseState, revokePurchase } from './purchaseAccess.js';
import { cents, createTransactworldGateway, finalFailure } from './transactworldGateway.js';

const attemptId = z.string().regex(/^[a-f0-9]{64}$/);
const referenceFor = order => 'TW-' + order.attempt;
const oneMinute = 60000;
const oneDay = 24 * 60 * oneMinute;
const selectAttempt = order => ({ _id: order._id, attempt: order.attempt });
const reviewInput = z.object({
  reference: attemptId, paymentId: z.string().regex(/^\d{1,32}$/), currency: currencyInput,
  amount: z.number().int().positive().max(1000000), captured: z.literal(true),
}).strict();
const closeInput = z.object({ reference: attemptId, confirmedUnpaid: z.literal(true) }).strict();
const paymentMatches = paymentId => [{ gatewayPaymentId: { $exists: false } }, { gatewayPaymentId: paymentId }];

export function transactworldCheckout(config, fetcher) {
  const gateway = createTransactworldGateway(config, fetcher);
  const environment = config.TW_ENVIRONMENT;
  const automatic = config.TW_INQUIRY_ENABLED;
  const gatewayAccount = createHash('sha256').update(JSON.stringify([config.TW_GATEWAY_ORIGIN, config.MEMBER_ID])).digest('hex');
  const accountMatches = [{ gatewayAccount }, { gatewayAccount: { $exists: false } }];
  const router = Router();
  const callbacks = Router();
  const checking = new Map();

  async function fulfil(order) {
    const reference = referenceFor(order);
    try {
      await grantPurchase(order, reference);
    } catch (error) {
      const { Model, field } = purchaseKinds[order.kind];
      if (error.code !== 11000 || !await Model.exists({
        user: order.user, [field]: order.item, status: 'paid', reference: { $ne: reference },
      })) throw error;
      await Order.updateOne({ ...selectAttempt(order), state: 'paid' }, { $set: { state: 'duplicate' } });
      return 'duplicate';
    }
    if (await Order.exists({ ...selectAttempt(order), state: 'refunded' })) {
      await revokePurchase(order, reference);
      return 'refunded';
    }
    return 'paid';
  }

  async function checkSettlement(order) {
    const match = selectAttempt(order);
    await Order.updateOne(match, { $set: { nextInquiryAt: new Date(Date.now() + oneMinute) } });
    if (order.state === 'refunded') {
      await revokePurchase(order, referenceFor(order));
      await Order.updateOne(match, { $unset: { nextInquiryAt: 1 } });
      return;
    }
    const result = await gateway.verifyPayment(order.gatewayPaymentId || order.attempt, !order.gatewayPaymentId);
    if (!result) {
      await Order.updateOne(match, { $set: { nextInquiryAt: new Date(Date.now() + 5 * oneMinute) } });
      return;
    }
    if ((order.gatewayPaymentId && result.paymentId !== order.gatewayPaymentId) || result.merchantTransactionId !== order.attempt ||
      cents(result.amount) !== order.amount || result.currency !== order.currency) {
      throw new HttpError(409, 'The verified payment details do not match this order.');
    }

    const refundAmount = result.refundamount ? cents(result.refundamount) : 0;
    const chargebackAmount = result.chargebackamount ? cents(result.chargebackamount) : 0;
    if (refundAmount > order.amount || chargebackAmount > order.amount ||
      (/refund|chargeback/i.test(result.status) && result.refundamount === undefined && result.chargebackamount === undefined)) {
      throw new HttpError(503, 'The gateway did not confirm the reversal amount.');
    }
    const captured = result.status === 'capturesuccess' && result.transactionStatus === 'Y';
    const current = await Order.findOneAndUpdate({ ...match, $or: paymentMatches(result.paymentId) }, {
      $max: { refundAmount, chargebackAmount },
      $set: {
        gatewayPaymentId: result.paymentId, gatewayAccount, gatewayStatus: result.status,
        ...(captured && { captureReportedAt: new Date() }),
      },
    }, { new: true }).lean();
    if (!current) return;
    if (current.state === 'refunded' || current.refundAmount + current.chargebackAmount >= order.amount) {
      await Order.updateOne(match, { $set: { state: 'refunded' } });
      await revokePurchase(current, referenceFor(current));
      await Order.updateOne(match, { $unset: { nextInquiryAt: 1 } });
      return;
    }
    if (current.state === 'duplicate') {
      await Order.updateOne({ ...match, state: 'duplicate' }, { $set: { nextInquiryAt: new Date(Date.now() + oneDay) } });
    } else if (captured) {
      const accepted = await Order.findOneAndUpdate({ ...match, state: { $in: ['open', 'abandoned', 'failed'] } }, {
        $set: { state: 'paid', paidAt: new Date() },
      }, { new: true }).lean() ?? await Order.findOne({ ...match, state: 'paid' }).lean();
      if (!accepted) return;
      await fulfil(accepted);
      await Order.updateOne({ ...match, state: { $in: ['paid', 'duplicate'] } }, { $set: { nextInquiryAt: new Date(Date.now() + oneDay) } });
    } else if (result.transactionStatus === 'N' && !/refund|chargeback/i.test(result.status)) {
      await Order.updateOne({ ...match, state: { $in: ['open', 'abandoned', 'failed'] } }, {
        $set: { state: 'failed' }, $unset: { nextInquiryAt: 1 },
      });
    } else if (current.state === 'paid') {
      await Order.updateOne({ ...match, state: 'paid' }, { $set: { nextInquiryAt: new Date(Date.now() + oneDay) } });
    }
  }

  function reconcile(order) {
    if (!checking.has(order.attempt)) {
      checking.set(order.attempt, checkSettlement(order).finally(() => checking.delete(order.attempt)));
    }
    return checking.get(order.attempt);
  }

  async function reconcileDue() {
    const due = await Order.find({
      environment, nextInquiryAt: { $lte: new Date() }, createdAt: { $gte: new Date(Date.now() - 30 * oneDay) },
      $or: accountMatches,
    })
      .sort({ nextInquiryAt: 1 }).limit(8).lean();
    for (const order of due) {
      try {
        await reconcile(order);
      } catch (error) {
        console.warn('Transactworld order verification deferred', { order: String(order._id), status: error.status ?? 500 });
      }
    }
  }

  async function receive(req, res, hosted) {
    const attempt = attemptId.parse(req.params.attempt);
    const fields = gateway.verifyCallback(req.body, attempt, hosted);
    const order = await Order.findOne({ environment, attempt, $or: accountMatches }).lean();
    if (!order) throw new HttpError(404, 'Payment order not found.');
    if (cents(fields.amount) !== order.amount || (hosted && fields.currency !== order.currency)) {
      throw new HttpError(409, 'The payment amount or currency does not match this order.');
    }
    const captureReported = hosted ? fields.status === 'capturesuccess' : fields.transactionStatus === 'Y';
    const linked = await Order.findOneAndUpdate({ ...selectAttempt(order), $or: paymentMatches(fields.paymentId) }, {
      $set: {
        gatewayPaymentId: fields.paymentId, gatewayStatus: hosted ? fields.status : fields.transactionStatus,
        ...(captureReported && { captureReportedAt: new Date() }), ...(automatic && { nextInquiryAt: new Date() }),
      },
    }, { new: true }).lean();
    if (!linked) throw new HttpError(409, 'This order is linked to a different payment.');
    if (captureReported && linked.state === 'abandoned') {
      await Order.updateOne({ ...selectAttempt(linked), state: 'abandoned' }, { $set: { state: 'open' } });
    }
    try {
      if (automatic) await reconcile(linked);
      else if (hosted ? finalFailure.test(fields.status) : fields.transactionStatus === 'N') {
        await Order.updateOne({ ...selectAttempt(linked), state: { $in: ['open', 'abandoned'] }, captureReportedAt: { $exists: false } }, {
          $set: { state: 'failed' },
        });
      }
    } catch (error) {
      if (!hosted || error.status !== 503) throw error;
    }
    res.set('Cache-Control', 'no-store');
    if (hosted) return res.redirect(303, new URL('/payment/confirmation/' + order._id, config.PUBLIC_URL).href);
    res.json({ received: true });
  }

  const parsers = [urlencoded({ extended: false, limit: '32kb', parameterLimit: 100 }), json({ limit: '32kb' })];
  callbacks.post('/notify/:attempt', parsers, (req, res) => receive(req, res, false));
  callbacks.post('/return/:attempt', parsers, (req, res) => receive(req, res, true));
  callbacks.get('/return/:attempt', async (req, res) => {
    const order = await Order.findOne({ environment, attempt: attemptId.parse(req.params.attempt) }).select('_id').lean();
    if (!order) throw new HttpError(404, 'Payment order not found.');
    res.set('Cache-Control', 'no-store');
    res.redirect(303, new URL('/payment/confirmation/' + order._id, config.PUBLIC_URL).href);
  });

  router.use(requireUser);
  router.get('/orders/:id', async (req, res) => {
    const order = await Order.findOne({ environment, _id: id(req.params.id), user: req.user._id }).lean();
    if (!order) throw new HttpError(404, 'Order not found.');
    const state = await purchaseState(order, referenceFor(order));
    ok(res, { state, kind: order.kind, title: order.title, retryPath: purchaseKinds[order.kind].back + order.itemSlug,
      ...(automatic ? {} : { manualReview: true }) });
  });

  if (!automatic) router.post('/orders/:id/review', permit('admin'), async (req, res) => {
    const review = input(reviewInput, req);
    const order = await Order.findOne({ _id: id(req.params.id), environment, attempt: review.reference, $or: accountMatches }).lean();
    if (!order) throw new HttpError(404, 'Payment order not found.');
    if (order.currency !== review.currency || order.amount !== review.amount) {
      throw new HttpError(409, 'The gateway amount or currency does not match this order.');
    }
    const match = selectAttempt(order);
    const now = new Date();
    const accepted = await Order.findOneAndUpdate({ ...match, state: { $in: ['open', 'abandoned'] }, $or: paymentMatches(review.paymentId) }, {
      $set: { state: 'paid', paidAt: now, gatewayPaymentId: review.paymentId, gatewayAccount, reviewedBy: req.user._id, reviewedAt: now },
      $unset: { nextInquiryAt: 1 },
    }, { new: true }).lean() ?? await Order.findOne({
      ...match, state: { $in: ['paid', 'duplicate'] }, gatewayPaymentId: review.paymentId, reviewedAt: { $exists: true },
    }).lean();
    if (!accepted) throw new HttpError(409, 'This checkout can no longer be confirmed with that payment ID.');
    const state = accepted.state === 'duplicate' ? 'duplicate' : await fulfil(accepted);
    if (state === 'refunded') throw new HttpError(409, 'The payment has been refunded.');
    ok(res, { state });
  });

  if (!automatic) router.post('/orders/:id/close-unpaid', permit('admin'), async (req, res) => {
    const { reference } = input(closeInput, req);
    const order = await Order.findOneAndUpdate({
      _id: id(req.params.id), environment, attempt: reference, $or: accountMatches,
      state: 'open', gatewayPaymentId: { $exists: false },
    }, {
      $set: { state: 'failed' },
      $unset: { nextInquiryAt: 1 },
      $push: { closedAttempts: { reference, reviewedBy: req.user._id, reviewedAt: new Date() } },
    }, { new: true }).lean();
    if (!order) throw new HttpError(409, 'This attempt can no longer be closed as unpaid. Check the payment status.');
    ok(res, { state: 'failed' });
  });

  router.post('/:kind/:slug', async (req, res) => {
    const kind = z.enum(['course', 'report']).parse(req.params.kind);
    const { currency, expectedAmount } = input(checkoutPriceInput, req);
    const { field, find } = purchaseKinds[kind];
    const item = await find(req.params.slug);
    const scope = { user: req.user._id, kind, item: item._id };
    const gatewayScope = { ...scope, environment };
    if (await ownsPurchase(kind, { user: scope.user, [field]: item._id })) return ok(res, { owned: true });
    const { price } = quote(item, currency);
    if (expectedAmount !== undefined && expectedAmount !== price) throw new HttpError(409, 'The price changed. Refresh to review the new total.');
    if (price <= 0) throw new HttpError(409, 'This item does not have a checkout price.');
    if (await CheckoutOrder.exists({ ...scope, state: { $in: ['open', 'paid'] }, sessionId: { $exists: true } })) {
      throw new HttpError(409, 'Contact support about your previous checkout for this item.');
    }

    // An abandoned form has no effect on a later checkout. Hold retries for payments already reported or captured.
    const reported = await Order.findOne({ ...gatewayScope, $or: [
      { state: { $in: ['paid', 'refunded'] } },
      { state: { $in: ['open', 'abandoned'] }, captureReportedAt: { $exists: true } },
      { state: 'open', gatewayPaymentId: { $exists: true }, gatewayStatus: { $exists: false } },
    ] }).sort({ createdAt: -1 }).lean();
    if (reported?.state === 'refunded') throw new HttpError(409, 'Contact support to repurchase a refunded item.');
    if (reported) return ok(res, { orderId: reported._id, pending: true });

    const snapshot = {
      attempt: randomBytes(32).toString('hex'), amount: price, currency, title: item.title, itemSlug: item.slug,
      gatewayAccount, ...(automatic && { nextInquiryAt: new Date(Date.now() + oneMinute) }),
    };
    const form = gateway.checkout(snapshot, req.ip || req.socket.remoteAddress);
    if (automatic) await gateway.authenticate();
    const order = await Order.create({ ...gatewayScope, ...snapshot });
    await Order.updateMany({
      ...gatewayScope, _id: { $lt: order._id }, state: 'open', captureReportedAt: { $exists: false },
      $and: [
        { $or: accountMatches },
        { $or: [{ gatewayPaymentId: { $exists: false } }, { gatewayStatus: { $exists: true } }] },
      ],
    }, { $set: { state: 'abandoned' } });
    ok(res, form, 201);
  });
  return { router, callbacks, reconcileDue: automatic ? reconcileDue : undefined };
}
