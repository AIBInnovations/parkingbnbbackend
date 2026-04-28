/**
 * Common Validation Utilities
 * Reusable validation functions across controllers
 */

/**
 * Validate email format
 */
exports.isValidEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

/**
 * Validate phone format (basic validation)
 */
exports.isValidPhone = (phone) => {
  const phoneRegex = /^\+?[\d\s\-()]+$/;
  return phoneRegex.test(phone) && phone.replace(/\D/g, '').length >= 10;
};

/**
 * Validate UUID format
 */
exports.isValidUUID = (uuid) => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
};

/**
 * Validate MongoDB ObjectId
 */
exports.isValidObjectId = (id) => {
  return /^[0-9a-fA-F]{24}$/.test(id);
};

/**
 * Validate coordinates
 */
exports.isValidCoordinates = (lat, lng) => {
  const latitude = parseFloat(lat);
  const longitude = parseFloat(lng);
  return (
    !isNaN(latitude) &&
    !isNaN(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
};

/**
 * Validate date format (ISO 8601)
 */
exports.isValidDate = (dateString) => {
  const date = new Date(dateString);
  return date instanceof Date && !isNaN(date);
};

/**
 * Validate time format (HH:MM)
 */
exports.isValidTime = (time) => {
  const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
  return timeRegex.test(time);
};

/**
 * Validate Indian phone number (10 digits, starts with 6-9).
 * Accepts any format — strips non-digits, drops leading +91 or 0.
 */
exports.isValidIndianPhone = (phone) => {
  const digits = phone.replace(/\D/g, '');
  return /^[6-9]\d{9}$/.test(digits);
};

/**
 * Normalize an Indian phone number to exactly 10 digits, no prefix.
 * Strips spaces, dashes, +91, 91 (12-digit), leading 0.
 * Returns null if the result is not a valid 10-digit Indian number.
 */
exports.normalizeIndianPhone = (phone) => {
  if (!phone) return null;
  let digits = String(phone).replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
};

/**
 * Validate Indian pincode (exactly 6 digits)
 */
exports.isValidPincode = (pincode) => {
  return /^\d{6}$/.test(pincode);
};

/**
 * Validate IFSC code (4 letters + 0 + 6 alphanumeric)
 */
exports.isValidIfsc = (ifsc) => {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc);
};

/**
 * Validate OTP (exactly 4 digits)
 */
exports.isValidOtp = (code) => {
  return /^\d{4}$/.test(code);
};

/**
 * Validate password strength
 * At least 8 characters, 1 uppercase, 1 lowercase, 1 number
 */
exports.isStrongPassword = (password) => {
  return (
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password)
  );
};

/**
 * Validate price value
 */
exports.isValidPrice = (price) => {
  const numPrice = parseFloat(price);
  return !isNaN(numPrice) && numPrice >= 0;
};

/**
 * Validate pagination parameters
 */
exports.validatePagination = (page, limit) => {
  const p = parseInt(page) || 1;
  const l = parseInt(limit) || 10;
  return {
    page: Math.max(1, p),
    limit: Math.min(100, Math.max(1, l)) // Max 100 items per page
  };
};

/**
 * Sanitize string input
 */
exports.sanitizeString = (str) => {
  if (typeof str !== 'string') return '';
  return str.trim().replace(/[<>]/g, '');
};
