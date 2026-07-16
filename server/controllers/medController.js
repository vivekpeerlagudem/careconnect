const Medication = require('../models/Medication');
const MedicationLog = require('../models/MedicationLog');
const { createAndBroadcastEvent } = require('./activityHelper');

// ==========================================
// MEDICATION SCHEDULES (CRUD)
// ==========================================

exports.createMedication = async (req, res, next) => {
  try {
    const { careCircleId, name, dosage, timesPerDay, startDate, endDate } = req.body;

    if (!name || !dosage || !timesPerDay || !timesPerDay.length || !startDate || !endDate) {
      return res.status(400).json({
        success: false,
        error: 'Please provide name, dosage, timesPerDay, startDate, and endDate.'
      });
    }

    const medication = new Medication({
      careCircleId,
      name,
      dosage,
      timesPerDay,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      createdBy: req.user.userId
    });

    await medication.save();

    res.status(201).json({
      success: true,
      medication
    });
  } catch (error) {
    next(error);
  }
};

exports.getMedicationsByCircle = async (req, res, next) => {
  try {
    const { careCircleId } = req.params;
    const medications = await Medication.find({ careCircleId }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      medications
    });
  } catch (error) {
    next(error);
  }
};

exports.deleteMedication = async (req, res, next) => {
  try {
    const { careCircleId, id } = req.params;
    
    const medication = await Medication.findOne({ _id: id, careCircleId });
    if (!medication) {
      return res.status(404).json({ success: false, error: 'Medication schedule not found.' });
    }

    // Delete medication
    await Medication.deleteOne({ _id: id, careCircleId });
    
    // Cascading delete: clean up associated logs
    await MedicationLog.deleteMany({ medicationId: id, careCircleId });

    res.status(200).json({
      success: true,
      message: 'Medication schedule and all associated logs deleted successfully.'
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// MEDICATION LOGGING
// ==========================================

exports.logMedicationDose = async (req, res, next) => {
  try {
    const { careCircleId, medicationId, scheduledTime, scheduledDate, status, notes } = req.body;

    if (!medicationId || !scheduledTime || !scheduledDate || !status) {
      return res.status(400).json({
        success: false,
        error: 'Please provide medicationId, scheduledTime, scheduledDate, and status.'
      });
    }

    // Verify the medication belongs to the already-authorized Care Circle.
    const medication = await Medication.findOne({ _id: medicationId, careCircleId });
    if (!medication) {
      return res.status(403).json({ success: false, error: 'Medication does not belong to this Care Circle.' });
    }

    // Normalize scheduled date to midnight YYYY-MM-DD
    const targetDate = new Date(scheduledDate);
    targetDate.setHours(0, 0, 0, 0);

    // Upsert the log: if a log already exists for this slot, update it; otherwise create it
    const log = await MedicationLog.findOneAndUpdate(
      { medicationId, scheduledDate: targetDate, scheduledTime },
      {
        careCircleId,
        status,
        notes: notes || '',
        loggedBy: req.user.userId,
        loggedAt: new Date()
      },
      { new: true, upsert: true }
    );

    // Populate log details for socket broadcast
    const populatedLog = await MedicationLog.findById(log._id)
      .populate('loggedBy', 'name')
      .populate('medicationId', 'name dosage');

    // Emit socket broadcast to the circle room
    const io = req.app.get('io');
    io.to(req.circle._id.toString()).emit('medication:logged', populatedLog);

    // Write to ActivityEvent log
    const description = `${populatedLog.loggedBy.name} logged ${populatedLog.medicationId.name} (${populatedLog.medicationId.dosage}) as ${status.toUpperCase()} for the ${scheduledTime} slot.`;
    await createAndBroadcastEvent(req, 'medication_logged', description);

    res.status(200).json({
      success: true,
      log: populatedLog
    });
  } catch (error) {
    next(error);
  }
};

exports.getMedicationLogs = async (req, res, next) => {
  try {
    const { careCircleId } = req.params;
    const { date } = req.query; // YYYY-MM-DD format filter

    const query = { careCircleId };
    
    if (date) {
      const targetDate = new Date(date);
      targetDate.setHours(0,0,0,0);
      query.scheduledDate = targetDate;
    }

    const logs = await MedicationLog.find(query)
      .populate('loggedBy', 'name')
      .populate('medicationId', 'name dosage')
      .sort({ loggedAt: -1 });

    res.status(200).json({
      success: true,
      logs
    });
  } catch (error) {
    next(error);
  }
};
