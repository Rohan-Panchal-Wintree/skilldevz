import { z } from 'zod';

const currencyInput = z.enum(['EUR', 'AED']);
export const coursePriceInput = z.object({
  EUR: z.number().int().min(1000, 'EUR price must be at least €10.').max(50000, 'EUR price must be €500 or less.'),
  AED: z.number().int().min(100).max(1000000),
});
export const checkoutPriceInput = z.object({
  currency: currencyInput.default('EUR'),
  expectedAmount: z.number().int().nonnegative().max(1000000).optional(),
});

function pricesFor(item) {
  if (item.prices?.EUR !== undefined && item.prices?.AED !== undefined) return item.prices;
  const amount = Math.max(0, Math.round(item.price ?? 0));
  // Transitional defaults for older custom items without a price book.
  const euro = item.currency === 'INR' ? Math.round(amount / 100) : amount;
  return { EUR: euro, AED: item.currency === 'AED' ? amount : euro * 4 };
}

export function catalogueItem(item) {
  const { price: previousAmount, currency: previousCurrency, ...rest } = item;
  return { ...rest, prices: pricesFor(item) };
}

export function quote(item, currency) {
  return { price: pricesFor(item)[currency], currency };
}
