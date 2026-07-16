const ActivityEvent = require('../models/ActivityEvent');

/**
 * Utility to save a caregiver action to the ActivityEvent log database
 * and broadcast the update to the Care Circle's Socket.io room.
 */
const createAndBroadcastEvent = async (req, actionType, description) => {
  try {
    const io = req.app.get('io');
    // Route membership middleware provides the only trusted circle scope.
    const careCircleId = req.circle?._id;
    const actorId = req.user.userId;

    if (!careCircleId) {
      console.warn('Activity Event failed: Care Circle ID not found in request context.');
      return null;
    }

    // 1. Write the event to the database
    const event = new ActivityEvent({
      careCircleId,
      actorId,
      actionType,
      description
    });
    await event.save();

    // Populate actor details for the client live-feed rendering
    const populatedEvent = await ActivityEvent.findById(event._id).populate('actorId', 'name');

    // 2. Broadcast the live event to all connected members of this care circle room
    io.to(careCircleId.toString()).emit('activity:new', populatedEvent);

    return populatedEvent;
  } catch (error) {
    console.error('Error logging/broadcasting activity event:', error);
    return null;
  }
};

module.exports = {
  createAndBroadcastEvent
};
