const CareCircle = require('../models/CareCircle');

// Middleware to verify if the user belongs to the specified Care Circle
const checkCircleMembership = async (req, res, next) => {
  try {
    // Try to extract careCircleId from multiple locations
    const careCircleId = 
      req.params.careCircleId || 
      req.params.id || 
      req.body.careCircleId || 
      req.query.careCircleId || 
      req.headers['x-care-circle-id'];

    if (!careCircleId) {
      return res.status(400).json({
        success: false,
        error: 'Care Circle ID is required for this action.'
      });
    }

    const circle = await CareCircle.findById(careCircleId);
    if (!circle) {
      return res.status(404).json({
        success: false,
        error: 'Care Circle not found.'
      });
    }

    // Find the member record for the logged-in user
    const member = circle.members.find(
      m => m.userId.toString() === req.user.userId.toString()
    );

    if (!member) {
      return res.status(403).json({
        success: false,
        error: 'Access denied. You are not a member of this Care Circle.'
      });
    }

    // Attach circle details and user's role to the request
    req.circle = circle;
    req.userRole = member.role; // 'primary' | 'caregiver' | 'readonly'

    next();
  } catch (error) {
    next(error);
  }
};

// Middleware factory to enforce specific roles
const requireRole = (allowedRoles) => {
  return (req, res, next) => {
    // Ensure membership check has already run and attached the role
    if (!req.userRole) {
      return res.status(500).json({
        success: false,
        error: 'Authorization check failed. Circle membership not verified.'
      });
    }

    if (!allowedRoles.includes(req.userRole)) {
      return res.status(403).json({
        success: false,
        error: `Permission denied. Required role: one of [${allowedRoles.join(', ')}]. Your role: ${req.userRole}`
      });
    }

    next();
  };
};

module.exports = {
  checkCircleMembership,
  requireRole
};
