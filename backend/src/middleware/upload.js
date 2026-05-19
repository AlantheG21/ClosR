import multer from 'multer';

// =============================================================================
// Upload Middleware  (SRP — this file only handles file validation)
//
// Keeps the uploaded file in memory (buffer) so the route handler can stream
// it directly to Supabase Storage. Rejects anything that is not jpg or png.
// =============================================================================

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png']);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function fileFilter(_req, file, cb) {
  if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only jpg and png images are allowed'), false);
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
});

export default upload;
