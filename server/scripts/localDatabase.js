import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { seed } from '../seeders/index.js';

export async function startLocalDatabase() {
  const dbPath = process.env.SKILLPATH_DEMO_DB_PATH ?? fileURLToPath(new URL('../../.local/mongo/', import.meta.url));
  const downloadDir = process.env.MONGOMS_DOWNLOAD_DIR ??
    fileURLToPath(new URL('../../node_modules/.cache/mongodb-memory-server/', import.meta.url));
  await mkdir(dbPath, { recursive: true });
  const database = await MongoMemoryServer.create({
    binary: { downloadDir },
    instance: { dbPath, ip: '127.0.0.1', dbName: 'skillpath', storageEngine: 'wiredTiger' },
  });
  return {
    uri: database.getUri('skillpath'),
    seed: () => seed({
      studentPassword: process.env.DEMO_STUDENT_PASSWORD ?? 'SkillPathStudent!2026',
      mentorPassword: process.env.DEMO_MENTOR_PASSWORD ?? 'SkillPathMentor!2026',
      testStudentPassword: process.env.TEST_STUDENT_PASSWORD,
    }),
    close: () => database.stop({ doCleanup: false, force: false }),
  };
}
