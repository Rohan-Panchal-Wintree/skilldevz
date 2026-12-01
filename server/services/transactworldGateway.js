import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { HttpError } from '../middleware/http.js';
import { currencyInput } from './pricing.js';

const md5 = parts => createHash('md5').update(parts.join('|'), 'utf8').digest('hex');
const amount = z.string().regex(/^\d{1,8}\.\d{2}$/);
const paymentId = z.union([z.string(), z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)])
  .transform(String).pipe(z.string().regex(/^\d{1,32}$/));
const reference = z.string().regex(/^[a-f0-9]{64}$/);
const currency = z.string().toUpperCase().pipe(currencyInput);
const status = z.string().regex(/^[a-zA-Z0-9_]{1,64}$/);
const shortStatus = z.enum(['Y', 'N', 'P']);
const identity = z.object({ paymentId, merchantTransactionId: reference, amount });
const callback = identity.extend({ checksum: z.string().regex(/^[a-fA-F0-9]{32}$/) });
const notification = callback.extend({ transactionStatus: shortStatus });
const browserReturn = callback.extend({ currency, status });
const inquiry = identity.extend({
  currency, status, transactionStatus: shortStatus, refundamount: amount.optional(), chargebackamount: amount.optional(),
});
const transactionList = z.object({
  result: z.object({ code: z.literal('00029') }),
  transaction: z.array(z.object({
    systemPaymentId: paymentId, merchantTransactionId: reference, amount, currency,
    transactionStatus: status, captureamount: amount.optional(), refundamount: amount.optional(), chargebackamount: amount.optional(),
  })),
});
export const finalFailure = /^(?:preauthfailed|authfailed|capturefailed|declined|failed|cancelled|canceled|reversalsuccess|voidsuccess)$/i;
const authToken = z.string().max(8192).regex(/^[A-Za-z0-9._~+/-]+=*$/);

export function cents(decimal) {
  const [whole, fraction] = decimal.split('.');
  return Number(whole) * 100 + Number(fraction);
}

