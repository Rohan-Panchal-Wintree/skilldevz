import { post } from './api';

const transactworldOrigins = ['https://secure.transactworld.com', 'https://sandbox.transactworld.com', 'https://secure.gozappay.com'];
export const paymentNames = { stripe: 'Stripe', transactworld: 'Transactworld' };

export async function openPayment(kind, slug, navigate, price) {
  const result = await post('/payments/' + kind + '/' + slug, price);
  if (result.forwardUrl && result.paymentData) {
    const url = new URL(result.forwardUrl);
    if (!transactworldOrigins.includes(url.origin) || url.pathname !== '/transaction/Checkout' ||
      url.href !== url.origin + url.pathname) throw new Error('The payment link could not be verified.');
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = url.href;
    form.hidden = true;
    for (const [name, value] of Object.entries(result.paymentData)) {
      const field = document.createElement('input');
      field.type = 'hidden';
      field.name = name;
      field.value = value;
      form.appendChild(field);
    }
    document.body.appendChild(form);
    form.submit();
  } else if (result.url) {
    const url = new URL(result.url);
    if (url.origin !== 'https://checkout.stripe.com') throw new Error('The payment link could not be verified.');
    window.location.assign(url.href);
  } else if (result.orderId) {
    if (!result.pending) navigate('/payment/confirmation/' + result.orderId);
  } else if (!result.owned) {
    throw new Error('Checkout could not be opened. Try again shortly.');
  }
  return result;
}
