import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { BusinessReport, ReportTransaction } from '../models/index.js';
import { HttpError, input, ok, requireUser, slug } from '../middleware/http.js';
import { demoPaymentInput, recordDemoPayment, requireApprovedPayment } from '../services/demoPayment.js';
import { catalogueItem, quote } from '../services/pricing.js';

const publicFields = '-sections -createdAt -updatedAt';
const receipts = user => ({ user, status: 'paid' });

export async function publishedReport(value, fields = publicFields) {
  const report = await BusinessReport.findOne({ slug: slug.parse(value), published: true }).select(fields).lean();
  if (!report) throw new HttpError(404, 'Business report not found.');
  return report;
}

export const reports = Router();
reports.get('/', async (req, res) => {
  const [catalog, owned] = await Promise.all([
    BusinessReport.find({ published: true }).select(publicFields).sort({ createdAt: 1, _id: 1 }).lean(),
    req.user ? ReportTransaction.distinct('report', receipts(req.user._id)) : [],
  ]);
  const purchases = new Set(owned.map(String));
  ok(res, catalog.map(report => ({ ...catalogueItem(report), purchased: purchases.has(String(report._id)) })));
});

reports.get('/:report', async (req, res) => {
  const report = await publishedReport(req.params.report);
  const purchased = req.user && await ReportTransaction.exists({ ...receipts(req.user._id), report: report._id });
  ok(res, { ...catalogueItem(report), purchased: Boolean(purchased) });
});

export async function purchaseReport(req, res) {
  const fields = input(demoPaymentInput, req);
  const report = await publishedReport(req.params.report);
  const scope = { user: req.user._id, report: report._id };
  const owned = await ReportTransaction.findOne({ ...scope, status: 'paid' }).lean();
  if (owned) return ok(res, { purchased: true, reference: owned.reference });
  const price = quote(report, fields.currency);
  if (fields.expectedAmount !== undefined && fields.expectedAmount !== price.price) throw new HttpError(409, 'The price changed. Refresh the order to review the new total.');
  const transaction = requireApprovedPayment(await recordDemoPayment(ReportTransaction, scope, fields, price));
  ok(res, { purchased: true, reference: transaction.reference }, 201);
}

reports.get('/:report/pdf', requireUser, async (req, res) => {
  const report = await publishedReport(req.params.report, '+sections');
  const purchased = await ReportTransaction.exists({ ...receipts(req.user._id), report: report._id });
  if (!purchased) throw new HttpError(403, 'Purchase this report to download its PDF.');
  const doc = new PDFDocument({ margin: 52, info: { Title: report.title, Author: 'SkillDevz' } });
  res.attachment(report.slug + '.pdf').type('pdf');
  doc.pipe(res);
  doc.fillColor('#3645CB').font('Helvetica-Bold').fontSize(12).text('SKILLDEVZ BUSINESS REPORTS');
  doc.moveDown(.8).fillColor('#161D36').fontSize(27).text(report.title);
  doc.moveDown(.65).fillColor('#59637C').font('Helvetica').fontSize(11).text('Illustrative report using fictional business data.');
  for (const section of report.sections) {
    doc.moveDown(1.2).fillColor('#161D36').font('Helvetica-Bold').fontSize(13).text(section.heading);
    doc.moveDown(.45).font('Helvetica').fontSize(11).text(section.body, { lineGap: 3 });
  }
  doc.end();
});
