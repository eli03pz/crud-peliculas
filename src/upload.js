const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const multer = require('multer');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const UPLOAD_DIR = path.join(PUBLIC_DIR, 'uploads');
const MAX_POSTER_BYTES = 2 * 1024 * 1024;

const EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, done) =>
      done(null, `${crypto.randomUUID()}${EXTENSIONS[file.mimetype]}`),
  }),
  limits: { fileSize: MAX_POSTER_BYTES, files: 1 },
  fileFilter: (_req, file, done) => {
    if (EXTENSIONS[file.mimetype]) return done(null, true);
    const error = new Error('El poster debe ser una imagen JPG, PNG o WEBP');
    error.code = 'INVALID_IMAGE';
    done(error);
  },
});

/** Ruta publica (relativa) con la que se guarda y sirve un poster subido. */
function posterPath(file) {
  return `uploads/${file.filename}`;
}

/** Borra el archivo de un poster subido. Los posters de ejemplo no se tocan. */
function removePoster(poster) {
  if (!poster || !poster.startsWith('uploads/')) return;
  const file = path.join(UPLOAD_DIR, path.basename(poster));
  fs.unlink(file, () => {});
}

module.exports = { upload, posterPath, removePoster, MAX_POSTER_BYTES };
