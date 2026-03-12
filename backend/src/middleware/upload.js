import multer           from 'multer';
import path, { join }   from 'path';
import { fileURLToPath } from 'url';
import { dirname }       from 'path';

// =============================================================================
// Upload Middleware  (SRP — this file only handles file storage and validation)
//
// Stores uploaded images to /uploads with a timestamp-based filename.
// Rejects anything that is not a jpg or png (TC-05.2 file type validation).
// =============================================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png']);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, join(__dirname, '..', '..', 'uploads'));
  },
  filename: (_req, file, cb) => {
    const ext      = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  },
});

function fileFilter(_req, file, cb) {
  if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only jpg and png images are allowed'), false);
  }
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
});

export default upload;
