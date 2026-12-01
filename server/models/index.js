import mongoose from 'mongoose';

const { Schema } = mongoose;
const ref = (model, required = true) => ({ type: Schema.Types.ObjectId, ref: model, required });
const text = (maxlength = 500, required = true) => ({ type: String, maxlength, trim: true, required });
const num = (min, max, fallback) => ({ type: Number, min, max, default: fallback });
const choice = (values, fallback) => ({ type: String, enum: values, default: fallback, required: true });
const model = (name, fields, indices = []) => {
  const schema = new Schema(fields, { timestamps: true, versionKey: false });
  for (const [index, options] of indices) schema.index(index, options);
  return mongoose.model(name, schema);
};
const sub = fields => new Schema(fields, { _id: false });
const position = { type: Number, min: 1, required: true };
const userCourse = { user: ref('User'), course: ref('Course') };
const scopedLesson = { ...userCourse, topic: ref('Topic') };
const visibleContent = {
  slug: text(100), title: text(160), description: text(2000),
  position, course: ref('Course'),
};
const section = sub({ heading: text(160), body: text(5000), code: text(5000, false), output: text(3000, false) });
const content = {
  objectives: [String], sections: [section], takeaways: [String], mistakes: [String], tips: [String],
  diagram: [String], minutes: num(1, 600, 25),
};
const test = sub({
  label: text(120), input: { type: String, default: '', maxlength: 5000 },
  output: { type: String, required: true, maxlength: 5000 },
  hidden: { type: Boolean, default: false },
  checks: { type: Map, of: Schema.Types.Mixed },
});
const challenge = {
  title: text(160), prompt: text(8000), difficulty: choice(['Easy', 'Medium', 'Project'], 'Easy'),
  starter: { type: String, default: '', maxlength: 12000 },
  exampleOutput: { type: String, default: '', maxlength: 5000 },
  hints: [String], tests: [test], reference: { type: String, maxlength: 12000 },
  passingScore: num(1, 100, 100), attemptLimit: num(0, 100, 0),
  type: choice(['coding', 'debugging', 'fill-in', 'prediction', 'scenario'], 'coding'),
  choices: [String], correctChoice: num(0, 3, 0),
};
const result = sub({ label: text(120), passed: Boolean, feedback: text(500, false) });
const submission = {
  ...userCourse, code: { type: String, maxlength: 16000 }, answer: Number,
  attempt: position, results: [result], score: num(0, 100, 0), passed: Boolean,
  mode: choice(['mock', 'sandbox', 'concept'], 'mock'), requestId: text(80),
  state: choice(['pending', 'graded'], 'pending'),
};
const ordered = [[{ course: 1, position: 1 }, { unique: true }], [{ course: 1, slug: 1 }, { unique: true }]];
const credentials = { select: false, required: true, type: String };
const priceBook = sub({ EUR: num(0, 1000000), AED: num(0, 1000000), USD: num(0, 1000000) });

