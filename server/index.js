import { existsSync } from 'node:fs';
import { connectDatabase, disconnectDatabase, startApi, startupMessage, stopApi } from './runtime.js';

process.env.NODE_ENV ??= 'production';
const { loadConfig } = await import('./config/env.js');
let app;
const shutdown = Promise.withResolvers();
process.once('SIGINT', shutdown.resolve);
process.once('SIGTERM', shutdown.resolve);
try {
  const config = loadConfig();
  if (!existsSync(new URL('../client/dist/index.html', import.meta.url))) {
    throw new Error('Build the client with npm run build before starting the server.');
  }
  await connectDatabase(config);
  app = await startApi(config, config.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
  console.log('SkillDevz API listening on port ' + config.PORT);
  await shutdown.promise;
} catch (error) {
  console.error('SkillDevz could not start. ' + startupMessage(error));
  process.exitCode = 1;
} finally {
  if (app) await stopApi(app);
  await disconnectDatabase();
}
