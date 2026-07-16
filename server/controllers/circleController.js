const CareCircle = require('../models/CareCircle');

// Helper to generate a unique invite code
const generateInviteCode = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = 'CC-';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

exports.createCircle = async (req, res, next) => {
  try {
    const { name, careRecipient } = req.body;

    if (!name || !careRecipient || !careRecipient.name || !careRecipient.age || !careRecipient.emergencyContact) {
      return res.status(400).json({ 
        success: false, 
        error: 'Please provide circle name and core care recipient details (name, age, emergency contact).' 
      });
    }

    let inviteCode = generateInviteCode();
    let codeExists = await CareCircle.findOne({ inviteCode });
    // Retry once or twice if duplicate (extremely rare)
    while (codeExists) {
      inviteCode = generateInviteCode();
      codeExists = await CareCircle.findOne({ inviteCode });
    }

    const circle = new CareCircle({
      name,
      careRecipient: {
        name: careRecipient.name,
        age: careRecipient.age,
        conditions: careRecipient.conditions || [],
        allergies: careRecipient.allergies || [],
        emergencyContact: careRecipient.emergencyContact,
        photoUrl: careRecipient.photoUrl || ''
      },
      members: [{
        userId: req.user.userId,
        role: 'primary',
        joinedAt: new Date()
      }],
      inviteCode
    });

    await circle.save();

    res.status(201).json({
      success: true,
      circle
    });
  } catch (error) {
    next(error);
  }
};

exports.joinCircle = async (req, res, next) => {
  try {
    const { inviteCode } = req.body;

    if (!inviteCode) {
      return res.status(400).json({ success: false, error: 'Invite code is required' });
    }

    const circle = await CareCircle.findOne({ inviteCode: inviteCode.trim().toUpperCase() });
    if (!circle) {
      return res.status(404).json({ success: false, error: 'Invalid invite code. Circle not found.' });
    }

    // Check if the user is already a member
    const isMember = circle.members.some(
      m => m.userId.toString() === req.user.userId.toString()
    );

    if (isMember) {
      return res.status(400).json({ success: false, error: 'You are already a member of this Care Circle.' });
    }

    // Add user as a caregiver (default)
    circle.members.push({
      userId: req.user.userId,
      role: 'caregiver',
      joinedAt: new Date()
    });

    await circle.save();

    res.status(200).json({
      success: true,
      message: 'Joined Care Circle successfully',
      circle
    });
  } catch (error) {
    next(error);
  }
};

exports.getUserCircles = async (req, res, next) => {
  try {
    // Retrieve all circles containing the user as a member
    const circles = await CareCircle.find({ 'members.userId': req.user.userId })
      .populate('members.userId', 'name email');

    res.status(200).json({
      success: true,
      circles
    });
  } catch (error) {
    next(error);
  }
};

exports.getCircleDetails = async (req, res, next) => {
  try {
    // req.circle is attached by the membership check middleware
    const circle = await CareCircle.findById(req.circle._id)
      .populate('members.userId', 'name email');

    res.status(200).json({
      success: true,
      circle
    });
  } catch (error) {
    next(error);
  }
};

exports.updateCareRecipient = async (req, res, next) => {
  try {
    const { careRecipient } = req.body;
    const circle = req.circle;

    circle.careRecipient.name = careRecipient.name.trim();
    circle.careRecipient.age = Number(careRecipient.age);
    circle.careRecipient.emergencyContact = careRecipient.emergencyContact.trim();
    circle.careRecipient.conditions = (careRecipient.conditions || [])
      .map(condition => condition.trim())
      .filter(Boolean);
    circle.careRecipient.allergies = (careRecipient.allergies || [])
      .map(allergy => allergy.trim())
      .filter(Boolean);

    await circle.save();

    const updatedCircle = await CareCircle.findById(circle._id)
      .populate('members.userId', 'name email');

    res.status(200).json({ success: true, circle: updatedCircle });
  } catch (error) {
    next(error);
  }
};

exports.removeMember = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const circle = req.circle;
    const member = circle.members.find(item => item.userId.toString() === userId);

    if (!member) {
      return res.status(404).json({ success: false, error: 'Member not found in this Care Circle.' });
    }

    const primaryCount = circle.members.filter(item => item.role === 'primary').length;
    if (member.role === 'primary' && primaryCount <= 1) {
      const isSelf = member.userId.toString() === req.user.userId.toString();
      return res.status(400).json({
        success: false,
        error: isSelf
          ? 'You cannot remove yourself because you are the last remaining Primary caregiver.'
          : 'Cannot remove the last remaining Primary caregiver from this Care Circle.'
      });
    }

    circle.members = circle.members.filter(item => item.userId.toString() !== userId);
    await circle.save();

    res.status(200).json({ success: true, message: 'Member removed from the Care Circle.' });
  } catch (error) {
    next(error);
  }
};

exports.regenerateInviteCode = async (req, res, next) => {
  try {
    const circle = req.circle;
    let inviteCode = generateInviteCode();

    while (await CareCircle.exists({ inviteCode, _id: { $ne: circle._id } })) {
      inviteCode = generateInviteCode();
    }

    circle.inviteCode = inviteCode;
    await circle.save();

    res.status(200).json({ success: true, inviteCode: circle.inviteCode });
  } catch (error) {
    next(error);
  }
};

const ActivityEvent = require('../models/ActivityEvent');

exports.getCircleActivity = async (req, res, next) => {
  try {
    const { careCircleId } = req.params;
    const activities = await ActivityEvent.find({ careCircleId })
      .populate('actorId', 'name')
      .sort({ createdAt: -1 })
      .limit(30);

    res.status(200).json({
      success: true,
      activities
    });
  } catch (error) {
    next(error);
  }
};
