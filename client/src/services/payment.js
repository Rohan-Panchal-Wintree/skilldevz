import { post } from './api';

export async function openPayment(kind, slug, navigate, price) {
  const result = await post('/payments/' + kind + '/' + slug, price);
  if (result.url) {
    const url = new URL(result.url);
    if (url.origin !== 'https://checkout.stripe.com') throw new Error('The payment link could not be verified.');
    window.location.assign(url.href);
  } else if (result.orderId) {
    navigate('/payment/confirmation/' + result.orderId);
  } else if (!result.owned) {
    throw new Error('Checkout could not be opened. Try again shortly.');
  }
  return result;
}
