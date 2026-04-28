/**
 * User Routes
 * Handles user profile management and CRUD operations
 */

const express = require('express');
const router = express.Router();
const usersController = require('../controllers/usersController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/roleCheck');
const { validateObjectId, validateCoordinates, sanitize } = require('../middleware/validation');

// Admin only - get all users
router.get('/', protect, authorize('admin'), usersController.getAllUsers);

// Consumer profile update (must be before /:id to avoid matching 'me' as an ObjectId)
router.put('/me/profile', protect, sanitize, usersController.updateMyProfile);

// Get nearby users
router.get('/nearby', protect, usersController.getNearbyUsers);

// User-specific routes
router.get('/:id', protect, validateObjectId('id'), usersController.getUserById);

router.put(
  '/:id',
  protect,
  validateObjectId('id'),
  sanitize,
  usersController.updateUser
);

router.delete(
  '/:id',
  protect,
  validateObjectId('id'),
  usersController.deleteUser
);

router.get(
  '/:id/stats',
  protect,
  validateObjectId('id'),
  usersController.getUserStats
);

router.put(
  '/:id/location',
  protect,
  validateObjectId('id'),
  validateCoordinates,
  usersController.updateLocation
);

module.exports = router;
