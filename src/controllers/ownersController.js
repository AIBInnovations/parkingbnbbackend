/**
 * Owners Controller
 * Handles owner registration, KYC verification, and earnings management
 */

const Owner = require('../models/Owner');
const User = require('../models/User');
const Booking = require('../models/Booking');
const ParkingSpace = require('../models/ParkingSpace');
const { success, error, paginationMeta } = require('../utils/responseHelper');
const errorCodes = require('../utils/errorCodes');
const { isValidIndianPhone, normalizeIndianPhone } = require('../utils/validators');

/**
 * @desc    Register as owner (upgrade from user)
 * @route   POST /api/owners/register
 * @access  Private
 */
exports.registerOwner = async (req, res, next) => {
  try {
    const {
      owner_type = 'individual',
      business_name,
      payout_bank_account,
      payout_method = 'bank_transfer'
    } = req.body;

    // Check if user exists
    const user = await User.findById(req.user._id);
    if (!user) {
      return error(res, errorCodes.NOT_FOUND, 404, 'User not found');
    }

    // Check if user is already an owner
    const existingOwner = await Owner.findOne({ user_id: req.user._id });
    if (existingOwner) {
      return error(res, errorCodes.BIZ_CONFLICT, 409, 'User is already registered as an owner');
    }

    // Validate business name for non-individual types
    if ((owner_type === 'business' || owner_type === 'property_manager') && !business_name) {
      return error(res, errorCodes.REQ_VALIDATION, 400, 'Business name is required for business/property manager types');
    }

    // Create owner profile
    const owner = await Owner.create({
      user_id: req.user._id,
      owner_type,
      business_name,
      payout_bank_account,
      payout_method,
      total_earnings: 0,
      average_rating: 0,
      is_verified: false
    });

    // Update user type to owner
    user.user_type = 'owner';
    await user.save();

    return success(res, { owner }, null, 201);
  } catch (err) {
    console.error('Register owner error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error registering as owner');
  }
};

/**
 * @desc    Get owner profile
 * @route   GET /api/owners/:id
 * @access  Private/Owner or Admin
 */
exports.getOwnerById = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Get owner profile
    const owner = await Owner.findById(id).populate('user_id', 'email first_name last_name phone_number');

    if (!owner) {
      return error(res, errorCodes.NOT_FOUND, 404, 'Owner not found');
    }

    // Check authorization - user must be the owner or admin
    if (owner.user_id._id.toString() !== req.user._id.toString() && req.user.user_type !== 'admin') {
      return error(res, errorCodes.AUTH_FORBIDDEN, 403, 'Not authorized to view this owner profile');
    }

    return success(res, { owner });
  } catch (err) {
    console.error('Get owner by ID error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error fetching owner profile');
  }
};

/**
 * @desc    Update owner profile
 * @route   PUT /api/owners/:id
 * @access  Private/Owner
 */
exports.updateOwner = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      owner_type,
      business_name,
      payout_bank_account,
      payout_method
    } = req.body;

    // Get owner profile
    const owner = await Owner.findById(id);

    if (!owner) {
      return error(res, errorCodes.NOT_FOUND, 404, 'Owner not found');
    }

    // Check authorization - user must be the owner or admin
    if (owner.user_id.toString() !== req.user._id.toString() && req.user.user_type !== 'admin') {
      return error(res, errorCodes.AUTH_FORBIDDEN, 403, 'Not authorized to update this owner profile');
    }

    // Validate business name for non-individual types
    if ((owner_type === 'business' || owner_type === 'property_manager') && !business_name && !owner.business_name) {
      return error(res, errorCodes.REQ_VALIDATION, 400, 'Business name is required for business/property manager types');
    }

    // Update fields
    if (owner_type) owner.owner_type = owner_type;
    if (business_name) owner.business_name = business_name;
    if (payout_bank_account) owner.payout_bank_account = payout_bank_account;
    if (payout_method) owner.payout_method = payout_method;

    await owner.save();

    return success(res, { owner });
  } catch (err) {
    console.error('Update owner error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error updating owner profile');
  }
};

/**
 * @desc    Submit KYC documents
 * @route   POST /api/owners/:id/kyc
 * @access  Private/Owner
 */
