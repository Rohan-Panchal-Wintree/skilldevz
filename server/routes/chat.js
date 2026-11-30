import { Router } from 'express';
import { z } from 'zod';
import { Conversation, Message, Notification, Topic, User } from '../models/index.js';
import { findCourse, requireEnrollment } from '../services/curriculum.js';
import { fileType, upload } from '../services/storage.js';
import { HttpError, id, input, ok, requireUser, permit } from '../middleware/http.js';

const status = z.enum(['open', 'in-progress', 'resolved']);
const staff = user => user.role === 'admin' || user.role === 'mentor';
const conversationInput = z.object({ course: z.string(), subject: z.string().trim().min(4).max(160), topic: z.string().optional() });
const messageInput = z.object({ body: z.string().trim().max(4000).optional(), snippet: z.string().max(7000).optional() });
const display = query => query.populate('course', 'title slug').populate('topic', 'title slug').populate('user', 'name').populate('mentor', 'name').lean();

async function accessible(req) {
  const chatId = id(req.params.conversation);
  const conversation = await Conversation.findOne(staff(req.user) ? { _id: chatId } : { _id: chatId, user: req.user._id }).lean();
  if (!conversation) throw new HttpError(404, 'Conversation not found.');
  return conversation;
}

export function chatRoutes(chat) {
  const router = Router();
  router.use(requireUser);
  router.get('/', async (req, res) => {
    const scope = staff(req.user) ? {} : { user: req.user._id };
    const [records, unread] = await Promise.all([
      display(Conversation.find(scope).sort({ updatedAt: -1 }).limit(100)),
      Notification.aggregate([
        { $match: { user: req.user._id, readAt: null } },
        { $group: { _id: '$conversation', count: { $sum: 1 } } },
      ]),
    ]);
    const counts = Object.fromEntries(unread.map(item => [String(item._id), item.count]));
    ok(res, { records: records.map(item => ({ ...item, unread: counts[item._id] ?? 0 })), available: chat.available() });
  });
  router.post('/', async (req, res) => {
    const fields = input(conversationInput, req);
    const course = await findCourse(fields.course);
    await requireEnrollment(req.user._id, course._id);
    const topic = fields.topic ? await Topic.findOne({ course: course._id, slug: fields.topic }).select('_id').lean() : null;
    const conversation = await Conversation.create({ user: req.user._id, course: course._id, subject: fields.subject, topic: topic?._id });
    chat.publish(conversation);
    ok(res, conversation, 201);
  });
  router.get('/:conversation', async (req, res) => {
    const conversation = await accessible(req);
    const before = req.query.before ? z.string().datetime().parse(req.query.before) : undefined;
    const messages = await Message.find({
      conversation: conversation._id, ...(before ? { createdAt: { $lt: new Date(before) } } : {}),
    }).select('-screenshot.data').populate('sender', 'name role').sort({ createdAt: -1, _id: -1 }).limit(51).lean();
    const hasMore = messages.length > 50;
    ok(res, { conversation: await display(Conversation.findById(conversation._id)), messages: messages.slice(0, 50).reverse(), hasMore });
  });
  router.post('/:conversation/read', async (req, res) => {
    const conversation = await accessible(req);
    await Notification.updateMany({ user: req.user._id, conversation: conversation._id, readAt: null }, { $set: { readAt: new Date() } });
    ok(res, { read: true });
  });
  router.post('/:conversation/messages', upload.single('screenshot'), async (req, res) => {
    const conversation = await accessible(req);
    if (conversation.status === 'resolved') throw new HttpError(409, 'This conversation has been resolved.');
    const fields = input(messageInput, req);
    if (!fields.body && !fields.snippet?.trim() && !req.file) throw new HttpError(400, 'Enter a message or add an attachment.');
    const screenshot = req.file ? { data: req.file.buffer, name: req.file.originalname.slice(0, 150), mime: fileType(req.file, true) } : undefined;
    const message = await Message.create({ ...fields, screenshot, conversation: conversation._id, sender: req.user._id });
    const mentor = staff(req.user);
    await Conversation.updateOne({ _id: conversation._id, status: { $ne: 'resolved' } }, {
      $set: { lastMessageAt: message.createdAt, ...(mentor ? { mentor: req.user._id, status: 'in-progress' } : {}) },
    });
    let recipients;
    if (mentor) recipients = [conversation.user];
    else if (conversation.mentor) recipients = [conversation.mentor];
    else recipients = await User.find({ role: { $in: ['admin', 'mentor'] } }).distinct('_id');
    const notifications = recipients.filter(user => String(user) !== String(req.user._id))
      .map(user => ({ user, conversation: conversation._id, message: message._id }));
    if (notifications.length) await Notification.insertMany(notifications);
    chat.publish(conversation);
    ok(res, { id: message._id }, 201);
  });
  router.get('/:conversation/messages/:message/screenshot', async (req, res) => {
    const conversation = await accessible(req);
    const message = await Message.findOne({ _id: id(req.params.message), conversation: conversation._id }).select('screenshot');
    if (!message?.screenshot?.data) throw new HttpError(404, 'Screenshot not found.');
    res.type(message.screenshot.mime).send(message.screenshot.data);
  });
  router.patch('/:conversation/status', permit('admin', 'mentor'), async (req, res) => {
    const conversation = await accessible(req);
    const fields = input(z.object({ status }), req);
    const updated = await Conversation.findByIdAndUpdate(conversation._id, {
      $set: { ...fields, mentor: req.user._id },
    }, { new: true }).lean();
    chat.publish(updated);
    ok(res, updated);
  });
  return router;
}
