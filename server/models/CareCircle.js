const mongoose = require('mongoose');

const CareCircleSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  careRecipient: {
    name: { type: String, required: true, trim: true },
    age: { type: Number, required: true },
    conditions: [{ type: String }],
    allergies: [{ type: String }],
    emergencyContact: { type: String, required: true, trim: true },
    photoUrl: { type: String }
  },
  members: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    role: {
      type: String,
      enum: ['primary', 'caregiver', 'readonly'],
      default: 'caregiver',
      required: true
    },
    joinedAt: {
      type: Date,
      default: Date.now
    }
  }],
  inviteCode: {
    type: String,
    required: true,
    unique: true,
    trim: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('CareCircle', CareCircleSchema);
