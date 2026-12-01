import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { authRoutes } from './routes/auth.js';
import { courses, checkout } from './routes/courses.js';
import { reports } from './routes/reports.js';
import { learningRoutes } from './routes/learning.js';
import { certificateRoutes, examRoutes } from './routes/exams.js';
import { chatRoutes } from './routes/chat.js';
import { admin, resources } from './routes/admin.js';
import { execution } from './services/execution.js';
import { errorHandler, HttpError, ok, requireUser, sessions } from './middleware/http.js';
import { createChat } from './sockets/chat.js';
import { stripeCheckout } from './services/stripeCheckout.js';
import { transactworldCheckout } from './services/transactworldCheckout.js';
import { passwordRecovery } from './services/passwordRecovery.js';

const limit = (maximum, windowMs) => rateLimit({
  limit: maximum, windowMs, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: { message: 'Too many requests. Try again in a moment.' } },
});

export function createApp(config, integrations = {}) {
  const app = express();
  const server = createServer(app);
  const session = sessions(config);
  const chat = createChat(server, session, config);
  const runner = execution(config);
  const production = config.NODE_ENV === 'production';
  const payment = config.PAYMENT_MODE ?? (config.NODE_ENV === 'test' ? 'demo' : 'disabled');
  const stripe = payment === 'stripe' ? stripeCheckout(config, integrations.stripe) : null;
  const transactworld = payment === 'transactworld' && config.TW_READY
    ? transactworldCheckout(config, integrations.gatewayFetch) : null;
  const billing = stripe || transactworld;
  const recover = passwordRecovery(config, integrations.sendMail);
  app.disable('x-powered-by');
  if (config.TRUST_PROXY_HOPS) app.set('trust proxy', config.TRUST_PROXY_HOPS);
  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'same-site' },
    contentSecurityPolicy: {
      directives: { 'style-src': ["'self'", "'unsafe-inline'"], 'img-src': ["'self'", 'data:', 'blob:'],
        ...(transactworld && { 'form-action': ["'self'", config.TW_GATEWAY_ORIGIN] }),
        'upgrade-insecure-requests': production ? [] : null },
    },
    strictTransportSecurity: production ? undefined : false,
  }));
  app.get('/health/live', (_req, res) => res.set('Cache-Control', 'no-store').json({ status: 'alive' }));
  app.get('/health/ready', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      if (mongoose.connection.readyState !== 1) return res.status(503).json({ status: 'unavailable' });
      await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 1500 });
      return res.json({ status: 'ready' });
    } catch {
      return res.status(503).json({ status: 'unavailable' });
    }
  });
  if (stripe) app.use('/api/payments/webhook', stripe.webhook);
  if (transactworld) app.use('/api/payments/transactworld', limit(300, 60000), transactworld.callbacks);
  const api = express.Router();
  api.use(cors({ origin: config.CLIENT_ORIGIN, credentials: true }));
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.headers.origin;
    const sameOrigin = origin === config.CLIENT_ORIGIN || origin === new URL(config.PUBLIC_URL).origin;
    if (origin && !sameOrigin) return next(new HttpError(403, 'This request origin is not permitted.'));
    next();
  });
  api.use(express.json({ limit: '120kb' }), cookieParser(), limit(400, 60000), session.optional);
  api.get('/health', (_req, res) => ok(res, { status: 'ok', execution: runner.mode }));
  api.get('/settings', (_req, res) => ok(res, {
    payment, production, supportEmail: config.SUPPORT_EMAIL ?? null,
    ...(payment === 'transactworld' && {
      paymentAvailable: config.TW_READY,
      paymentUnavailable: config.TW_UNAVAILABLE_REASON,
      paymentVerification: config.TW_INQUIRY_ENABLED ? 'automatic' : 'manual',
      paymentTitle: config.TW_TITLE,
      paymentDescription: config.TW_DESCRIPTION,
    }),
  }));
  api.use(['/auth/login', '/auth/register', '/auth/forgot-password', '/auth/reset-password'], limit(20, 900000));
  api.use('/auth', authRoutes(session, chat, recover, production));
  api.use('/courses', courses);
  api.use('/reports', reports);
  if (config.NODE_ENV === 'test' && payment === 'demo') api.use('/checkout', limit(20, 60000), checkout);
  if (payment === 'transactworld' && !config.TW_READY) {
    api.post('/payments/:kind/:slug', requireUser, () => {
      throw new HttpError(503, config.TW_UNAVAILABLE_REASON);
    });
  }
  if (billing) {
    api.post('/payments/:kind/:slug', limit(20, 60000));
    api.use('/payments', billing.router);
  }
  api.use(/^\/learning\/[^/]+\/items\/[^/]+\/(run|submit)$/, limit(35, 60000));
  api.use('/learning', learningRoutes(runner));
  api.use('/quizzes', examRoutes(config));
  api.use('/certificates', certificateRoutes(config));
  api.use('/chat', chatRoutes(chat));
  api.use('/admin', admin);
  api.use('/resources', resources);
  api.use((_req, _res, next) => next(new HttpError(404, 'API route not found.')));
  app.use('/api', api);
  const dist = fileURLToPath(new URL('../client/dist/', import.meta.url));
  if (existsSync(dist + 'index.html')) {
    if (production) {
      app.use('/assets', express.static(dist + 'assets', { immutable: true, maxAge: '1y' }), (_req, res) => res.sendStatus(404));
    }
    app.use(express.static(dist, { setHeaders: res => res.set('Cache-Control', 'no-cache') }));
    app.get('/{*spa}', (_req, res) => res.sendFile(dist + 'index.html', {
      cacheControl: false, headers: { 'Cache-Control': 'no-cache' },
    }));
  }
  app.use(errorHandler);
  return { app, server, closeChat: chat.close, reconcilePayments: transactworld?.reconcileDue };
}