exports.submitKYC = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { kyc_document_type, kyc_document_number } = req.body;

    // Get owner profile
    const owner = await Owner.findById(id);

    if (!owner) {
      return error(res, errorCodes.NOT_FOUND, 404, 'Owner not found');
    }

    // Check authorization - user must be the owner
    if (owner.user_id.toString() !== req.user._id.toString() && req.user.user_type !== 'admin') {
      return error(res, errorCodes.AUTH_FORBIDDEN, 403, 'Not authorized to submit KYC for this owner');
    }

    // Validate KYC data
    if (!kyc_document_type || !kyc_document_number) {
      return error(res, errorCodes.REQ_VALIDATION, 400, 'KYC document type and number are required');
    }

    // In a real application, this would store KYC documents and trigger verification
    // For now, we'll just store basic info
    owner.kyc_document_type = kyc_document_type;
    owner.kyc_document_number = kyc_document_number;
    owner.kyc_submitted_at = new Date();
    owner.is_verified = false; // Reset verification status on new submission

    await owner.save();

    return success(res, {
      message: 'KYC documents submitted successfully',
      owner
    });
  } catch (err) {
    console.error('Submit KYC error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error submitting KYC documents');
  }
};

/**
 * @desc    Verify KYC (admin only)
 * @route   PUT /api/owners/:id/verify-kyc
 * @access  Private/Admin
 */
exports.verifyKYC = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { is_verified, verification_notes } = req.body;

    // Admin check
    if (req.user.user_type !== 'admin') {
      return error(res, errorCodes.AUTH_FORBIDDEN, 403, 'Only admins can verify KYC');
    }

    // Get owner profile
    const owner = await Owner.findById(id);

    if (!owner) {
      return error(res, errorCodes.NOT_FOUND, 404, 'Owner not found');
    }

    // Update verification status
    owner.is_verified = is_verified !== undefined ? is_verified : true;
    owner.kyc_verified_at = new Date();
    owner.kyc_verification_notes = verification_notes || '';

    await owner.save();

    return success(res, {
      message: `Owner KYC ${owner.is_verified ? 'verified' : 'rejected'} successfully`,
      owner
    });
  } catch (err) {
    console.error('Verify KYC error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error verifying KYC');
  }
};

/**
 * @desc    Update own profile (User + Owner fields)
 * @route   PUT /api/owners/me/profile
 * @access  Private
 */
