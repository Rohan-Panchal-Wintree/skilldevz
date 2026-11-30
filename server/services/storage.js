import multer from 'multer';
import { FileBlob } from '../models/index.js';
import { HttpError } from '../middleware/http.js';

export const upload = multer({ storage: multer.memoryStorage(), limits: {
  fileSize: 2 * 1024 * 1024, fields: 3, fieldSize: 12000, files: 1,
} });

export function fileType(file, screenshots = false) {
  if (!file?.buffer.length) throw new HttpError(400, 'Choose a file to upload.');
  const header = file.buffer.subarray(0, 12);
  if (header.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (header.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
  if (header.subarray(0, 4).toString() === 'RIFF' && header.subarray(8).toString() === 'WEBP') return 'image/webp';
  if (!screenshots && header.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (!screenshots && ['text/plain', 'text/csv'].includes(file.mimetype) && !file.buffer.includes(0)) return file.mimetype;
  throw new HttpError(400, screenshots ? 'Upload a PNG, JPEG, or WebP screenshot.' : 'Upload a PDF, image, plain-text file, or CSV.');
}

export const storage = {
  async save(buffer) { return String((await FileBlob.create({ data: buffer }))._id); },
  async load(key) { return (await FileBlob.findById(key))?.data; },
  async remove(key) { await FileBlob.deleteOne({ _id: key }); },
};
