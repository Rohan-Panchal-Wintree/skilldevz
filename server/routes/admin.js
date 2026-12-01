import { Router } from 'express';
import { z } from 'zod';
import {
  Assessment, Certificate, CheckoutOrder, Conversation, Course, DemoTransaction, Enrollment, LessonProgress, Module,
  PracticalExercise, Project, ProjectSubmission, Question, QuizAttempt, ReportTransaction, Resource, Submission, Topic,
  TransactworldOrder, User,
} from '../models/index.js';
import { getCurriculum, requireEnrollment, resolveItem } from '../services/curriculum.js';
import { issueCertificate } from '../services/certificates.js';
import { fileType, storage, upload } from '../services/storage.js';
import { adminSchemas } from '../validators/admin.js';
import { catalogueItem, coursePriceInput } from '../services/pricing.js';
import { HttpError, id, objectId, input, ok, permit, requireUser } from '../middleware/http.js';

const collections = {
  courses: Course, modules: Module, topics: Topic, exercises: PracticalExercise, projects: Project,
  assessments: Assessment, questions: Question, users: User, enrollments: Enrollment, transactions: DemoTransaction,
  progress: LessonProgress, submissions: Submission, 'project-submissions': ProjectSubmission, quizzes: QuizAttempt,
  conversations: Conversation, certificates: Certificate, resources: Resource,
  'report-transactions': ReportTransaction, 'checkout-orders': CheckoutOrder, 'transactworld-orders': TransactworldOrder,
};
const names = z.enum(Object.keys(collections));
const publicSelect = {
  users: 'name email role createdAt',
  quizzes: '-questions',
  resources: '-storageKey',
  'checkout-orders': '-attempt',
};
async function verifyReferences(key, fields, existing) {
  if (existing && ['course', 'module', 'topic', 'assessment', 'kind'].some(field => fields[field] && String(existing[field]) !== fields[field])) {
    throw new HttpError(400, 'Create a new record when moving content between parents or changing a module type.');
  }
  if (fields.course && !await Course.exists({ _id: fields.course })) throw new HttpError(400, 'Select an existing course.');
  if (fields.module) {
    const kind = { topics: 'lessons', projects: 'projects', assessments: 'exam' }[key];
    if (!await Module.exists({ _id: fields.module, course: fields.course, kind })) {
      throw new HttpError(400, 'Select a module of the correct type within this course.');
    }
  }
  if (fields.topic && !await Topic.exists({ _id: fields.topic, course: fields.course })) {
    throw new HttpError(400, 'Select a topic within this course.');
  }
  if (fields.assessment && !await Assessment.exists({ _id: fields.assessment })) {
    throw new HttpError(400, 'Select an existing assessment.');
  }
  if (['topics', 'projects'].includes(key) && fields.slug === 'final-exam') throw new HttpError(400, 'This slug is reserved for the final exam.');
  if (['topics', 'projects'].includes(key)) {
    const other = key === 'topics' ? Project : Topic;
    if (await other.exists({ course: fields.course, slug: fields.slug })) throw new HttpError(409, 'Choose a unique lesson or project slug within the course.');
  }
}

export const admin = Router();
admin.use(requireUser, permit('admin'));
admin.get('/analytics', async (_req, res) => {
  const [users, enrollments, coursePaid, declined, completed, issued, conversations, reportPaid] = await Promise.all([
    User.countDocuments({ role: 'student' }), Enrollment.countDocuments({ status: 'active' }),
    DemoTransaction.countDocuments({ status: 'paid', reference: { $not: /^TEST-/ } }), DemoTransaction.countDocuments({ status: 'failed' }),
    Enrollment.countDocuments({ status: 'active', completedAt: { $ne: null } }),
    Certificate.countDocuments({ status: 'issued' }), Conversation.countDocuments({ status: { $ne: 'resolved' } }),
    ReportTransaction.countDocuments({ status: 'paid' }),
  ]);
  ok(res, { users, enrollments, paid: coursePaid + reportPaid, declined, completed, issued, conversations });
});

