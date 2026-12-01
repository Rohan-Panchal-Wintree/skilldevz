import { once } from 'node:events';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import * as models from './models/index.js';

export async function connectDatabase(config) {
  await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  await Promise.all(Object.values(models).map(Model => Model.init()));
  if (config.PAYMENT_MODE === 'transactworld') {
    try {
      // Previous deployments limited this collection to one attempt per purchase.
      await models.TransactworldOrder.collection.dropIndex('environment_1_user_1_kind_1_item_1');
    } catch (error) {
      if (error.code !== 27 && error.codeName !== 'IndexNotFound') throw error;
    }
  }
}

export function disconnectDatabase() {
  return mongoose.disconnect();
}

export function startupMessage(error) {
  if (error.name?.startsWith('Mongo')) {
    return 'Could not connect to MongoDB. Check the connection string, credentials, and network access.';
  }
  return error.message;
}

export async function listen(server, { host, port }) {
  try {
    await once(server.listen({ host, port }), 'listening');
  } catch (error) {
    if (error.code === 'EADDRINUSE') {
      throw new Error('Port ' + port + ' is already in use. Stop the existing process before starting another instance.');
    }
    throw error;
  }
}

export async function startApi(config, host) {
  const app = createApp(config);
  await listen(app.server, { host, port: config.PORT });
  if (app.reconcilePayments) {
    let running;
    const reconcile = () => {
      running ??= app.reconcilePayments().catch(() => {
        console.warn('Payment reconciliation could not run. It will retry.');
      }).finally(() => { running = undefined; });
    };
    const timer = setInterval(reconcile, 60000).unref();
    app.stopPaymentChecks = () => {
      clearInterval(timer);
      return running;
    };
    reconcile();
  }
  return app;
}

export async function stopApi({ server, closeChat, stopPaymentChecks }) {
  const paymentChecks = stopPaymentChecks?.();
  closeChat();
  const done = once(server, 'close');
  server.close();
  server.closeAllConnections();
  await Promise.all([done, paymentChecks]);
}
