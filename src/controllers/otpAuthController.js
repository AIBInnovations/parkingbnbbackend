const bcrypt = require('bcryptjs');
const Otp = require('../models/Otp');
const User = require('../models/User');
const Owner = require('../models/Owner');
const generateToken = require('../utils/generateToken');
const { success, error } = require('../utils/responseHelper');
const { isValidEmail, isValidIndianPhone, isValidOtp } = require('../utils/validators');
const errorCodes = require('../utils/errorCodes');

// In-memory rate limit store (replace with Redis in production)
const otpSendCounts = new Map();
const OTP_RATE_LIMIT = 5; // max sends per identifier per hour
const OTP_RATE_WINDOW = 60 * 60 * 1000; // 1 hour

/**
 * Generate a random 4-digit OTP
 */
const generateOtp = () => {
  return Math.floor(1000 + Math.random() * 9000).toString();
};

/**
 * Check rate limit for OTP sends
 */
const checkRateLimit = (identifier) => {
  const now = Date.now();
  const key = identifier.toLowerCase();
  const record = otpSendCounts.get(key);

  if (!record || (now - record.windowStart) > OTP_RATE_WINDOW) {
    otpSendCounts.set(key, { count: 1, windowStart: now });
    return true;
  }

  if (record.count >= OTP_RATE_LIMIT) {
    return false;
  }

  record.count++;
  return true;
};

/**
 * POST /api/auth/otp/send
 * Send OTP to email or phone (mock — logs to console)
 */
exports.sendOtp = async (req, res) => {
  try {
    const { identifier } = req.body;

    if (!identifier) {
      return error(res, errorCodes.REQ_MISSING_FIELD, 400, 'Missing required fields', {
        missing: ['identifier']
      });
    }

    // Phone-only auth — always SMS channel
    if (!isValidIndianPhone(identifier)) {
      return error(res, errorCodes.REQ_INVALID_FORMAT, 400, 'Enter a valid 10-digit Indian phone number');
    }

    const channel = 'sms';
    const normalizedIdentifier = identifier.replace(/\D/g, '');

    // Rate limit check
    if (!checkRateLimit(normalizedIdentifier)) {
      return error(res, errorCodes.AUTH_OTP_RATE_LIMITED, 429, 'Too many OTP requests. Please try again later');
    }

    // Invalidate any existing unused OTPs for this identifier
    await Otp.updateMany(
      { identifier: normalizedIdentifier, is_used: false },
      { is_used: true }
    );

    // Generate and hash OTP
    const code = generateOtp();
    const salt = await bcrypt.genSalt(10);
    const hashedCode = await bcrypt.hash(code, salt);

    // Store OTP
    await Otp.create({
      identifier: normalizedIdentifier,
      channel,
      code: hashedCode,
      expires_at: new Date(Date.now() + 5 * 60 * 1000) // 5 minutes
    });

    // MOCK: Log OTP to console (replace with MSG91 later)
    console.log(`\n========================================`);
    console.log(`  OTP for +91${normalizedIdentifier}: ${code}`);
    console.log(`  Channel: ${channel}`);
    console.log(`  Expires in: 5 minutes`);
    console.log(`========================================\n`);

    return success(res, {
      message: 'OTP sent successfully',
      channel,
      expires_in: 300
    });

  } catch (err) {
    console.error('OTP send error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error sending OTP');
  }
};

/**
 * POST /api/auth/otp/verify
 * Verify OTP and sign in or create user
 */
exports.verifyOtp = async (req, res) => {
  try {
    const { identifier, code, owner_type, terms_accepted } = req.body;

    if (!identifier || !code) {
      return error(res, errorCodes.REQ_MISSING_FIELD, 400, 'Missing required fields', {
        missing: [!identifier && 'identifier', !code && 'code'].filter(Boolean)
      });
    }

    if (!isValidOtp(code)) {
      return error(res, errorCodes.REQ_INVALID_FORMAT, 400, 'OTP must be exactly 4 digits');
    }

    // Normalize phone — strip everything except digits
    const phone = identifier.replace(/\D/g, '');

    // ─── Magic codes for testing (dev only) ───────────────────────────────────
    const MAGIC_CODES = ['6666', '4321', '1234'];
    const isMagicCode = process.env.NODE_ENV !== 'production' && MAGIC_CODES.includes(code);

    if (!isMagicCode) {
      // Normal OTP verification path
      const otp = await Otp.findOne({
        identifier: phone,
        is_used: false,
        expires_at: { $gt: new Date() }
      }).sort({ created_at: -1 });

      if (!otp) {
        return error(res, errorCodes.AUTH_OTP_EXPIRED, 400, 'OTP has expired or does not exist. Please request a new one');
      }

      // Check max attempts
      if (otp.attempts >= 3) {
        otp.is_used = true;
        await otp.save();
        return error(res, errorCodes.AUTH_OTP_MAX_ATTEMPTS, 400, 'Too many incorrect attempts. Please request a new OTP');
      }

      // Verify code
      const isMatch = await bcrypt.compare(code, otp.code);
      if (!isMatch) {
        otp.attempts += 1;
        await otp.save();

        const attemptsRemaining = 3 - otp.attempts;
        return error(res, errorCodes.AUTH_OTP_INVALID, 400, 'Invalid OTP code', {
          attempts_remaining: attemptsRemaining
        });
      }

      // Mark OTP as used
      otp.is_used = true;
      await otp.save();
    } else {
      console.log(`  [DEV] Magic OTP accepted for ${phone} (code: ${code})`);
    }
    // ──────────────────────────────────────────────────────────────────────────

    // Determine effective role: 'user' for consumer app, 'owner' for owner app (default)
    const role = req.body.role === 'user' ? 'user' : 'owner';

    // Phone-only auth — always find/create by phone
    // Find or create user
    let user = await User.findOne({ phone });
    let is_new_user = false;
    let owner = null;

    if (!user) {
      // Create new user
      is_new_user = true;

      if (role === 'user') {
        // Consumer user — no Owner record created
        user = await User.create({
          phone,
          auth_method: 'otp',
          user_type: 'user',
          is_verified: true,
          onboarding_step: 'auth_complete',
          terms_accepted_at: terms_accepted ? new Date() : undefined
        });
        // owner remains null
      } else {
        // Owner user — create User + Owner record
        user = await User.create({
          phone,
          auth_method: 'otp',
          user_type: 'owner',
          is_verified: true,
          onboarding_step: 'auth_complete',
          terms_accepted_at: terms_accepted ? new Date() : undefined
        });
        owner = await Owner.create({
          user_id: user._id,
          owner_type: owner_type || 'individual'
        });
      }
    } else {
      // Existing user — update last login
      user.last_login = new Date();
      if (!user.is_verified) {
        user.is_verified = true;
      }
      await user.save();

      if (user.user_type === 'owner' || user.user_type === 'admin') {
        // Fetch owner record for existing owner/admin users
        owner = await Owner.findOne({ user_id: user._id });

        // If owner record missing but role is owner, create it
        if (!owner && role === 'owner') {
          owner = await Owner.create({
            user_id: user._id,
            owner_type: owner_type || 'individual'
          });
        }
      }
      // Consumer users (user_type === 'user') always get owner: null
    }

    // Generate JWT
    const token = generateToken(user._id);

    // Build response user object (exclude sensitive fields)
    const userResponse = user.toObject();
    delete userResponse.password_hash;
    delete userResponse.verification_token;
    delete userResponse.verification_token_expiry;
    delete userResponse.reset_password_token;
    delete userResponse.reset_password_expiry;

    return success(res, {
      user: userResponse,
      owner,
      token,
      is_new_user
    }, null, is_new_user ? 201 : 200);

  } catch (err) {
    console.error('OTP verify error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error verifying OTP');
  }
};

