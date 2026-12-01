import { DemoTransaction, Enrollment, ReportTransaction } from '../models/index.js';
import { findCourse } from './curriculum.js';
import { grantCourse } from '../routes/courses.js';
import { publishedReport } from '../routes/reports.js';
import { HttpError } from '../middleware/http.js';

export const purchaseKinds = {
  course: { find: findCourse, Model: DemoTransaction, field: 'course', back: '/checkout/' },
  report: { find: publishedReport, Model: ReportTransaction, field: 'report', back: '/business-reports/' },
};

export async function ownsPurchase(kind, scope) {
  if (kind === 'course') {
    const enrollment = await Enrollment.findOne(scope).select('status').lean();
    if (enrollment?.status === 'revoked') throw new HttpError(409, 'Contact support about enrollment access.');
    return enrollment?.status === 'active';
  }
  return Boolean(await ReportTransaction.exists({ ...scope, status: 'paid' }));
}

function transactionKey(order, reference) {
  return {
    user: order.user, [purchaseKinds[order.kind].field]: order.item, requestId: order.attempt, reference,
  };
}

export async function grantPurchase(order, reference) {
  const { Model } = purchaseKinds[order.kind];
  const match = transactionKey(order, reference);
  let transaction;
  try {
    transaction = await Model.findOneAndUpdate(match, { $setOnInsert: {
      status: 'paid', amount: order.amount, currency: order.currency,
    } }, { upsert: true, new: true, runValidators: true }).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    transaction = await Model.findOne(match).lean();
    if (!transaction) throw error;
  }
  if (order.kind === 'course' && transaction.status === 'paid') {
    await grantCourse({ user: order.user, course: order.item }, transaction);
  }
}

export async function revokePurchase(order, reference) {
  await purchaseKinds[order.kind].Model.updateOne(transactionKey(order, reference), { $set: { status: 'refunded' } });
  if (order.kind === 'course') {
    await Enrollment.updateOne({ user: order.user, course: order.item, transactionReference: reference }, {
      $set: { status: 'revoked' },
    });
  }
}

export async function purchaseState(order, reference) {
  if (['abandoned', 'duplicate', 'refunded', 'failed'].includes(order.state)) return order.state;
  const transaction = await purchaseKinds[order.kind].Model.exists({ ...transactionKey(order, reference), status: 'paid' });
  if (!transaction) return 'pending';
  const enrolled = order.kind !== 'course' || Boolean(await Enrollment.exists({
    user: order.user, course: order.item, status: 'active', paymentStatus: 'paid',
  }));
  return enrolled ? 'paid' : 'pending';
}
