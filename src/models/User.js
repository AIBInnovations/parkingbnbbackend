const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    lowercase: true,
    trim: true,
    sparse: true
  },
  phone: {
    type: String,
    trim: true,
    sparse: true,
    set: (v) => {
      if (!v) return v;
      let d = String(v).replace(/\D/g, '');
      if (d.startsWith('91') && d.length === 12) d = d.slice(2);
      if (d.startsWith('0') && d.length === 11) d = d.slice(1);
      return d.length === 10 ? d : v; // fall back to raw if unrecognized format
    }
  },
  password_hash: {
    type: String,
    select: false
  },
  first_name: {
    type: String,
    trim: true,
    default: ''
  },
  last_name: {
    type: String,
    trim: true,
    default: ''
  },
  profile_picture_url: {
    type: String,
    default: null
  },
  user_type: {
    type: String,
    enum: ['user', 'owner', 'admin'],
    default: 'user'
  },
  auth_method: {
    type: String,
    enum: ['password', 'otp'],
    default: 'otp'
  },
  onboarding_step: {
    type: String,
    enum: ['auth_complete', 'profile_setup', 'kyc_submitted', 'completed'],
    default: 'auth_complete'
  },
  terms_accepted_at: {
    type: Date
  },

  // Profile fields
  legal_name: {
    type: String,
    trim: true
  },
  alternate_phone: {
    type: String,
    trim: true
  },
  date_of_birth: {
    type: Date
  },

  // Address
  address_line1: {
    type: String,
    trim: true
  },
  address_line2: {
    type: String,
    trim: true
  },
  city: {
    type: String,
    trim: true
  },
  state: {
    type: String,
    trim: true
  },
  pincode: {
    type: String,
    trim: true
  },
  country: {
    type: String,
    trim: true,
    default: 'IN'
  },
  landmark: {
    type: String,
    trim: true
  },
  location_lat: {
    type: Number
  },
  location_lng: {
    type: Number
  },

  // Preferences
  preferred_language: {
    type: String,
    default: 'en'
  },
  notification_booking: {
    type: Boolean,
    default: true
  },
  notification_payout: {
    type: Boolean,
    default: true
  },
  notification_promotion: {
    type: Boolean,
    default: false
  },
  time_format: {
    type: String,
    enum: ['12h', '24h'],
    default: '12h'
  },

  // Verification & auth
  is_verified: {
    type: Boolean,
    default: false
  },
  is_active: {
    type: Boolean,
    default: true
  },
  verification_token: {
    type: String,
    select: false
  },
  verification_token_expiry: {
    type: Date,
    select: false
  },
  reset_password_token: {
    type: String,
    select: false
  },
  reset_password_expiry: {
    type: Date,
    select: false
  },
  last_login: {
    type: Date
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
});

// Sparse unique indexes — allow null but enforce uniqueness when present
userSchema.index({ email: 1 }, { unique: true, sparse: true });
userSchema.index({ phone: 1 }, { unique: true, sparse: true });

// Note: Password hashing is done in the controller, not here
// This prevents double-hashing issues

// Method to compare password
userSchema.methods.comparePassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password_hash);
};

module.exports = mongoose.model('User', userSchema);
