const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema({
  identifier: {
    type: String,
    required: true,
    trim: true,
    lowercase: true
  },
  channel: {
    type: String,
    enum: ['sms', 'email'],
    required: true
  },
  code: {
    type: String,
    required: true
  },
  expires_at: {
    type: Date,
    required: true
  },
  attempts: {
    type: Number,
    default: 0,
    max: 3
  },
  is_used: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: false }
});

// Auto-delete expired OTPs
otpSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

// Efficient lookup for active OTPs
otpSchema.index({ identifier: 1, is_used: 1 });

module.exports = mongoose.model('Otp', otpSchema);
