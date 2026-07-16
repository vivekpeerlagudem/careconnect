const Observation = require('../models/Observation');
const User = require('../models/User');
const { createAndBroadcastEvent } = require('./activityHelper');

exports.createObservation = async (req, res, next) => {
  try {
    const { careCircleId, type, content, severity } = req.body;

    if (!type || !content) {
      return res.status(400).json({
        success: false,
        error: 'Please provide observation type and content.'
      });
    }

    const observationPayload = {
      careCircleId: req.circle._id,
      type,
      content,
      createdBy: req.user.userId
    };

    if (type === 'symptom' && severity) {
      const parsedSeverity = parseInt(severity, 10);
      if (parsedSeverity >= 1 && parsedSeverity <= 5) {
        observationPayload.severity = parsedSeverity;
      }
    }

    const observation = new Observation(observationPayload);
    await observation.save();

    // Populate creator details
    const populatedObs = await Observation.findById(observation._id).populate('createdBy', 'name');

    // Broadcast observation creation
    const io = req.app.get('io');
    io.to(req.circle._id.toString()).emit('observation:added', populatedObs);

    // Format description and write to ActivityEvent
    let descriptionType = 'a general note';
    if (type === 'symptom') {
      descriptionType = `a symptom report (Severity: ${severity}/5)`;
    } else if (type === 'shift-handoff') {
      descriptionType = 'a shift handoff note';
    }

    const truncateContent = content.length > 60 ? content.substring(0, 60) + '...' : content;
    const description = `${populatedObs.createdBy.name} posted ${descriptionType}: "${truncateContent}"`;
    await createAndBroadcastEvent(req, 'observation_added', description);

    res.status(201).json({
      success: true,
      observation: populatedObs
    });
  } catch (error) {
    next(error);
  }
};

exports.getObservationsByCircle = async (req, res, next) => {
  try {
    const { careCircleId } = req.params;
    const { type } = req.query; // optional filter by type

    const query = { careCircleId };
    if (type) {
      query.type = type;
    }

    const observations = await Observation.find(query)
      .populate('createdBy', 'name')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      observations
    });
  } catch (error) {
    next(error);
  }
};

exports.deleteObservation = async (req, res, next) => {
  try {
    const { careCircleId, id } = req.params;

    const observation = await Observation.findOneAndDelete({ _id: id, careCircleId });
    if (!observation) {
      return res.status(404).json({ success: false, error: 'Observation not found.' });
    }

    res.status(200).json({
      success: true,
      message: 'Observation deleted successfully.'
    });
  } catch (error) {
    next(error);
  }
};
