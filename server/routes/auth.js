import { Router } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { User } from '../models/index.js';
import { HttpError, input, ok, publicUser, requireUser } from '../middleware/http.js';
import { resetHash } from '../services/passwordRecovery.js';

const email = z.string().trim().email('Enter a valid email address.').max(254).transform(value => value.toLowerCase());
const name = z.string().trim().min(2, 'Enter your full name.').max(100);
const password = z.string().min(8, 'Use at least 8 characters.').refine(value => Buffer.byteLength(value) <= 72, 'Password is too long.');
const credentials = z.object({ email, password });
const register = credentials.extend({ name, confirmPassword: z.string() })
  .refine(value => value.password === value.confirmPassword, 'The passwords must match.');

export function authRoutes(session, chat, recover, production = false) {
  const router = Router();
  router.post('/register', async (req, res) => {
    const fields = input(register, req);
    const user = await User.create({ name: fields.name, email: fields.email, passwordHash: await bcrypt.hash(fields.password, 12) });
    session.set(res, user);
    ok(res, publicUser(user), 201);
  });
  router.post('/login', async (req, res) => {
    const fields = input(credentials, req);
    const user = await User.findOne({ email: fields.email }).select('+passwordHash +sessionVersion');
    const hash = user?.passwordHash ?? '$2b$12$xKZP/L3NZzqAXbRK6ga1HeU12Ps4YP.XkDnxPhLdDKoG/B51iSLdq';
    if (!await bcrypt.compare(fields.password, hash) || !user) throw new HttpError(401, 'Email or password is incorrect.');
    session.set(res, user);
    ok(res, publicUser(user));
  });
  router.get('/me', (req, res) => ok(res, req.user ? publicUser(req.user) : null));
  router.post('/forgot-password', (req, res) => {
    const fields = input(z.object({ email }), req);
    if (!recover) {
      return ok(res, { message: production ? 'Password recovery is currently unavailable. Contact support for help.' :
        'This demo does not send reset emails. You can register a new account or sign in with the demo account listed in the project README.' });
    }
    void recover(fields.email).catch(error => console.error('Password recovery delivery failed', error.code ?? error.name));
    ok(res, { message: 'If the address is associated with an account, you’ll get an email with reset instructions.' });
  });
  router.post('/reset-password', async (req, res) => {
    if (!recover) throw new HttpError(503, 'Password recovery is unavailable.');
    const fields = input(z.object({ token: z.string().regex(/^[a-f\d]{64}$/, 'This reset link is invalid.'), password, confirmPassword: z.string() })
      .refine(value => value.password === value.confirmPassword, 'The passwords must match.'), req);
    const filter = { resetTokenHash: resetHash(fields.token), resetExpiresAt: { $gt: new Date() } };
    if (!await User.exists(filter)) throw new HttpError(400, 'This reset link is invalid or expired.');
    const passwordHash = await bcrypt.hash(fields.password, 12);
    const user = await User.findOneAndUpdate({ ...filter, resetExpiresAt: { $gt: new Date() } }, {
      $set: { passwordHash }, $inc: { sessionVersion: 1 }, $unset: { resetTokenHash: 1, resetExpiresAt: 1, resetRequestedAt: 1 },
    }).select('_id').lean();
    if (!user) throw new HttpError(400, 'This reset link is invalid or expired.');
    chat.disconnectUser(String(user._id));
    session.clear(res);
    ok(res, { changed: true });
  });
  router.post('/logout', async (req, res) => {
    if (req.user) {
      await User.updateOne({ _id: req.user._id }, { $inc: { sessionVersion: 1 } });
      chat.disconnectUser(String(req.user._id));
    }
    session.clear(res);
    ok(res, { signedOut: true });
  });
  router.patch('/profile', requireUser, async (req, res) => {
    req.user.name = input(z.object({ name }), req).name;
    await req.user.save();
    ok(res, publicUser(req.user));
  });
  return router;
}

