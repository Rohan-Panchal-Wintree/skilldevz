import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { z } from 'zod';
import { loadConfig } from '../config/env.js';
import { User } from '../models/index.js';
import { passwordRecovery } from '../services/passwordRecovery.js';

const target = z.string().trim().email().max(254).transform(email => email.toLowerCase()).safeParse(process.argv[2]);
if (!target.success) throw new Error('Usage: node server/scripts/bootstrap-admin.js admin@example.com');
const config = loadConfig();
const recover = passwordRecovery(config);
if (!recover) throw new Error('Set up SMTP before creating the first admin account.');

await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
try {
  await User.init();
  const current = await User.findOne({ email: target.data }).select('role').lean();
  if (current && current.role !== 'admin') throw new Error('This address is already registered to a non-admin user.');
  if (!current) {
    await User.create({
      name: 'SkillDevz Administrator', email: target.data, role: 'admin',
      passwordHash: await bcrypt.hash(randomBytes(32).toString('hex'), 12),
    });
  }
  const sent = await recover(target.data);
  console.log(sent ? 'Admin account is ready. Check the mailbox for the password setup link.' :
    'A setup link was recently requested. Check the mailbox or retry in one minute.');
} finally {
  await mongoose.disconnect();
}
