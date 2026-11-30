import { createHash, randomBytes } from 'node:crypto';
import nodemailer from 'nodemailer';
import { User } from '../models/index.js';

export const resetHash = token => createHash('sha256').update(token).digest('hex');

export function passwordRecovery(config, deliver) {
  if (!deliver && !config.SMTP_URL) return null;
  if (!deliver) {
    const url = new URL(config.SMTP_URL);
    const secure = url.protocol === 'smtps:';
    const transport = nodemailer.createTransport({
      host: url.hostname, port: Number(url.port || (secure ? 465 : 587)), secure, requireTLS: !secure,
      auth: url.username ? { user: decodeURIComponent(url.username), pass: decodeURIComponent(url.password) } : undefined,
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 12000,
    }, { from: config.MAIL_FROM });
    deliver = message => transport.sendMail(message);
  }
  return async email => {
    const token = randomBytes(32).toString('hex');
    const now = Date.now();
    const user = await User.findOneAndUpdate({ email, $or: [
      { resetRequestedAt: { $exists: false } }, { resetRequestedAt: { $lte: new Date(now - 60000) } },
    ] }, { $set: {
      resetTokenHash: resetHash(token), resetExpiresAt: new Date(now + 30 * 60000), resetRequestedAt: new Date(now),
    } }).select('_id').lean();
    if (!user) return false;
    const url = new URL('/reset-password', config.PUBLIC_URL);
    url.hash = token;
    try {
      await deliver({
        to: email, subject: 'Reset your SkillDevz password',
        text: 'Use this link within 30 minutes to reset your password:\n\n' + url.href +
          '\n\nIf you did not request a reset, you can ignore this email.',
      });
    } catch (error) {
      await User.updateOne({ _id: user._id, resetTokenHash: resetHash(token) }, {
        $unset: { resetTokenHash: 1, resetExpiresAt: 1, resetRequestedAt: 1 },
      });
      throw error;
    }
    return true;
  };
}
