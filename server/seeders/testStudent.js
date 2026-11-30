import bcrypt from 'bcrypt';
import { Course, DemoTransaction, Enrollment, User } from '../models/index.js';
import { grantCourse } from '../routes/courses.js';

const email = 'test@skilldevz.com';
const slugs = ['python-programming', 'business-analytics'];

export async function seedTestStudent(password) {
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    throw new Error('Set TEST_STUDENT_PASSWORD between 8 characters and 72 bytes.');
  }
  const courses = await Course.find({ slug: { $in: slugs }, published: true }).select('_id').lean();
  if (courses.length !== slugs.length) throw new Error('Publish both test courses before provisioning the test student.');

  const student = await User.findOneAndUpdate({ email }, {
    $setOnInsert: { name: 'SkillDevz Test Student', role: 'student', passwordHash: await bcrypt.hash(password, 12) },
  }, { new: true, upsert: true, runValidators: true }).select('+passwordHash').lean();
  if (student.role !== 'student' || !await bcrypt.compare(password, student.passwordHash)) {
    throw new Error('The test email belongs to an account with different credentials or permissions.');
  }

  for (const course of courses) {
    const filter = { user: student._id, course: course._id };
    if (await Enrollment.exists(filter)) continue;
    const reference = 'TEST-' + student._id + '-' + course._id;
    const transaction = await DemoTransaction.findOneAndUpdate({ ...filter, status: 'paid' }, {
      $setOnInsert: { reference, requestId: reference, amount: 0, currency: 'EUR' },
    }, { new: true, upsert: true, runValidators: true }).lean();
    await grantCourse(filter, transaction);
  }
}