export const User = model('User', {
  name: text(100), email: { ...text(254), unique: true, lowercase: true },
  passwordHash: credentials, role: choice(['student', 'mentor', 'admin'], 'student'),
  sessionVersion: { type: Number, default: 0, select: false },
  resetTokenHash: { type: String, select: false },
  resetExpiresAt: { type: Date, select: false },
  resetRequestedAt: { type: Date, select: false },
});
User.schema.index({ resetTokenHash: 1 }, { unique: true, sparse: true });
export const Course = model('Course', {
  slug: { ...text(100), unique: true }, title: text(160), description: text(2400),
  subtitle: text(240, false), cover: text(300), level: text(100), duration: text(70),
  prices: priceBook, price: Number, currency: String,
  outcomes: [String], prerequisites: [String], skills: [String],
  instructor: sub({ name: text(120), role: text(120), bio: text(800) }),
  published: { type: Boolean, default: false },
});
export const Module = model('Module', { ...visibleContent, kind: choice(['lessons', 'projects', 'exam'], 'lessons') }, ordered);
export const Topic = model('Topic', { ...visibleContent, ...content, module: ref('Module'), preview: Boolean }, ordered);
export const PracticalExercise = model('PracticalExercise', {
  course: ref('Course'), topic: { ...ref('Topic'), unique: true }, ...challenge,
});
export const Project = model('Project', {
  ...visibleContent, ...content, ...challenge, module: ref('Module'), requirements: [String], steps: [String], criteria: [String],
}, ordered);
export const DemoTransaction = model('DemoTransaction', {
  ...userCourse, reference: { ...text(80), unique: true }, requestId: text(80),
  status: choice(['paid', 'failed', 'refunded'], 'failed'), amount: num(0, 1000000, 0), currency: text(5),
}, [
  [{ user: 1, course: 1, requestId: 1 }, { unique: true }],
  [{ user: 1, course: 1 }, { unique: true, partialFilterExpression: { status: 'paid' } }],
]);
export const BusinessReport = model('BusinessReport', {
  slug: { ...text(100), unique: true }, title: text(160), category: text(100), format: text(100),
  description: text(1200), takeaways: [String], prices: priceBook, price: Number, currency: String,
  accent: choice(['indigo', 'teal', 'amber'], 'indigo'),
  sections: { type: [sub({ heading: text(160), body: text(5000) })], select: false },
  published: { type: Boolean, default: false },
});
export const ReportTransaction = model('ReportTransaction', {
  user: ref('User'), report: ref('BusinessReport'), reference: { ...text(80), unique: true }, requestId: text(80),
  status: choice(['paid', 'failed', 'refunded'], 'failed'), amount: num(0, 1000000, 0), currency: text(5),
}, [
  [{ user: 1, report: 1, requestId: 1 }, { unique: true }],
  [{ user: 1, report: 1 }, { unique: true, partialFilterExpression: { status: 'paid' } }],
]);
const purchaseOrderFields = {
  user: ref('User'), item: { type: Schema.Types.ObjectId, required: true },
  kind: choice(['course', 'report'], 'course'),
  amount: num(0, 1000000, 0), currency: text(5), title: text(160), itemSlug: text(100),
  paidAt: Date,
};
export const CheckoutOrder = model('CheckoutOrder', {
  ...purchaseOrderFields, attempt: text(50), state: choice(['open', 'paid', 'refunded'], 'open'),
  sessionId: { type: String, maxlength: 250 },
}, [
  [{ user: 1, kind: 1, item: 1 }, { unique: true }],
  [{ sessionId: 1 }, { unique: true, sparse: true }],
]);
export const TransactworldOrder = model('TransactworldOrder', {
  ...purchaseOrderFields, attempt: { ...text(64), unique: true },
  environment: choice(['sandbox', 'live'], 'sandbox'),
  gatewayAccount: { type: String, maxlength: 64 },
  state: choice(['open', 'abandoned', 'paid', 'duplicate', 'failed', 'refunded'], 'open'),
  gatewayPaymentId: { type: String, maxlength: 32 },
  gatewayStatus: { type: String, maxlength: 64 }, captureReportedAt: Date,
  reviewedBy: ref('User', false), reviewedAt: Date,
  closedAttempts: [sub({ reference: text(64), reviewedBy: ref('User'), reviewedAt: { type: Date, required: true } })],
  refundAmount: num(0, 1000000, 0), chargebackAmount: num(0, 1000000, 0),
  nextInquiryAt: Date,
}, [
  [{ environment: 1, user: 1, kind: 1, item: 1, state: 1 }],
  [{ environment: 1, gatewayPaymentId: 1 }, { unique: true, partialFilterExpression: { gatewayPaymentId: { $type: 'string' } } }],
  [{ environment: 1, nextInquiryAt: 1, createdAt: 1 }],
]);
export const Enrollment = model('Enrollment', {
  ...userCourse, enrolledAt: { type: Date, default: Date.now },
  transaction: ref('DemoTransaction'), transactionReference: text(80),
  paymentStatus: choice(['paid'], 'paid'), status: choice(['active', 'revoked'], 'active'),
  progress: num(0, 100, 0), completedAt: Date,
}, [[{ user: 1, course: 1 }, { unique: true }]]);
export const LessonProgress = model('LessonProgress', {
  ...userCourse, item: { type: Schema.Types.ObjectId, required: true },
  kind: choice(['topic', 'project'], 'topic'), completedAt: Date,
}, [[{ user: 1, course: 1, item: 1 }, { unique: true }]]);
export const Submission = model('Submission', {
  ...submission, ...scopedLesson, exercise: ref('PracticalExercise'),
}, [[{ user: 1, topic: 1, requestId: 1 }, { unique: true }], [{ user: 1, topic: 1, attempt: 1 }, { unique: true }]]);
export const ProjectSubmission = model('ProjectSubmission', {
  ...submission, project: ref('Project'),
}, [[{ user: 1, project: 1, requestId: 1 }, { unique: true }], [{ user: 1, project: 1, attempt: 1 }, { unique: true }]]);
export const Assessment = model('Assessment', {
  course: { ...ref('Course'), unique: true }, module: ref('Module'), title: text(160),
  minutes: num(1, 180, 35), passingScore: num(1, 100, 70), attemptLimit: num(0, 100, 0),
});
const question = { prompt: text(1000), options: [String], answer: num(0, 3, 0), explanation: text(2000) };
export const Question = model('Question', {
  assessment: ref('Assessment'), position, ...question,
}, [[{ assessment: 1, position: 1 }, { unique: true }]]);
export const QuizAttempt = model('QuizAttempt', {
  ...userCourse, assessment: ref('Assessment'), title: text(160, false), sequence: position, questions: [sub(question)],
  expiresAt: { type: Date, required: true }, submittedAt: Date,
  state: choice(['active', 'submitted'], 'active'), answers: [Number],
  passingScore: num(1, 100, 70), score: num(0, 100, 0), passed: Boolean,
}, [
  [{ user: 1, assessment: 1, sequence: 1 }, { unique: true }],
  [{ user: 1, assessment: 1 }, { unique: true, partialFilterExpression: { state: 'active' } }],
]);
export const Conversation = model('Conversation', {
  ...userCourse, topic: ref('Topic', false), mentor: ref('User', false), subject: text(160),
  status: choice(['open', 'in-progress', 'resolved'], 'open'), lastMessageAt: Date,
}, [[{ user: 1, updatedAt: -1 }], [{ status: 1, updatedAt: -1 }]]);
export const Message = model('Message', {
  conversation: ref('Conversation'), sender: ref('User'), body: text(4000, false),
  snippet: { type: String, maxlength: 7000 },
  screenshot: sub({ data: Buffer, mime: text(50), name: text(150) }),
}, [[{ conversation: 1, createdAt: -1 }]]);
export const Certificate = model('Certificate', {
  ...userCourse, publicId: { ...text(80), unique: true }, studentName: text(100),
  courseTitle: text(160), completedAt: { type: Date, required: true },
  status: choice(['issued', 'revoked'], 'issued'), revokedAt: Date,
}, [[{ user: 1, course: 1 }, { unique: true }]]);
export const Notification = model('Notification', {
  user: ref('User'), conversation: ref('Conversation'), message: ref('Message'), readAt: Date,
}, [[{ user: 1, readAt: 1 }], [{ user: 1, message: 1 }, { unique: true }]]);
export const Resource = model('Resource', {
  course: ref('Course'), topic: ref('Topic', false), name: text(150), mime: text(100),
  storageKey: { ...text(100), unique: true }, size: num(1, 2097152),
}, [[{ course: 1, topic: 1 }]]);
export const FileBlob = model('FileBlob', { data: { type: Buffer, required: true } });