exports.updateMyProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return error(res, errorCodes.USER_NOT_FOUND, 404, 'User not found');
    }

    const owner = await Owner.findOne({ user_id: req.user._id });
    if (!owner) {
      return error(res, errorCodes.NOT_FOUND, 404, 'Owner profile not found');
    }

    // User-level fields
    const userFields = [
      'legal_name', 'email', 'phone', 'alternate_phone',
      'profile_picture_url', 'date_of_birth',
      'address_line1', 'address_line2', 'city', 'state', 'pincode', 'country', 'landmark',
      'location_lat', 'location_lng',
      'preferred_language', 'notification_booking', 'notification_payout',
      'notification_promotion', 'time_format'
    ];

    // Owner-level fields
    const ownerFields = [
      'owner_type', 'business_name', 'role_designation', 'registration_id', 'land_label'
    ];

    // Validate required fields
    const errors = [];
    if (req.body.legal_name !== undefined && !req.body.legal_name.trim()) {
      errors.push({ field: 'legal_name', message: 'Legal name is required' });
    }
    if (req.body.email !== undefined && !req.body.email.trim()) {
      errors.push({ field: 'email', message: 'Email is required' });
    }
    if (req.body.phone !== undefined) {
      if (!req.body.phone.trim()) {
        errors.push({ field: 'phone', message: 'Phone is required' });
      } else {
        const normalized = normalizeIndianPhone(req.body.phone);
        if (!normalized) {
          errors.push({ field: 'phone', message: 'Enter a valid 10-digit Indian phone number' });
        } else {
          req.body.phone = normalized; // normalize in-place before any further processing
        }
      }
    }

    // Validate conditional fields based on owner_type
    const ownerType = req.body.owner_type || owner.owner_type;
    const needsBusinessName = ['commercial_property', 'industrial_facility', 'residential_community', 'business', 'property_manager'];
    if (needsBusinessName.includes(ownerType) && req.body.business_name !== undefined && !req.body.business_name.trim()) {
      errors.push({ field: 'business_name', message: 'Business name is required for this owner type' });
    }
    if (ownerType === 'empty_land' && req.body.land_label !== undefined && !req.body.land_label.trim()) {
      errors.push({ field: 'land_label', message: 'Land label is required for empty land type' });
    }

    // Normalize alternate_phone if provided
    if (req.body.alternate_phone) {
      const normalizedAlt = normalizeIndianPhone(req.body.alternate_phone);
      if (!normalizedAlt) {
        errors.push({ field: 'alternate_phone', message: 'Enter a valid 10-digit Indian phone number' });
      } else {
        req.body.alternate_phone = normalizedAlt;
      }
    }

    if (errors.length > 0) {
      return error(res, errorCodes.REQ_VALIDATION, 400, 'Validation failed', errors);
    }

    // Check email uniqueness if changing
    if (req.body.email && req.body.email.toLowerCase() !== (user.email || '').toLowerCase()) {
      const existing = await User.findOne({ email: req.body.email.toLowerCase(), _id: { $ne: user._id } });
      if (existing) {
        return error(res, errorCodes.REQ_DUPLICATE, 409, 'Email already in use', { field: 'email' });
      }
    }

    // Check phone uniqueness if changing (phone already normalized above)
    if (req.body.phone && req.body.phone !== user.phone) {
      const existing = await User.findOne({ phone: req.body.phone, _id: { $ne: user._id } });
      if (existing) {
        return error(res, errorCodes.REQ_DUPLICATE, 409, 'Phone number already in use', { field: 'phone' });
      }
    }

    // Update user fields
    for (const field of userFields) {
      if (req.body[field] !== undefined) {
        user[field] = req.body[field];
      }
    }

    // Update first_name/last_name from legal_name if provided
    if (req.body.legal_name) {
      const parts = req.body.legal_name.trim().split(/\s+/);
      user.first_name = parts[0] || '';
      user.last_name = parts.slice(1).join(' ') || '';
    }

    // Advance onboarding step
    if (user.onboarding_step === 'auth_complete') {
      user.onboarding_step = 'profile_setup';
    }

    await user.save();

    // Update owner fields
    for (const field of ownerFields) {
      if (req.body[field] !== undefined) {
        owner[field] = req.body[field];
      }
    }
    await owner.save();

    // Build response (exclude sensitive fields)
    const userResponse = user.toObject();
    delete userResponse.password_hash;
    delete userResponse.verification_token;
    delete userResponse.verification_token_expiry;
    delete userResponse.reset_password_token;
    delete userResponse.reset_password_expiry;

    return success(res, { user: userResponse, owner });
  } catch (err) {
    console.error('Update profile error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error updating profile');
  }
};

/**
 * @desc    Submit KYC (rich subdocuments from owner app)
 * @route   PUT /api/owners/me/kyc
 * @access  Private/Owner
 */
