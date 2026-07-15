const mongoose = require('mongoose');

const MedicationLogSchema = new mongoose.Schema({
  careCircleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CareCircle',
    required: true,
    index: true
  },
  medicationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Medication',
    required: true
  },
  scheduledTime: {
    type: String, // "HH:MM" corresponding to the Medication schedule time slot
    required: true
  },
  scheduledDate: {
    type: Date, // Date on which this dose is scheduled (normalized to YYYY-MM-DD)
    required: true
  },
  status: {
    type: String,
    enum: ['given', 'missed', 'skipped'],
    required: true
  },
  loggedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  loggedAt: {
    type: Date,
    default: Date.now
  },
  notes: {
    type: String,
    trim: true
  }
}, {
  timestamps: true
});

// A compound index ensures that for a particular scheduled date/time slot on a medication, only one status log exists.
MedicationLogSchema.index({ medicationId: 1, scheduledDate: 1, scheduledTime: 1 }, { unique: true });

module.exports = mongoose.model('MedicationLog', MedicationLogSchema);
