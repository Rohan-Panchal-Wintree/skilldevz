# SkillDevz

SkillDevz is a MERN learning platform with ten courses, EUR, AED and USD pricing, a business report store, mentor chat, and certificates.

## Run locally

Install **Node.js 22.12 or newer** with npm. From the project root, run:

~~~sh
npm ci
npm run dev
~~~

Open [http://localhost:5173](http://localhost:5173). One command runs Vite and Express together. The API uses port 4000 by default. Press **Ctrl+C** in that terminal to stop both. Vite reloads frontend changes. Restart the command after backend or environment changes.

- **Use your configured MongoDB:** put its URI and a private JWT secret of at least 32 characters in **server/.env**. For an empty database, run **npm run seed** once before starting development.
- **Use the local database:** leave MONGODB_URI blank or omit server/.env. The first start may download a MongoDB binary. The app seeds the catalog and demo accounts and stores data in **.local/mongo**.

| Demo account | Email | Password |
| --- | --- | --- |
| Student | student@skillpath.demo | SkillPathStudent!2026 |
| Admin and mentor | mentor@skillpath.demo | SkillPathMentor!2026 |

Use **Admin → Courses → Edit prices** to set separate EUR, AED and USD prices. The initial USD amounts use the same numeric values as the EUR price list. Checkout displays **Payment coming soon** while payments are disabled.

Set `TEST_STUDENT_PASSWORD` in **server/.env** and run `npm run seed` to provision **test@skilldevz.com** in a configured development database. With the bundled local database, `npm run dev` provisions the account when the variable is present. The test student's dashboard includes Python Programming and Business Analytics Essentials.

If the launcher reports a port in use, stop the older process on that port before retrying. To use a different API port, set **PORT** in server/.env. Vite uses the configured port automatically.

## Deploy to production

### Render free tier

1. Push the project to a Git repository connected to Render. In Render, choose **New → Blueprint** and select that repository. The included **render.yaml** creates one free Node web service that serves both the frontend and API. [Render Blueprints](https://render.com/docs/infrastructure-as-code)
2. Enter a production MongoDB Atlas connection string for `MONGODB_URI` when prompted. Render generates `JWT_SECRET`. Add the service region's outbound IP ranges to the Atlas project's network access list. The build seeds missing catalog records, and the service checks MongoDB readiness at `/health/ready`. [Render outbound IP ranges](https://render.com/docs/outbound-ip-addresses) · [Atlas IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/)
3. Open the generated `.onrender.com` URL. To use your domain, add it under **Settings → Custom Domains**, apply the DNS records Render shows, and verify it. In the service's **Environment** tab, set `SKILLPATH_DOMAIN` to the custom hostname without `https://` and redeploy. [Render custom domains](https://render.com/docs/custom-domains)

A free service can take longer to respond after 15 minutes of inactivity. For a separate testing deployment, set `TEST_STUDENT_PASSWORD` in its Render environment before running a new build. [Render free-tier limits](https://render.com/docs/free)

### Transactworld checkout

Set these values in the web service's **Environment** tab on Render. For local development, use **server/.env**. For Docker, use **.env.production**. Keep merchant values on the server.

| Variable | Value |
| --- | --- |
| `PAYMENT_MODE` | `transactworld` to enable checkout |
| `TW_ENVIRONMENT` | `sandbox` for testing or `live` for your live merchant account |
| `TW_GATEWAY_ORIGIN` | For live GozapPay use `https://secure.gozappay.com`. Provide this origin or the checkout URL for the active environment |
| `TW_LIVE_URL` / `TW_TEST_URL` | Optional `/transaction/Checkout` URL on the selected gateway. Only the URL for the active environment is used |
| `TW_QUERY_URL` | Optional Inquiry URL on the same gateway origin. Leave blank to use the provider’s standard endpoint |
| `MEMBER_ID` and `WORKING_KEY` | Credentials for the selected Transactworld merchant account |
| `TW_TITLE` / `TW_DESCRIPTION` | Optional display text on course checkout |
| `TW_PARTNER_NAME`, `TW_STORE_LANGUAGE` | Hosted checkout partner name and language settings |
| `TW_PARTNER_ID` | Partner ID for optional GozapPay Inquiry authentication |
| `TW_TERMINAL_ID` | Optional terminal ID assigned by GozapPay to the SkillDevz merchant account. The hosted page branding comes from the gateway’s merchant or terminal configuration |
| `TW_MERCHANT_USERNAME` | Optional GozapPay merchant login name for automatic Inquiry token renewal. Use it with the matching `TW_PARTNER_ID` |
| `TW_LIVE_MODE_ACTIVATION` | Use `Y` for live checkout with a valid working key or `N` to pause live checkout |
| `TW_IP_ADDRESS` | Optional IP override for local sandbox testing. Live checkout uses the shopper’s request IP |
| `TW_PAYMENT_MODE` and `TW_PAYMENT_BRAND` | Use the values enabled for the merchant and checkout currency. The defaults are `CC` and `VISA`. GozapPay uses `MC` for Mastercard |
| `TW_CALLBACK_ORIGIN` | Optional public HTTPS origin for the API callbacks. Defaults to the site's configured public origin |
| `TW_AUTH_TOKEN` | Gateway-issued Inquiry token for a short test. With a valid token, leave `TW_MERCHANT_USERNAME` blank. GozapPay tokens expire after one hour |

The currency changer saves the shopper's selection and checkout sends that currency and its catalog price. Enable EUR, AED, and USD in your GozapPay account for all three currencies to be accepted.

GozapPay hosted checkout can use just `MEMBER_ID` and `WORKING_KEY` with the live gateway and callback URLs. With the optional Inquiry credentials omitted, paid orders stay pending until an administrator confirms the captured payment ID, amount, and currency from the gateway dashboard in **Admin → Transactworld orders → Review payment**.

GozapPay's hosted form routes by `paymentMode` and `paymentBrand` and includes `terminalid` when configured. If the gateway rejects the payment type and card combination, confirm the enabled route for the selected currency with GozapPay. A local checkout stays pending if its public callback URL cannot deliver the result to the local order. [GozapPay Standard Checkout specification](https://docs.gozappay.com/integration/standard-checkout-specifications.php)

Use a staging service and a separate MongoDB database for sandbox purchases. Verify a course and a report purchase there before enabling the live merchant account. For **skilldevz.com**, set `SKILLPATH_DOMAIN=skilldevz.com` in Render and keep any explicit `PUBLIC_URL` and `CLIENT_ORIGIN` set to `https://skilldevz.com`. A missing or placeholder working key keeps checkout unavailable. Run the app on a public HTTPS origin when testing live callbacks.

SkillDevz sends the per-attempt `/api/payments/transactworld/return/:reference` and `/api/payments/transactworld/notify/:reference` URLs with the checkout form. Keep those routes publicly reachable. **Continue to payment** submits a fresh reference when shoppers retry an unfinished checkout. Earlier references remain available for payment notifications. If GozapPay has reported a successful payment, checkout offers **View payment status** while SkillDevz verifies it. If two attempts are captured for the same purchase, SkillDevz grants access once and flags the additional payment for review. With Inquiry enabled, SkillDevz automatically checks capture, currency, and amount and reconciles refunds. Without Inquiry, review payments and refunds against the merchant dashboard. [GozapPay Backoffice Inquiry](https://docs.gozappay.com/integration/backoffice.php)

### Docker

#### Prerequisites

- A Linux host with Docker and Docker Compose
- A public hostname pointing to the host, with ports 80 and 443 reachable
- A production MongoDB database and a separate random JWT secret

Copy the single template **server/.env.example** to **.env.production at the repository root** if it is missing. Set **SKILLPATH_DOMAIN** to your hostname without the scheme, plus **MONGODB_URI** and **JWT_SECRET**. Keep this private file on your deployment host. A production file already in use should be updated in place.

~~~sh
docker compose --env-file .env.production up -d --build
docker compose --env-file .env.production exec app node server/seeders/index.js
~~~

Caddy serves the site over HTTPS, and Express serves both the compiled frontend and the API. The seed command adds missing catalog records and preserves edits. Run it on the first deploy and when an update adds catalog data. The production seeder skips demo accounts.

#### Enable optional services

- **Admin and password reset:** set **SMTP_URL** and **MAIL_FROM**. Then run the command below using the administrator's email.
- **Optional Stripe checkout:** set **PAYMENT_MODE=stripe**, **STRIPE_SECRET_KEY**, and **STRIPE_WEBHOOK_SECRET**. Register **checkout.session.completed**, **checkout.session.async_payment_succeeded**, and **charge.refunded** at **https://YOUR_HOST/api/payments/webhook**. [Stripe Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment)
- **Python execution:** set **JUDGE0_URL** and **JUDGE0_PYTHON_ID** for an isolated HTTPS Judge0 instance. Set **JUDGE0_AUTH_TOKEN** if needed. Configure the runner's network, filesystem, and resource limits. [Judge0 submission API](https://github.com/judge0/judge0/blob/master/docs/api/submissions/create_a_submission.md)

~~~sh
docker compose --env-file .env.production exec app node server/scripts/bootstrap-admin.js admin@example.com
~~~

For a managed Node host, inject the production settings through the host, run **npm ci** and **npm run build**, then start with **npm start**. Set **NODE_ENV=production** before a production **npm run seed**. Use the same public HTTPS origin for the API and frontend, and set **TRUST_PROXY_HOPS** to match your proxy. The included Docker setup uses one proxy and one app replica for Socket.IO presence.

Monitor **/health/live** and **/health/ready**, back up MongoDB, and verify Stripe webhook and email delivery when those services are enabled.

## Verify changes

Run **npm test** for the catalog, checkout, learning progression, certificates, chat, and production integration checks. Run **npm run build** to validate the production frontend.
