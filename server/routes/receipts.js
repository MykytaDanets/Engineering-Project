const express = require('express');
const multer = require('multer');
const authMiddleware = require('../middleware/auth');
const limits = require('../middleware/limits');
const { loadScope } = require('../middleware/access');
const receipts = require('../services/receipts');
const { notifyChange } = require('../services/realtime');
const { ApiError } = require('../utils/apiError');

const router = express.Router();
router.use(authMiddleware, loadScope);

const MAX_PHOTO_MB = 8;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, IMAGE_TYPES.includes(file.mimetype)),
});

function uploadPhoto(req, res, next) {
  upload.single('photo')(req, res, (err) => {
    if (err)
      return next(
        new ApiError(400, err.code === 'LIMIT_FILE_SIZE' ? `Photo is too large (max ${MAX_PHOTO_MB} MB)` : err.message),
      );
    if (!req.file) return next(new ApiError(400, 'Upload a JPEG, PNG or WebP photo of the receipt.'));
    next();
  });
}

// POST /api/receipts/scan
router.post('/scan', limits.scan, uploadPhoto, async (req, res) => {
  res.json(await receipts.scanReceipt(req.user, req.household, req.file));
});

// POST /api/receipts/confirm
router.post('/confirm', async (req, res) => {
  const result = await receipts.confirmReceipt(req.userId, req.dataId, req.body);
  notifyChange(req, 'pantry');
  res.json(result);
});

module.exports = router;
