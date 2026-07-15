const express = require('express');
const { body, validationResult } = require('express-validator');
const medController = require('../controllers/medController');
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

// 1. CREATE MEDICATION REGIMEN (Primary only)
router.post('/', [
  body('careCircleId').isMongoId().withMessage('Invalid Care Circle ID'),
  body('name').trim().notEmpty().withMessage('Medication name is required'),
  body('dosage').trim().notEmpty().withMessage('Dosage is required'),
  body('timesPerDay').isArray({ min: 1 }).withMessage('At least one daily administration time is required'),
  body('timesPerDay.*').matches(/^([0-9]|0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Times must be in HH:MM format'),
  body('startDate').isISO8601().withMessage('Invalid start date'),
  body('endDate').isISO8601().withMessage('Invalid end date'),
  validate,
  checkCircleMembership,
  requireRole(['primary'])
], medController.createMedication);

// 2. GET MEDICATION REGIMENS
router.get('/:careCircleId', [
  checkCircleMembership,
  requireRole(['primary', 'caregiver', 'readonly'])
], medController.getMedicationsByCircle);

// 3. DELETE MEDICATION REGIMEN (Primary only)
router.delete('/:careCircleId/:id', [
  checkCircleMembership,
  requireRole(['primary'])
], medController.deleteMedication);

// 4. LOG MEDICATION DOSE (Primary and Caregiver)
router.post('/log', [
  body('careCircleId').isMongoId().withMessage('Invalid Care Circle ID'),
  body('medicationId').isMongoId().withMessage('Invalid Medication ID'),
  body('scheduledTime').matches(/^([0-9]|0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Time must be in HH:MM format'),
  body('scheduledDate').isISO8601().withMessage('Invalid scheduled date'),
  body('status').isIn(['given', 'missed', 'skipped']).withMessage('Status must be given, missed, or skipped'),
  validate,
  checkCircleMembership,
  requireRole(['primary', 'caregiver'])
], medController.logMedicationDose);

// 5. GET MEDICATION LOGS
router.get('/log/:careCircleId', [
  checkCircleMembership,
  requireRole(['primary', 'caregiver', 'readonly'])
], medController.getMedicationLogs);

module.exports = router;
