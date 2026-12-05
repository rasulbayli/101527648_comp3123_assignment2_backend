const { validationResult } = require('express-validator');
const { log } = require('../utils/logger');
const fs = require('fs/promises');

module.exports = (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();
  const details = errors.array().map(({ path, msg }) => ({ field: path, message: msg }));
  log('warn', 'Validation failure', { path: req.path, fields: details.map(e => e.field) });
  if (req.file) fs.unlink(req.file.path).catch(() => {});
  res.status(400).json({ error: 'Validation failed', details });
};