exports.submitMyKyc = async (req, res, next) => {
  try {
    const owner = await Owner.findOne({ user_id: req.user._id });
    if (!owner) {
      return error(res, errorCodes.NOT_FOUND, 404, 'Owner profile not found');
    }

    let { kyc_personal, kyc_identity, kyc_address, kyc_bank } = req.body;
    const sameAsProfile = !!req.body.kyc_address_same_as_profile;

    // When the merged-onboarding "Same as my address" checkbox is set, the
    // client doesn't send a kyc_address payload — we copy from the user's
    // saved profile address instead. The
    // proof_document_url is still read from any kyc_address the client
    // *did* send (since the proof doc is required regardless of address).
    if (sameAsProfile) {
      const profileUser = await User.findById(req.user._id).lean();
      if (!profileUser) {
        return error(res, errorCodes.USER_NOT_FOUND, 404, 'User not found');
      }
      // Reject early with a specific message — otherwise the generic
      // kyc_address validator below fires with "Address required" and the
      // user (who just checked the same-as-profile box) has no idea why.
      const missingProfileFields = [];
      if (!profileUser.address_line1) missingProfileFields.push('address_line1');
      if (!profileUser.city)          missingProfileFields.push('city');
      if (!profileUser.state)         missingProfileFields.push('state');
      if (!profileUser.pincode)       missingProfileFields.push('pincode');
      if (missingProfileFields.length > 0) {
        return error(
          res,
          errorCodes.REQ_VALIDATION,
          400,
          'Profile address is incomplete. Uncheck "same as my address" and enter your address proof manually, or update your profile first.',
          [{ field: 'kyc_address_same_as_profile', missingProfileFields }],
        );
      }
      kyc_address = {
        address_line1: profileUser.address_line1,
        address_line2: profileUser.address_line2,
        city: profileUser.city,
        state: profileUser.state,
        postal_code: profileUser.pincode,
        country: profileUser.country || 'IN',
        proof_document_url: req.body.kyc_address?.proof_document_url,
      };
    }

    // Validate all sections are present
    const errors = [];
    if (!kyc_personal || !kyc_personal.full_name || !kyc_personal.date_of_birth || !kyc_personal.phone) {
      errors.push({ field: 'kyc_personal', message: 'Personal details (name, DOB, phone) are required' });
    } else {
      const normalizedKycPhone = normalizeIndianPhone(kyc_personal.phone);
      if (!normalizedKycPhone) {
        errors.push({ field: 'kyc_personal.phone', message: 'Enter a valid 10-digit Indian phone number' });
      } else {
        kyc_personal.phone = normalizedKycPhone;
      }
    }
    if (!kyc_identity || !kyc_identity.document_type || !kyc_identity.document_number || !kyc_identity.front_image_url) {
      errors.push({ field: 'kyc_identity', message: 'Identity proof (type, number, front image) is required' });
    }
    if (kyc_identity && kyc_identity.document_type !== 'passport' && !kyc_identity.back_image_url) {
      errors.push({ field: 'kyc_identity.back_image_url', message: 'Back image is required for this document type' });
    }
    if (!kyc_address || !kyc_address.address_line1 || !kyc_address.city || !kyc_address.state || !kyc_address.postal_code) {
      errors.push({ field: 'kyc_address', message: 'Address (line1, city, state, postal code) is required' });
    }
    if (!kyc_bank || !kyc_bank.account_holder_name || !kyc_bank.account_number || !kyc_bank.ifsc_code) {
      errors.push({ field: 'kyc_bank', message: 'Bank details (holder name, account number, IFSC) are required' });
    }

    if (errors.length > 0) {
      return error(res, errorCodes.REQ_VALIDATION, 400, 'KYC validation failed', errors);
    }

    // Update KYC subdocuments
    owner.kyc_personal = kyc_personal;
    owner.kyc_identity = kyc_identity;
    owner.kyc_address = kyc_address;
    owner.kyc_bank = kyc_bank;
    // TODO: TESTING ONLY — remove this block before production.
    // Auto-approve KYC on submission so the listing flow is unblocked during testing.
    owner.kyc_status = 'verified';
    owner.kyc_submitted_at = new Date();
    owner.kyc_verified_at = new Date();
    owner.kyc_rejection_reason = null;

    // Also populate legacy flat fields for compatibility
    owner.kyc_document_type = kyc_identity.document_type;
    owner.kyc_document_number = kyc_identity.document_number;

    await owner.save();

    // Advance onboarding step to completed since KYC is auto-approved
    const user = await User.findById(req.user._id);
    if (user && user.onboarding_step !== 'completed') {
      user.onboarding_step = 'completed';
      await user.save();
    }

    return success(res, {
      message: 'KYC submitted successfully',
      owner
    });
  } catch (err) {
    console.error('Submit KYC error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error submitting KYC');
  }
};

/**
 * @desc    Save KYC draft (partial, no validation)
 * @route   PUT /api/owners/me/kyc/draft
 * @access  Private/Owner
 */