export function createTransactworldGateway(config, fetcher = fetch) {
  const { MEMBER_ID: memberId, WORKING_KEY: key, TW_GATEWAY_ORIGIN: origin, TW_CALLBACK_ORIGIN: callbackOrigin } = config;
  const gozapPay = origin === 'https://secure.gozappay.com';
  let token, expiresAt = 0, requestingToken;

  async function request(url, fields, token) {
    const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    if (token) headers.AuthToken = token;
    try {
      return await fetcher(url, {
        method: 'POST', headers, body: new URLSearchParams(fields), signal: AbortSignal.timeout(8000), redirect: 'error',
      });
    } catch {
      throw new HttpError(503, 'Payment verification is temporarily unavailable. Your order remains pending.');
    }
  }

  async function merchantToken() {
    if (config.TW_AUTH_TOKEN) {
      // The gateway validates the token. Read its expiry only to reject expired JWTs before checkout.
      const expiry = jwt.decode(config.TW_AUTH_TOKEN)?.exp;
      if (typeof expiry === 'number' && expiry <= Date.now() / 1000) {
        throw new HttpError(503, 'The configured gateway authentication token has expired.');
      }
      return config.TW_AUTH_TOKEN;
    }
    if (token && expiresAt > Date.now()) return token;
    requestingToken ??= (async () => {
      const account = config.TW_MERCHANT_USERNAME && config.TW_PARTNER_ID
        ? { 'authentication.partnerId': config.TW_PARTNER_ID, 'merchant.username': config.TW_MERCHANT_USERNAME }
        : { 'authentication.memberId': memberId };
      const response = await request(origin + '/transactionServices/REST/v1/authToken', { ...account, 'authentication.sKey': key });
      const data = response.ok ? await response.json().catch(() => null) : null;
      const parsed = authToken.safeParse(data?.AuthToken ?? data?.authToken);
      if (!parsed.success) throw new HttpError(503, 'The payment provider could not authenticate the merchant.');
      if (data.memberId != null && String(data.memberId) !== memberId) {
        throw new HttpError(503, 'The payment provider authenticated a different merchant account.');
      }
      token = parsed.data;
      expiresAt = Date.now() + 55 * 60000;
      return token;
    })().finally(() => { requestingToken = undefined; });
    return requestingToken;
  }

  async function verifyPayment(id, byMerchantReference = false) {
    const fields = {
      'authentication.memberId': memberId, 'authentication.checksum': md5([memberId, key, id]),
      paymentType: 'IN', idType: byMerchantReference ? 'MID' : 'PID',
      [byMerchantReference ? 'merchantTransactionId' : 'paymentId']: id,
    };
    const issued = await merchantToken();
    let response = await request(config.TW_QUERY_URL, fields, issued);
    if ([401, 403].includes(response.status)) {
      await response.body?.cancel().catch(() => {});
      if (config.TW_AUTH_TOKEN) throw new HttpError(503, 'The gateway rejected the configured authentication token.');
      if (token === issued) expiresAt = 0;
      response = await request(config.TW_QUERY_URL, fields, await merchantToken());
    }
    const data = response.ok ? await response.json().catch(() => null) : null;
    const parsed = inquiry.safeParse(data);
    if (parsed.success) return parsed.data;
    const list = transactionList.safeParse(data);
    if (list.success) {
      const transactions = list.data.transaction.filter(row =>
        (byMerchantReference ? row.merchantTransactionId : row.systemPaymentId) === id);
      if (transactions.length === 0 && byMerchantReference) return null;
      if (transactions.length === 1) {
        const row = transactions[0];
        const captured = row.transactionStatus === 'capturesuccess' &&
          (!row.captureamount || cents(row.captureamount) === cents(row.amount));
        return {
          paymentId: row.systemPaymentId, merchantTransactionId: row.merchantTransactionId,
          amount: row.amount, currency: row.currency, status: row.transactionStatus,
          transactionStatus: captured ? 'Y' : finalFailure.test(row.transactionStatus) ? 'N' : 'P',
          refundamount: row.refundamount, chargebackamount: row.chargebackamount,
        };
      }
    }
    throw new HttpError(503, 'The payment provider could not confirm the order.');
  }

  function checkout(order, shopperIp) {
    const localSandboxIp = config.NODE_ENV !== 'production' && config.TW_ENVIRONMENT === 'sandbox' && config.TW_IP_ADDRESS;
    const ip = (localSandboxIp || shopperIp)?.replace(/^::ffff:/, '');
    if (!isIP(ip)) throw new HttpError(400, 'A valid shopper IP address is required.');
    const total = (order.amount / 100).toFixed(2);
    const base = callbackOrigin + '/api/payments/transactworld';
    const merchantRedirectUrl = base + '/return/' + order.attempt;
    return {
      forwardUrl: config.TW_CHECKOUT_URL,
      paymentData: {
        memberId, totype: config.TW_PARTNER_NAME, language: config.TW_STORE_LANGUAGE,
        ...(!gozapPay && config.TW_PARTNER_ID && { partnerId: config.TW_PARTNER_ID }),
        ...(config.TW_TERMINAL_ID && { terminalid: config.TW_TERMINAL_ID }),
        amount: total, currency: order.currency, TMPL_AMOUNT: total, TMPL_CURRENCY: order.currency,
        paymentType: 'DB', paymentMode: config.TW_PAYMENT_MODE, paymentBrand: config.TW_PAYMENT_BRAND,
        ip, merchantTransactionId: order.attempt, merchantRedirectUrl,
        notificationUrl: base + '/notify/' + order.attempt, orderDescription: order.title,
        checksum: md5([memberId, config.TW_PARTNER_NAME, total, order.attempt, merchantRedirectUrl, key]),
      },
    };
  }

  function verifyCallback(body, attempt, hosted) {
    const fields = (hosted ? browserReturn : notification).parse(body);
    const signedStatus = hosted ? fields.status : fields.transactionStatus;
    const expected = md5([fields.paymentId, fields.merchantTransactionId, fields.amount, signedStatus, key]);
    if (fields.merchantTransactionId !== attempt ||
      !timingSafeEqual(Buffer.from(fields.checksum, 'hex'), Buffer.from(expected, 'hex'))) {
      throw new HttpError(400, 'Invalid payment gateway callback.');
    }
    return fields;
  }

  return { checkout, verifyCallback, verifyPayment, authenticate: merchantToken };
}
