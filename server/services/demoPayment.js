import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { HttpError } from '../middleware/http.js';
import { checkoutPriceInput } from './pricing.js';

export const demoPaymentInput = checkoutPriceInput.extend({
  scenario: z.enum(['success', 'failure']), requestId: z.string().uuid(),
}).strict();

export async function recordDemoPayment(Model, scope, { scenario, requestId }, { price, currency }) {
  const transactionKey = { ...scope, requestId };
  const existing = await Model.findOne(transactionKey).lean();
  if (existing) return existing;

  const status = scenario === 'success' ? 'paid' : 'failed';
  const match = status === 'paid' ? { ...scope, status } : transactionKey;
  try {
    return await Model.findOneAndUpdate(match, { $setOnInsert: {
      requestId, status, reference: 'DEMO-' + randomUUID(), amount: price, currency,
    } }, { new: true, upsert: true, runValidators: true }).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    const transaction = await Model.findOne(transactionKey).lean() ?? await Model.findOne(match).lean();
    if (!transaction) throw error;
    return transaction;
  }
}

export function requireApprovedPayment(transaction) {
  if (transaction.status === 'failed') {
    throw new HttpError(402, 'The demo payment was declined. Select Approved demo card and try again.');
  }
  return transaction;
}
