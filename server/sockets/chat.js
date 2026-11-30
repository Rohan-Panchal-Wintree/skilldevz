import { parse } from 'cookie';
import { Server } from 'socket.io';

const staff = user => ['admin', 'mentor'].includes(user.role);
export function createChat(server, session, config) {
  const io = new Server(server, {
    cors: { origin: config.CLIENT_ORIGIN, credentials: true },
    allowRequest: (req, callback) => {
      let origin;
      try { origin = new URL(req.headers.origin); } catch { origin = null; }
      const sameHost = origin?.host === req.headers.host;
      callback(null, !req.headers.origin || sameHost || origin?.origin === config.CLIENT_ORIGIN);
    },
    maxHttpBufferSize: 10000,
  });
  const available = new Set();
  io.use(async (socket, next) => {
    try {
      const token = parse(socket.request.headers.cookie ?? '')[session.cookieName];
      const user = await session.lookup(token);
      if (!user) return next(new Error('Sign in to use mentor chat.'));
      socket.user = user;
      next();
    } catch {
      next(new Error('Mentor chat is temporarily unavailable.'));
    }
  });
  io.on('connection', socket => {
    socket.join('user:' + socket.user._id);
    const isStaff = staff(socket.user);
    if (isStaff) socket.join('staff');
    socket.emit('availability', available.size > 0);
    socket.on('mentor:availability', value => {
      if (!isStaff || typeof value !== 'boolean') return;
      if (value) available.add(socket.id);
      else available.delete(socket.id);
      io.emit('availability', available.size > 0);
    });
    socket.on('disconnect', () => {
      if (available.delete(socket.id)) io.emit('availability', available.size > 0);
    });
  });
  return {
    close: () => io.disconnectSockets(true),
    available: () => available.size > 0,
    publish(conversation) {
      io.to('staff').to('user:' + conversation.user).emit('conversation:update', String(conversation._id));
    },
    disconnectUser(id) { io.in('user:' + id).disconnectSockets(true); },
  };
}
