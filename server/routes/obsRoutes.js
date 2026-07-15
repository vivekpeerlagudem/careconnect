const express = require('express');
const { body, validationResult } = require('express-validator');
const obsController = require('../controllers/obsController');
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

router.use(authMiddleware);

// 1. CREATE OBSERVATION
router.post('/', [
  body('careCircleId').isMongoId().withMessage('Invalid Care Circle ID'),
  body('type').isIn(['symptom', 'shift-handoff', 'general-note']).withMessage('Invalid observation type'),
  body('content').trim().notEmpty().withMessage('Content is required'),
  body('severity').optional().isInt({ min: 1, max: 5 }).withMessage('Severity must be between 1 and 5'),
  validate,
  checkCircleMembership,
  requireRole(['primary', 'caregiver'])
], obsController.createObservation);

// 2. GET OBSERVATIONS
router.get('/:careCircleId', [
  checkCircleMembership,
  requireRole(['primary', 'caregiver', 'readonly'])
], obsController.getObservationsByCircle);

// 3. DELETE OBSERVATION
router.delete('/:careCircleId/:id', [
  checkCircleMembership,
  requireRole(['primary', 'caregiver'])
], obsController.deleteObservation);

module.exports = router;
