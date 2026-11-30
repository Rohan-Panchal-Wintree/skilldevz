import { Router } from 'express';
import { Course, DemoTransaction, Enrollment, PracticalExercise, Topic } from '../models/index.js';
import { activeEnrollment, findCourse, getCurriculum } from '../services/curriculum.js';
import { HttpError, input, ok, requireUser, slug } from '../middleware/http.js';
import { demoPaymentInput, recordDemoPayment, requireApprovedPayment } from '../services/demoPayment.js';
import { purchaseReport } from './reports.js';
import { catalogueItem, quote } from '../services/pricing.js';

export const courses = Router();
courses.get('/', async (_req, res) => {
  const catalog = await Course.find({ published: true }).sort({ createdAt: 1, _id: 1 }).lean();
  ok(res, catalog.map(catalogueItem));
});
courses.get('/:course', async (req, res) => {
  const course = await findCourse(req.params.course);
  const curriculum = await getCurriculum(course._id);
  const exerciseCount = await PracticalExercise.countDocuments({ course: course._id });
  const enrollment = req.user && await activeEnrollment(req.user._id, course._id);
  ok(res, {
    course: catalogueItem(course), modules: curriculum.modules, enrolled: Boolean(enrollment), exerciseCount,
    topicCount: curriculum.topicCount, projectCount: curriculum.projectCount,
    questionCount: curriculum.questionCount, passingScore: curriculum.assessment?.passingScore,
  });
});
courses.get('/:course/preview/:topic', async (req, res) => {
  const course = await findCourse(req.params.course);
  const topic = await Topic.findOne({ course: course._id, slug: slug.parse(req.params.topic), preview: true }).lean();
  if (!topic) throw new HttpError(404, 'This lesson is available to enrolled students.');
  const exercise = await PracticalExercise.findOne({ topic: topic._id }).select('title prompt exampleOutput').lean();
  ok(res, { course: catalogueItem(course), topic, exercise });
});

export const checkout = Router();
checkout.use(requireUser);
checkout.post('/reports/:report', purchaseReport);
checkout.post('/:course', async (req, res) => {
  const fields = input(demoPaymentInput, req);
  const course = await findCourse(req.params.course);
  const user = req.user._id;
  const existing = await Enrollment.findOne({ user, course: course._id }).lean();
  if (existing?.status === 'active') return ok(res, { enrollment: existing, alreadyEnrolled: true });
  if (existing) throw new HttpError(403, 'Please contact support about this enrollment.');
  const filter = { user, course: course._id };
  const price = quote(course, fields.currency);
  if (fields.expectedAmount !== undefined && fields.expectedAmount !== price.price) throw new HttpError(409, 'The price changed. Refresh the order to review the new total.');
  const transaction = requireApprovedPayment(await recordDemoPayment(DemoTransaction, filter, fields, price));
  const enrollment = await grantCourse(filter, transaction);
  if (enrollment.status !== 'active') throw new HttpError(403, 'Please contact support about this enrollment.');
  ok(res, { enrollment }, 201);
});

export async function grantCourse(filter, transaction) {
  let enrollment;
  try {
    enrollment = await Enrollment.findOneAndUpdate(filter, {
      $setOnInsert: { transaction: transaction._id, transactionReference: transaction.reference, status: 'active', paymentStatus: 'paid' },
    }, { new: true, upsert: true, runValidators: true }).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    enrollment = await Enrollment.findOne(filter).lean();
    if (!enrollment) throw error;
  }
  return enrollment;
}
