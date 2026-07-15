const mongoose = require('mongoose');

const ActivityEventSchema = new mongoose.Schema({
  careCircleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CareCircle',
    required: true,
    index: true
  },
  actorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  actionType: {
    type: String, // e.g. "medication_logged", "appointment_created", "observation_added", "medication_alert"
    required: true
  },
  description: {
    type: String,
    required: true,
    trim: true
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('ActivityEvent', ActivityEventSchema);