exports.saveKycDraft = async (req, res, next) => {
  try {
    const owner = await Owner.findOne({ user_id: req.user._id });
    if (!owner) {
      return error(res, errorCodes.NOT_FOUND, 404, 'Owner profile not found');
    }

    const { kyc_personal, kyc_identity, kyc_address, kyc_bank } = req.body;

    // Save whatever is provided without validation
    if (kyc_personal) owner.kyc_personal = { ...owner.kyc_personal?.toObject?.() || {}, ...kyc_personal };
    if (kyc_identity) owner.kyc_identity = { ...owner.kyc_identity?.toObject?.() || {}, ...kyc_identity };
    if (kyc_address) owner.kyc_address = { ...owner.kyc_address?.toObject?.() || {}, ...kyc_address };
    if (kyc_bank) owner.kyc_bank = { ...owner.kyc_bank?.toObject?.() || {}, ...kyc_bank };

    if (owner.kyc_status === 'not_started') {
      owner.kyc_status = 'draft';
    }

    await owner.save();

    return success(res, { message: 'KYC draft saved', owner });
  } catch (err) {
    console.error('Save KYC draft error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error saving KYC draft');
  }
};

/**
 * @desc    Get owner earnings summary
 * @route   GET /api/owners/:id/earnings
 * @access  Private/Owner
 */
exports.getEarnings = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { start_date, end_date } = req.query;

    // Get owner profile
    const owner = await Owner.findById(id);

    if (!owner) {
      return error(res, errorCodes.NOT_FOUND, 404, 'Owner not found');
    }

    // Check authorization - user must be the owner or admin
    if (owner.user_id.toString() !== req.user._id.toString() && req.user.user_type !== 'admin') {
      return error(res, errorCodes.AUTH_FORBIDDEN, 403, 'Not authorized to view earnings for this owner');
    }

    // Build date filter
    const dateFilter = {};
    if (start_date) {
      dateFilter.$gte = new Date(start_date);
    }
    if (end_date) {
      dateFilter.$lte = new Date(end_date);
    }

    // Build booking filter
    const bookingFilter = {
      owner_id: id,
      payment_status: 'paid'
    };

    if (Object.keys(dateFilter).length > 0) {
      bookingFilter.created_at = dateFilter;
    }

    // Get earnings data
    const bookings = await Booking.find(bookingFilter)
      .select('total_amount created_at booking_number status')
      .sort({ created_at: -1 });

    // Calculate totals
    const total_earnings = bookings.reduce((sum, booking) => sum + booking.total_amount, 0);
    const total_bookings = bookings.length;

    // Calculate average booking value
    const average_booking_value = total_bookings > 0 ? total_earnings / total_bookings : 0;

    // Get pending earnings (confirmed but not yet paid)
    const pendingBookings = await Booking.find({
      owner_id: id,
      payment_status: 'pending',
      status: { $in: ['confirmed', 'active'] }
    });

    const pending_earnings = pendingBookings.reduce((sum, booking) => sum + booking.total_amount, 0);

    const earnings_summary = {
      total_earnings: Math.round(total_earnings * 100) / 100,
      pending_earnings: Math.round(pending_earnings * 100) / 100,
      total_bookings,
      average_booking_value: Math.round(average_booking_value * 100) / 100,
      earnings_breakdown: bookings.map(b => ({
        booking_number: b.booking_number,
        amount: b.total_amount,
        status: b.status,
        date: b.created_at
      }))
    };

    return success(res, { earnings_summary });
  } catch (err) {
    console.error('Get earnings error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error fetching earnings');
  }
};

/**
 * @desc    Get owner statistics
 * @route   GET /api/owners/:id/stats
 * @access  Private/Owner
 */
