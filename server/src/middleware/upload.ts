import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import multer from 'multer';
import { getCloudinary } from '../config/cloudinary.ts';
import { AppError } from '../utils/errors.ts';

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
};

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIME_TO_EXT[file.mimetype]) {
      cb(
        new AppError(
          'Unsupported file type. Allowed: JPG, PNG, WebP, GIF, PDF, TXT, DOC, DOCX',
          400,
          'INVALID_FILE_TYPE'
        )
      );
      return;
    }
    cb(null, true);
  },
});

export function getUploadsDirectory(): string {
  const isServerless = process.env.VERCEL === '1' || process.env.VERCEL === 'true';
  const dir = isServerless
    ? path.join(os.tmpdir(), 'syntecx-uploads')
    : path.resolve(process.cwd(), 'uploads');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export async function persistUploadedFile(file: Express.Multer.File): Promise<{
  url: string;
  name: string;
  mimeType: string;
  size: number;
}> {
  const ext = ALLOWED_MIME_TO_EXT[file.mimetype];
  if (!ext) {
    throw new AppError('Unsupported file type', 400, 'INVALID_FILE_TYPE');
  }

  const cloudinary = getCloudinary();
  if (cloudinary && file.mimetype.startsWith('image/')) {
    const result = await new Promise<{ secure_url: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'syntecx-chat',
          resource_type: 'image',
        },
        (error, res) => {
          if (error || !res) {
            reject(error || new Error('Cloudinary upload failed'));
            return;
          }
          resolve(res);
        }
      );
      stream.end(file.buffer);
    });

    return {
      url: result.secure_url,
      name: path.basename(file.originalname).slice(0, 140),
      mimeType: file.mimetype,
      size: file.size,
    };
  }

  const uploadsDir = getUploadsDirectory();
  const safeFilename = `${crypto.randomUUID()}${ext}`;
  const destination = path.resolve(uploadsDir, safeFilename);
  if (!destination.startsWith(uploadsDir + path.sep)) {
    throw new AppError('Invalid file destination', 400);
  }

  fs.writeFileSync(destination, file.buffer);
  return {
    url: `/api/uploads/${safeFilename}`,
    name: path.basename(file.originalname).slice(0, 140),
    mimeType: file.mimetype,
    size: file.size,
  };
}
