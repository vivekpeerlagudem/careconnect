const mongoose = require('mongoose');

const ObservationSchema = new mongoose.Schema({
  careCircleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CareCircle',
    required: true,
    index: true
  },
  type: {
    type: String,
    enum: ['symptom', 'shift-handoff', 'general-note'],
    required: true
  },
  content: {
    type: String,
    required: true,
    trim: true
  },
  severity: {
    type: Number, // Value from 1 to 5, applicable for type === 'symptom'
    min: 1,
    max: 5
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Observation', ObservationSchema);
