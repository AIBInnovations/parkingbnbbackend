const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const upload = require('../utils/fileUpload');
const { uploadBuffer } = require('../utils/cloudinary');
const { success, error } = require('../utils/responseHelper');
const errorCodes = require('../utils/errorCodes');

router.post('/', protect, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return error(res, errorCodes.REQ_VALIDATION, 400, 'No file uploaded');
    }

    const result = await uploadBuffer(req.file.buffer, { resourceType: 'image' });

    return success(
      res,
      {
        url: result.secure_url,
        public_id: result.public_id,
        format: result.format,
        width: result.width,
        height: result.height,
        bytes: result.bytes,
        resource_type: result.resource_type,
        filename: req.file.originalname,
        mime_type: req.file.mimetype,
      },
      null,
      201
    );
  } catch (err) {
    console.error('Upload error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error uploading file');
  }
});

router.use((err, req, res, next) => {
  if (err.message === 'INVALID_FILE_TYPE') {
    return error(res, errorCodes.UPLOAD_INVALID_TYPE, 400, 'Only JPEG, PNG, and WEBP images are allowed');
  }
  if (err.code === 'LIMIT_FILE_SIZE') {
    return error(res, errorCodes.UPLOAD_TOO_LARGE, 400, 'File size exceeds 10MB limit');
  }
  next(err);
});

module.exports = router;
