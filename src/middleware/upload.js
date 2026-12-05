const multer = require('multer');
const path = require('path');
const crypto = require('crypto');

const allowed = new Map([['image/jpeg', '.jpg'], ['image/png', '.png'], ['image/webp', '.webp']]);
const storage = multer.diskStorage({
  destination: path.join(__dirname, '../../uploads'),
  filename: (req, file, done) => done(null, `${crypto.randomUUID()}${allowed.get(file.mimetype) || ''}`)
});
module.exports = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, done) => allowed.has(file.mimetype) ? done(null, true) : done(Object.assign(new Error('Only JPEG, PNG, or WebP images are allowed'), { status: 400 }))
});
