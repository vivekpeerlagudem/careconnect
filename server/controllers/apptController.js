const Appointment = require('../models/Appointment');
const User = require('../models/User');
const { createAndBroadcastEvent } = require('./activityHelper');

exports.createAppointment = async (req, res, next) => {
  try {
    const { careCircleId, title, doctorName, dateTime, location, notes } = req.body;

    if (!title || !dateTime) {
      return res.status(400).json({
        success: false,
        error: 'Please provide title and dateTime.'
      });
    }

    const appointment = new Appointment({
      careCircleId: req.circle._id,
      title,
      doctorName: doctorName || '',
      dateTime: new Date(dateTime),
      location: location || '',
      notes: notes || '',
      createdBy: req.user.userId
    });

    await appointment.save();

    // Populate creator details
    const populatedAppt = await Appointment.findById(appointment._id).populate('createdBy', 'name');

    // Broadcast appointment creation
    const io = req.app.get('io');
    io.to(req.circle._id.toString()).emit('appointment:created', populatedAppt);

    // Write to ActivityEvent
    const user = await User.findById(req.user.userId);
    const description = `${user.name} scheduled a new appointment: "${title}" for ${new Date(dateTime).toLocaleString()}.`;
    await createAndBroadcastEvent(req, 'appointment_created', description);

    res.status(201).json({
      success: true,
      appointment: populatedAppt
    });
  } catch (error) {
    next(error);
  }
};

exports.getAppointmentsByCircle = async (req, res, next) => {
  try {
    const { careCircleId } = req.params;
    // Sort upcoming first
    const appointments = await Appointment.find({ careCircleId }).sort({ dateTime: 1 });

    res.status(200).json({
      success: true,
      appointments
    });
  } catch (error) {
    next(error);
  }
};

exports.updateAppointment = async (req, res, next) => {
  try {
    const { careCircleId, id } = req.params;
    const { title, doctorName, dateTime, location, notes } = req.body;

    const appointment = await Appointment.findOne({ _id: id, careCircleId });
    if (!appointment) {
      return res.status(404).json({ success: false, error: 'Appointment not found.' });
    }

    if (title) appointment.title = title;
    if (doctorName !== undefined) appointment.doctorName = doctorName;
    if (dateTime) appointment.dateTime = new Date(dateTime);
    if (location !== undefined) appointment.location = location;
    if (notes !== undefined) appointment.notes = notes;

    await appointment.save();

    const populatedAppt = await Appointment.findById(appointment._id).populate('createdBy', 'name');

    // Broadcast appointment update
    const io = req.app.get('io');
    io.to(appointment.careCircleId.toString()).emit('appointment:updated', populatedAppt);

    // Write to ActivityEvent
    const user = await User.findById(req.user.userId);
    const description = `${user.name} updated the appointment: "${populatedAppt.title}".`;
    await createAndBroadcastEvent(req, 'appointment_updated', description);

    res.status(200).json({
      success: true,
      appointment: populatedAppt
    });
  } catch (error) {
    next(error);
  }
};

exports.deleteAppointment = async (req, res, next) => {
  try {
    const { careCircleId, id } = req.params;

    const appointment = await Appointment.findOneAndDelete({ _id: id, careCircleId });
    if (!appointment) {
      return res.status(404).json({ success: false, error: 'Appointment not found.' });
    }

    res.status(200).json({
      success: true,
      message: 'Appointment deleted successfully.'
    });
  } catch (error) {
    next(error);
  }
};
