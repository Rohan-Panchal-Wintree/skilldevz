import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { ZodError, z } from 'zod';
import { User } from '../models/index.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const ok = (res, data, status = 200) => res.status(status).json({ data });
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid record ID.');
export const slug = z.string().min(1).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const id = value => objectId.parse(value);
export const input = (schema, req) => schema.parse(req.body ?? {});
export const requireUser = (req, _res, next) => req.user ? next() : next(new HttpError(401, 'Sign in to continue.'));
export const permit = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.role) ? next() : next(new HttpError(403, 'You do not have access to this area.'));

export const publicUser = user => ({ id: String(user._id), name: user.name, email: user.email, role: user.role });

export function sessions(config) {
  const settings = { httpOnly: true, sameSite: 'lax', secure: config.NODE_ENV === 'production', path: '/' };
  const cookieName = config.NODE_ENV === 'production' ? '__Host-skillpath' : 'skillpath';
  async function lookup(token) {
    if (!token) return null;
    let payload;
    try {
      payload = jwt.verify(token, config.JWT_SECRET, {
        algorithms: ['HS256'], issuer: 'skillpath', audience: 'skillpath-web',
      });
    } catch {
      return null;
    }
    const user = await User.findById(payload.sub).select('+sessionVersion');
    return user?.sessionVersion === payload.version ? user : null;
  }
  return {
    cookieName, lookup,
    async optional(req, _res, next) {
      req.user = await lookup(req.cookies[cookieName]);
      next();
    },
    set(res, user) {
      const token = jwt.sign({ version: user.sessionVersion ?? 0 }, config.JWT_SECRET, {
        algorithm: 'HS256', subject: String(user._id), expiresIn: '7d', issuer: 'skillpath', audience: 'skillpath-web',
      });
      res.cookie(cookieName, token, { ...settings, maxAge: 604800000 });
    },
    clear(res) { res.clearCookie(cookieName, settings); },
  };
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof ZodError) return res.status(400).json({ error: { message: error.issues[0]?.message ?? 'Invalid input.' } });
  if (error.code === 11000) return res.status(409).json({ error: { message: 'A record with these details already exists.' } });
  if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) {
    return res.status(400).json({ error: { message: 'Some fields have invalid values.' } });
  }
  if (error.code?.startsWith?.('LIMIT_')) return res.status(400).json({ error: { message: 'The attachment exceeds the allowed upload limits.' } });
  const status = error.status ?? 500;
  if (status >= 500 && !(error instanceof HttpError)) {
    console.error('Request failed', { method: req.method, route: req.route?.path, name: error.name, code: error.code });
  }
  return res.status(status).json({ error: { message: status < 500 || error instanceof HttpError ? error.message : 'Something went wrong. Please try again.' } });
}