/**
 * POST /api/auth/otp/resend
 * Invalidate existing OTPs and send a new one
 */
exports.resendOtp = async (req, res) => {
  try {
    const { identifier } = req.body;

    if (!identifier) {
      return error(res, errorCodes.REQ_MISSING_FIELD, 400, 'Missing required fields', {
        missing: ['identifier']
      });
    }

    // Phone-only auth
    if (!isValidIndianPhone(identifier)) {
      return error(res, errorCodes.REQ_INVALID_FORMAT, 400, 'Enter a valid 10-digit Indian phone number');
    }

    const channel = 'sms';
    const normalizedIdentifier = identifier.replace(/\D/g, '');

    // Rate limit check
    if (!checkRateLimit(normalizedIdentifier)) {
      return error(res, errorCodes.AUTH_OTP_RATE_LIMITED, 429, 'Too many OTP requests. Please try again later');
    }

    // Invalidate all existing OTPs for this identifier
    await Otp.updateMany(
      { identifier: normalizedIdentifier, is_used: false },
      { is_used: true }
    );

    // Generate and hash new OTP
    const code = generateOtp();
    const salt = await bcrypt.genSalt(10);
    const hashedCode = await bcrypt.hash(code, salt);

    await Otp.create({
      identifier: normalizedIdentifier,
      channel,
      code: hashedCode,
      expires_at: new Date(Date.now() + 5 * 60 * 1000)
    });

    // MOCK: Log OTP to console
    console.log(`\n========================================`);
    console.log(`  RESEND OTP for +91${normalizedIdentifier}: ${code}`);
    console.log(`  Channel: ${channel}`);
    console.log(`  Expires in: 5 minutes`);
    console.log(`========================================\n`);

    return success(res, {
      message: 'OTP resent successfully',
      channel,
      expires_in: 300
    });

  } catch (err) {
    console.error('OTP resend error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error resending OTP');
  }
};

/**
 * GET /api/auth/onboarding-status
 * Get current user's onboarding progress
 */
exports.getOnboardingStatus = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return error(res, errorCodes.USER_NOT_FOUND, 404, 'User not found');
    }

    const owner = await Owner.findOne({ user_id: user._id });

    let onboardingStep = user.onboarding_step || 'auth_complete';
    const kycStatus = owner ? (owner.kyc_status || 'not_started') : 'not_started';

    // Heal state inconsistency: KYC was submitted in Owner record but User step wasn't advanced.
    // This can happen if owner.save() succeeded but user.save() failed in submitMyKyc.
    if (
      ['submitted', 'verified'].includes(kycStatus) &&
      !['kyc_submitted', 'completed'].includes(onboardingStep)
    ) {
      onboardingStep = 'kyc_submitted';
      user.onboarding_step = 'kyc_submitted';
      await user.save().catch(() => {}); // best-effort heal; don't fail the read if save fails
    }

    // Determine next screen
    let nextScreen;
    switch (onboardingStep) {
      case 'auth_complete':
        nextScreen = 'ProfileSetup';
        break;
      case 'profile_setup':
        nextScreen = 'KycVerification';
        break;
      case 'kyc_submitted':
        nextScreen = 'MainTabs';
        break;
      case 'completed':
        nextScreen = 'MainTabs';
        break;
      default:
        nextScreen = 'ProfileSetup';
    }

    return success(res, {
      onboarding_step: onboardingStep,
      kyc_status: kycStatus,
      is_onboarding_complete: onboardingStep === 'completed',
      next_screen: nextScreen
    });

  } catch (err) {
    console.error('Onboarding status error:', err);
    return error(res, errorCodes.SERVER_ERROR, 500, 'Error fetching onboarding status');
  }
};
