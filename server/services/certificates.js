import { randomUUID } from 'node:crypto';
import PDFDocument from 'pdfkit';
import { Certificate, Enrollment } from '../models/index.js';
import { HttpError } from '../middleware/http.js';
import { journey } from './curriculum.js';

export const certificateView = (item, publicUrl) => ({
  publicId: item.publicId, studentName: item.studentName,
  courseTitle: item.courseTitle, completedAt: item.completedAt, status: item.status,
  verificationUrl: new URL('/verify/' + item.publicId, publicUrl).href,
});
export async function issueCertificate(user, course, curriculum) {
  const where = { user: user._id, course: course._id };
  const enrollment = await Enrollment.findOne({ ...where, status: 'active', paymentStatus: 'paid' }).lean();
  if (!enrollment) throw new HttpError(403, 'An active enrollment is required.');
  const state = await journey(user._id, course._id, curriculum);
  if (!state.examPassed || state.completed !== state.total) {
    throw new HttpError(403, 'Complete the lessons, projects, and final exam first.');
  }
  await Enrollment.updateOne({ ...where, completedAt: null }, { $set: { completedAt: new Date(), progress: 100 } });
  const completed = await Enrollment.findOne(where).lean();
  return Certificate.findOneAndUpdate(where, { $setOnInsert: {
    publicId: 'SP-' + randomUUID().toUpperCase(), status: 'issued', studentName: user.name,
    courseTitle: [course.title, course.subtitle].filter(Boolean).join(' — '), completedAt: completed.completedAt,
  } }, { upsert: true, new: true, runValidators: true }).lean();
}

export function writeCertificate(res, certificate, publicUrl) {
  const details = certificateView(certificate, publicUrl);
  const document = new PDFDocument({ layout: 'landscape', size: 'A4', margin: 52, info: { Title: 'SkillDevz — Certificate of Completion' } });
  res.type('pdf').attachment(details.publicId + '.pdf');
  document.pipe(res);
  document.rect(20, 20, document.page.width - 40, document.page.height - 40).lineWidth(2).stroke('#5362FF');
  document.fillColor('#5362FF').font('Helvetica-Bold').fontSize(19).text('SkillDevz', 52, 66, { align: 'center' });
  document.moveDown(0.9).fillColor('#171E3A').fontSize(36).text('Certificate of Completion', { align: 'center' });
  document.moveDown(0.8).font('Helvetica').fontSize(15).text('Presented to', { align: 'center' });
  document.moveDown(0.65).font('Helvetica-Bold').fontSize(30).text(details.studentName, { align: 'center' });
  document.moveDown(0.6).font('Helvetica').fontSize(14).text('for completing the SkillDevz course', { align: 'center' });
  document.moveDown(0.7).font('Helvetica-Bold').fontSize(19).text(details.courseTitle, { align: 'center' });
  document.moveDown(1.6).font('Helvetica').fontSize(12).text('Completed ' + new Date(details.completedAt).toLocaleDateString('en', { dateStyle: 'long', timeZone: 'UTC' }), { align: 'center' });
  document.moveDown().fontSize(10).text(details.publicId, { align: 'center' });
  document.text(details.verificationUrl, { align: 'center', link: details.verificationUrl });
  document.end();
}
