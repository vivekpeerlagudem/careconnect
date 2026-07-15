const express = require('express');
const { body, validationResult } = require('express-validator');
const apptController = require('../controllers/apptController');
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

// 1. CREATE APPOINTMENT
router.post('/', [
  body('careCircleId').isMongoId().withMessage('Invalid Care Circle ID'),
  body('title').trim().notEmpty().withMessage('Appointment title is required'),
  body('dateTime').isISO8601().withMessage('Invalid date time format'),
  validate,
  checkCircleMembership,
  requireRole(['primary', 'caregiver'])
], apptController.createAppointment);

// 2. GET APPOINTMENTS
router.get('/:careCircleId', [
  checkCircleMembership,
  requireRole(['primary', 'caregiver', 'readonly'])
], apptController.getAppointmentsByCircle);

// 3. EDIT APPOINTMENT
router.put('/:careCircleId/:id', [
  body('title').optional().trim().notEmpty().withMessage('Title cannot be empty'),
  body('dateTime').optional().isISO8601().withMessage('Invalid date time format'),
  validate,
  checkCircleMembership,
  requireRole(['primary', 'caregiver'])
], apptController.updateAppointment);

// 4. DELETE APPOINTMENT
router.delete('/:careCircleId/:id', [
  checkCircleMembership,
  requireRole(['primary', 'caregiver'])
], apptController.deleteAppointment);

module.exports = router;