exports.getOwnerStats = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Get owner profile
    const owner = await Owner.findById(id);

    if (!owner) {
      return error(res, errorCodes.NOT_FOUND, 404, 'Owner not found');
    }

    // Check authorization - user must be the owner or admin
    if (owner.user_id.toString() !== req.user._id.toString() && req.user.user_type !== 'admin') {
      return error(res, errorCodes.AUTH_FORBIDDEN, 403, 'Not authorized to view stats for this owner');
    }

    // Get parking spaces count
    const total_spaces = await ParkingSpace.countDocuments({ owner_id: id });
    const active_spaces = await ParkingSpace.countDocuments({ owner_id: id, is_available: true });

    // Get bookings stats
    const total_bookings = await Booking.countDocuments({ owner_id: id });
    const active_bookings = await Booking.countDocuments({
      owner_id: id,
      status: 'active'
    });
    const completed_bookings = await Booking.countDocuments({
      owner_id: id,
      status: 'completed'
    });
    const cancelled_bookings = await Booking.countDocuments({
      owner_id: id,
      status: 'cancelled'
    });

    // Get revenue stats
    const paidBookings = await Booking.find({
      owner_id: id,
      payment_status: 'paid'
    }).select('total_amount');

    const total_revenue = paidBookings.reduce((sum, booking) => sum + booking.total_amount, 0);

    // Calculate occupancy rate (completed bookings / total bookings)
    const occupancy_rate = total_bookings > 0 ? (completed_bookings / total_bookings) * 100 : 0;

    // Get this month's stats
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const monthly_bookings = await Booking.countDocuments({
      owner_id: id,
      created_at: { $gte: startOfMonth }
    });

    const monthlyPaidBookings = await Booking.find({
      owner_id: id,
      payment_status: 'paid',
      created_at: { $gte: startOfMonth }
    }).select('total_amount');

    const monthly_revenue = monthlyPaidBookings.reduce((sum, booking) => sum + booking.total_amount, 0);

    const stats = {
      // Space stats
      total_spaces,
      active_spaces,
      inactive_spaces: total_spaces - active_spaces,

      // Booking stats
      total_bookings,
      active_bookings,
      completed_bookings,
      cancelled_bookings,

      // Revenue stats
      total_revenue: Math.round(total_revenue * 100) / 100,
      monthly_revenue: Math.round(monthly_revenue * 100) / 100,
      monthly_bookings,

      // Performance metrics
      average_rating: owner.average_rating,
      occupancy_rate: Math.round(occupancy_rate * 100) / 100,

      // Verification status
      is_verified: owner.is_verified
    };

    return success(res, { stats });
  } catch (err) {
    console.error('Get owner stats error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error fetching owner stats');
  }
};

/**
 * @desc    Get all owners (admin only)
 * @route   GET /api/owners
 * @access  Private/Admin
 */
exports.getAllOwners = async (req, res, next) => {
  try {
    // Admin check
    if (req.user.user_type !== 'admin') {
      return error(res, errorCodes.AUTH_FORBIDDEN, 403, 'Only admins can view all owners');
    }

    const { page = 1, limit = 20, is_verified, owner_type, search } = req.query;
    const validPage = Math.max(1, parseInt(page));
    const validLimit = Math.min(100, Math.max(1, parseInt(limit)));

    // Build filter
    const filter = {};

    // Filter by verification status
    if (is_verified !== undefined) {
      filter.is_verified = is_verified === 'true';
    }

    // Filter by owner type
    if (owner_type) {
      filter.owner_type = owner_type;
    }

    // Get total count
    const total = await Owner.countDocuments(filter);

    // Get owners with pagination
    let query = Owner.find(filter)
      .populate('user_id', 'email first_name last_name phone_number')
      .sort({ created_at: -1 })
      .skip((validPage - 1) * validLimit)
      .limit(validLimit);

    const owners = await query;

    // If search query provided, filter by name/email
    let filteredOwners = owners;
    if (search) {
      const searchLower = search.toLowerCase();
      filteredOwners = owners.filter(owner => {
        const user = owner.user_id;
        const businessName = owner.business_name ? owner.business_name.toLowerCase() : '';
        const firstName = user.first_name ? user.first_name.toLowerCase() : '';
        const lastName = user.last_name ? user.last_name.toLowerCase() : '';
        const email = user.email ? user.email.toLowerCase() : '';

        return businessName.includes(searchLower) ||
               firstName.includes(searchLower) ||
               lastName.includes(searchLower) ||
               email.includes(searchLower);
      });
    }

    const meta = paginationMeta(validPage, validLimit, total);

    return success(res, { owners: filteredOwners }, meta);
  } catch (err) {
    console.error('Get all owners error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error fetching owners');
  }
};