admin.post('/resources/upload', upload.single('file'), async (req, res) => {
  const fields = input(z.object({ course: objectId, topic: z.preprocess(value => value || undefined, objectId.optional()) }), req);
  await verifyReferences('resources', fields);
  const mime = fileType(req.file);
  const storageKey = await storage.save(req.file.buffer);
  try {
    const resource = await Resource.create({ ...fields, storageKey, name: req.file.originalname.slice(0, 150), mime, size: req.file.size });
    ok(res, { id: resource._id, name: resource.name }, 201);
  } catch (error) {
    await storage.remove(storageKey);
    throw error;
  }
});
admin.post('/certificates/issue', async (req, res) => {
  const fields = input(z.object({ user: objectId, course: objectId }), req);
  const [user, course] = await Promise.all([User.findById(fields.user), Course.findById(fields.course)]);
  if (!user || !course) throw new HttpError(404, 'Student or course not found.');
  const record = await issueCertificate(user, course, await getCurriculum(course._id));
  const updated = await Certificate.findByIdAndUpdate(record._id, { $set: { status: 'issued' }, $unset: { revokedAt: 1 } }, { new: true }).lean();
  ok(res, updated);
});
admin.post('/certificates/:id/revoke', async (req, res) => {
  const updated = await Certificate.findByIdAndUpdate(id(req.params.id), {
    $set: { status: 'revoked', revokedAt: new Date() },
  }, { new: true }).lean();
  if (!updated) throw new HttpError(404, 'Certificate not found.');
  ok(res, updated);
});
admin.patch('/courses/:id/prices', async (req, res) => {
  const prices = input(coursePriceInput, req);
  const course = await Course.findByIdAndUpdate(id(req.params.id), [
    { $set: { prices: { $mergeObjects: ['$prices', prices] } } },
    { $unset: ['price', 'currency'] },
  ], { new: true }).lean();
  if (!course) throw new HttpError(404, 'Course not found.');
  ok(res, catalogueItem(course));
});
admin.get('/:collection', async (req, res) => {
  const key = names.parse(req.params.collection);
  const page = z.coerce.number().int().min(1).max(5000).parse(req.query.page ?? 1);
  const Model = collections[key];
  const sort = key === 'modules' || key === 'topics' || key === 'questions' || key === 'projects' ? { position: 1 } : { createdAt: -1 };
  const [records, total] = await Promise.all([
    Model.find().select(publicSelect[key] ?? '').sort({ ...sort, _id: 1 }).skip((page - 1) * 25).limit(25).lean(),
    Model.countDocuments(),
  ]);
  ok(res, { records: key === 'courses' ? records.map(catalogueItem) : records, total, page });
});
admin.post('/:collection', async (req, res) => {
  const key = names.parse(req.params.collection);
  if (!adminSchemas[key]) throw new HttpError(405, 'This collection is read-only.');
  const fields = input(adminSchemas[key].strict?.() ?? adminSchemas[key], req);
  await verifyReferences(key, fields);
  ok(res, await collections[key].create(fields), 201);
});
admin.patch('/:collection/:id', async (req, res) => {
  const key = names.parse(req.params.collection);
  if (!adminSchemas[key]) throw new HttpError(405, 'This collection is read-only.');
  const schema = key === 'courses' ? adminSchemas.courses.partial({ prices: true }) : adminSchemas[key];
  const fields = input(schema.strict?.() ?? schema, req);
  const row = await collections[key].findById(id(req.params.id));
  if (!row) throw new HttpError(404, 'Record not found.');
  await verifyReferences(key, fields, row);
  if (key === 'courses' && fields.prices) {
    row.set('prices', { ...row.prices?.toObject(), ...fields.prices });
    delete fields.prices;
  }
  row.set(fields);
  ok(res, await row.save());
});

export const resources = Router();
resources.get('/:id', requireUser, async (req, res) => {
  const file = await Resource.findById(id(req.params.id)).populate('course', 'slug published').populate('topic', 'slug').lean();
  if (!file || !file.course?.published) throw new HttpError(404, 'Resource not found.');
  await requireEnrollment(req.user._id, file.course._id);
  if (file.topic) await resolveItem(req.user._id, file.course.slug, file.topic.slug);
  const blob = await storage.load(file.storageKey);
  if (!blob) throw new HttpError(404, 'Resource file is unavailable.');
  res.attachment(file.name).type(file.mime).send(blob);
});
