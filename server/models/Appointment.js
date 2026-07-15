const mongoose = require('mongoose');

const AppointmentSchema = new mongoose.Schema({
  careCircleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CareCircle',
    required: true,
    index: true
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  doctorName: {
    type: String,
    trim: true
  },
  dateTime: {
    type: Date,
    required: true
  },
  location: {
    type: String,
    trim: true
  },
  notes: {
    type: String,
    trim: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Appointment', AppointmentSchema);
