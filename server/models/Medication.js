const mongoose = require('mongoose');

const MedicationSchema = new mongoose.Schema({
  careCircleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CareCircle',
    required: true,
    index: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  dosage: {
    type: String,
    required: true,
    trim: true
  },
  timesPerDay: [{
    type: String, // String in "HH:MM" 24-hour format, e.g., ["08:00", "14:00", "20:00"]
    required: true
  }],
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date,
    required: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Medication', MedicationSchema);
