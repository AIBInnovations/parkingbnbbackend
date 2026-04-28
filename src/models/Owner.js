const mongoose = require('mongoose');

// KYC subdocument schemas
const kycPersonalSchema = new mongoose.Schema({
  full_name: { type: String, trim: true },
  date_of_birth: { type: String, trim: true },
  phone: { type: String, trim: true },
  email: { type: String, trim: true, lowercase: true }
}, { _id: false });

const kycIdentitySchema = new mongoose.Schema({
  document_type: {
    type: String,
    enum: ['national_id', 'passport', 'drivers_license'],
    trim: true
  },
  document_number: { type: String, trim: true },
  front_image_url: { type: String },
  back_image_url: { type: String },
  selfie_image_url: { type: String }
}, { _id: false });

const kycAddressSchema = new mongoose.Schema({
  address_line1: { type: String, trim: true },
  address_line2: { type: String, trim: true },
  city: { type: String, trim: true },
  state: { type: String, trim: true },
  postal_code: { type: String, trim: true },
  country: { type: String, trim: true, default: 'IN' },
  proof_document_url: { type: String }
}, { _id: false });

const kycBankSchema = new mongoose.Schema({
  account_holder_name: { type: String, trim: true },
  account_number: { type: String, trim: true },
  ifsc_code: { type: String, trim: true },
  bank_name: { type: String, trim: true }
}, { _id: false });

const ownerSchema = new mongoose.Schema({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
    index: true
  },
  owner_type: {
    type: String,
    required: true,
    enum: [
      'individual', 'business', 'property_manager',
      'residential_community', 'commercial_property',
      'industrial_facility', 'empty_land'
    ],
    default: 'individual',
    trim: true
  },
  business_name: {
    type: String,
    trim: true
  },
  role_designation: {
    type: String,
    trim: true
  },
  registration_id: {
    type: String,
    trim: true
  },
  land_label: {
    type: String,
    trim: true
  },
  payout_bank_account: {
    type: String,
    trim: true
  },
  payout_method: {
    type: String,
    enum: ['bank_transfer', 'paypal', 'stripe', 'check'],
    default: 'bank_transfer',
    trim: true
  },
  total_earnings: {
    type: Number,
    default: 0,
    min: 0
  },
  average_rating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },
  is_verified: {
    type: Boolean,
    default: false
  },

  // Legacy flat KYC fields (kept for appParking/admin compatibility)
  kyc_document_type: {
    type: String,
    trim: true
  },
  kyc_document_number: {
    type: String,
    trim: true
  },
  kyc_submitted_at: {
    type: Date
  },
  kyc_verified_at: {
    type: Date
  },
  kyc_verification_notes: {
    type: String,
    trim: true
  },

  // Rich KYC subdocuments (used by owner app)
  kyc_status: {
    type: String,
    enum: ['not_started', 'draft', 'submitted', 'verified', 'rejected'],
    default: 'not_started'
  },
  kyc_rejection_reason: {
    type: String,
    trim: true
  },
  kyc_personal: {
    type: kycPersonalSchema
  },
  kyc_identity: {
    type: kycIdentitySchema
  },
  kyc_address: {
    type: kycAddressSchema
  },
  kyc_bank: {
    type: kycBankSchema
  }
}, {
  timestamps: { createdAt: 'created_at', updatedAt: false }
});

// Index for efficient queries
ownerSchema.index({ is_verified: 1 });
ownerSchema.index({ average_rating: -1 });

module.exports = mongoose.model('Owner', ownerSchema);
