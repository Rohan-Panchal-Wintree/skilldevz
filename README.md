# SkillDevz

SkillDevz is a MERN learning platform with ten courses, EUR and AED pricing, a business report store, mentor chat, and certificates.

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

Use **Admin → Courses → Edit prices** to set separate EUR and AED prices. Checkout displays **Payment coming soon** while payments are disabled.

Set `TEST_STUDENT_PASSWORD` in **server/.env** and run `npm run seed` to provision **test@skilldevz.com** in a configured development database. With the bundled local database, `npm run dev` provisions the account when the variable is present. The test student's dashboard includes Python Programming and Business Analytics Essentials.

If the launcher reports a port in use, stop the older process on that port before retrying. To use a different API port, set **PORT** in server/.env. Vite uses the configured port automatically.

## Deploy to production

### Render free tier

1. Push the project to a Git repository connected to Render. In Render, choose **New → Blueprint** and select that repository. The included **render.yaml** creates one free Node web service that serves both the frontend and API. [Render Blueprints](https://render.com/docs/infrastructure-as-code)
2. Enter a production MongoDB Atlas connection string for `MONGODB_URI` when prompted. Render generates `JWT_SECRET`. Add the service region's outbound IP ranges to the Atlas project's network access list. The build seeds missing catalog records, and the service checks MongoDB readiness at `/health/ready`. [Render outbound IP ranges](https://render.com/docs/outbound-ip-addresses) · [Atlas IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/)
3. Open the generated `.onrender.com` URL. To use your domain, add it under **Settings → Custom Domains**, apply the DNS records Render shows, and verify it. In the service's **Environment** tab, set `SKILLPATH_DOMAIN` to the custom hostname without `https://` and redeploy. [Render custom domains](https://render.com/docs/custom-domains)

A free service can take longer to respond after 15 minutes of inactivity. For a separate testing deployment, set `TEST_STUDENT_PASSWORD` in its Render environment before running a new build. [Render free-tier limits](https://render.com/docs/free)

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
- **Payments:** set **PAYMENT_MODE=stripe**, **STRIPE_SECRET_KEY**, and **STRIPE_WEBHOOK_SECRET**. Register **checkout.session.completed**, **checkout.session.async_payment_succeeded**, and **charge.refunded** at **https://YOUR_HOST/api/payments/webhook**. Complete a staging purchase and refund before enabling live sales. [Stripe Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment)
- **Python execution:** set **JUDGE0_URL** and **JUDGE0_PYTHON_ID** for an isolated HTTPS Judge0 instance. Set **JUDGE0_AUTH_TOKEN** if needed. Configure the runner's network, filesystem, and resource limits. [Judge0 submission API](https://github.com/judge0/judge0/blob/master/docs/api/submissions/create_a_submission.md)

~~~sh
docker compose --env-file .env.production exec app node server/scripts/bootstrap-admin.js admin@example.com
~~~

For a managed Node host, inject the production settings through the host, run **npm ci** and **npm run build**, then start with **npm start**. Set **NODE_ENV=production** before a production **npm run seed**. Use the same public HTTPS origin for the API and frontend, and set **TRUST_PROXY_HOPS** to match your proxy. The included Docker setup uses one proxy and one app replica for Socket.IO presence.

Monitor **/health/live** and **/health/ready**, back up MongoDB, and verify Stripe webhook and email delivery when those services are enabled.

## Verify changes

Run **npm test** for the catalog, checkout, learning progression, certificates, chat, and production integration checks. Run **npm run build** to validate the production frontend.
