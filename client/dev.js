import { randomBytes } from 'node:crypto';
import { createServer as createPortProbe } from 'node:net';
import { fileURLToPath } from 'node:url';
import { createServer as createVite } from 'vite';
import { loadConfig } from '../server/config/env.js';
import { connectDatabase, disconnectDatabase, listen, startApi, startupMessage, stopApi } from '../server/runtime.js';

const apiHost = '127.0.0.1';
const clientHost = 'localhost';
const clientPort = 5173;
const origin = 'http://' + clientHost + ':' + clientPort;
const port = Number(process.env.PORT || 4000);
let api, vite, database;
let stopping = false;
const shutdown = Promise.withResolvers();

function requestStop() {
  stopping = true;
  shutdown.resolve();
}
process.once('SIGINT', requestStop);
process.once('SIGTERM', requestStop);

async function checkPort(host, port) {
  const probe = createPortProbe();
  await listen(probe, { host, port });
  await new Promise(resolve => probe.close(resolve));
}

async function start() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Use npm start for production. Clear NODE_ENV=production before running npm run dev.');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535 || port === clientPort) {
    throw new Error('Set PORT to a valid API port other than ' + clientPort + '.');
  }
  await checkPort(apiHost, port);
  await checkPort(clientHost, clientPort);
  if (stopping) return;

  const settings = { ...process.env, NODE_ENV: 'development', CLIENT_ORIGIN: origin, PUBLIC_URL: origin };
  if (!settings.MONGODB_URI?.trim() && !settings.MONGODB_URI_FILE) {
    const { startLocalDatabase } = await import('../server/scripts/localDatabase.js');
    database = await startLocalDatabase();
    settings.MONGODB_URI = database.uri;
    settings.JWT_SECRET ||= randomBytes(48).toString('hex');
  }
  const config = loadConfig(settings);
  await connectDatabase(config);
  await database?.seed();
  if (stopping) return;

  api = await startApi(config, apiHost);
  if (stopping) return;
  const backend = 'http://' + apiHost + ':' + config.PORT;
  vite = await createVite({
    root: fileURLToPath(new URL('.', import.meta.url)),
    clearScreen: false,
    server: {
      host: clientHost, port: clientPort, strictPort: true,
      proxy: { '/api': backend, '/socket.io': { target: backend, ws: true } },
    },
  });
  if (stopping) return;
  await vite.listen();
  console.log('SkillDevz is running at ' + origin + '. Press Ctrl+C to stop.');
}

try {
  await start();
  await shutdown.promise;
} catch (error) {
  console.error('SkillDevz could not start. ' + startupMessage(error));
  process.exitCode = 1;
} finally {
  const results = await Promise.allSettled([vite?.close(), api && stopApi(api)]);
  await disconnectDatabase();
  await database?.close();
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('SkillDevz shutdown failed. ' + startupMessage(result.reason));
      process.exitCode = 1;
    }
  }
}
