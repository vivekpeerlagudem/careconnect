const express = require('express');
const { body, validationResult } = require('express-validator');
const circleController = require('../controllers/circleController');
const authMiddleware = require('../middleware/authMiddleware');
const { checkCircleMembership, requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array().map(err => ({ field: err.path, message: err.msg }))
    });
  }
  next();
};

router.use(authMiddleware); // Protect all routes in this file

router.post('/', [
  body('name').trim().notEmpty().withMessage('Circle name is required'),
  body('careRecipient.name').trim().notEmpty().withMessage('Care recipient name is required'),
  body('careRecipient.age').isInt({ min: 0 }).withMessage('Care recipient age must be a valid number'),
  body('careRecipient.emergencyContact').trim().notEmpty().withMessage('Emergency contact is required'),
  validate
], circleController.createCircle);

router.post('/join', [
  body('inviteCode').trim().notEmpty().withMessage('Invite code is required'),
  validate
], circleController.joinCircle);

router.get('/', circleController.getUserCircles);

router.put('/:id', [
  body('careRecipient.name').trim().notEmpty().withMessage('Care recipient name is required'),
  body('careRecipient.age').isInt({ min: 0 }).withMessage('Care recipient age must be a valid number'),
  body('careRecipient.emergencyContact').trim().notEmpty().withMessage('Emergency contact is required'),
  body('careRecipient.conditions').optional().isArray().withMessage('Conditions must be a list'),
  body('careRecipient.allergies').optional().isArray().withMessage('Allergies must be a list'),
  validate,
  checkCircleMembership,
  requireRole(['primary'])
], circleController.updateCareRecipient);

router.delete('/:id/members/:userId', [
  checkCircleMembership,
  requireRole(['primary'])
], circleController.removeMember);

router.post('/:id/regenerate-invite', [
  checkCircleMembership,
  requireRole(['primary'])
], circleController.regenerateInviteCode);

router.get('/:id', checkCircleMembership, circleController.getCircleDetails);

router.get('/activity/:careCircleId', [
  checkCircleMembership,
  requireRole(['primary', 'caregiver', 'readonly'])
], circleController.getCircleActivity);

module.exports = router;
