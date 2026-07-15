const cron = require('node-cron');
const Medication = require('../models/Medication');
const MedicationLog = require('../models/MedicationLog');
const ActivityEvent = require('../models/ActivityEvent');

/**
 * Normalizes a Javascript Date object to a YYYY-MM-DD Date at midnight local time.
 */
const getLocalDateString = (date) => {
  const month = '' + (date.getMonth() + 1);
  const day = '' + date.getDate();
  const year = date.getFullYear();
  return [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-');
};

const startMissedMedicationJob = (io) => {
  console.log('Missed Medication background check initialized (Cron: every minute).');

  // We run the checker every minute to ensure quick feedback during portfolio demos,
  // but in a production enterprise setup, this could run every 5 or 15 minutes.
  cron.schedule('* * * * *', async () => {
    try {
      const now = new Date();
      const todayLocalStr = getLocalDateString(now);
      const todayMidnight = new Date(todayLocalStr);

      // 1. Fetch all active medications for today
      const activeMeds = await Medication.find({
        startDate: { $lte: now },
        endDate: { $gte: now }
      });

      for (const med of activeMeds) {
        for (const timeSlot of med.timesPerDay) {
          // Parse HH:MM schedule time
          const [hours, minutes] = timeSlot.split(':').map(Number);
          const scheduledTimeObj = new Date(now);
          scheduledTimeObj.setHours(hours, minutes, 0, 0);

          // Calculate time difference in minutes
          const diffInMinutes = (now - scheduledTimeObj) / (1000 * 60);

          // CRITICAL THRESHOLD (Grace Period):
          // If the scheduled time is in the past, and it has been more than 45 minutes,
          // AND it is still within the same calendar day:
          if (diffInMinutes >= 45 && diffInMinutes < 1440) {
            
            // Check if there is already a log (given, missed, skipped) for this slot today.
            // Why? To ensure we do not create duplicate logs or trigger repeat alerts.
            const logExists = await MedicationLog.findOne({
              medicationId: med._id,
              scheduledDate: todayMidnight,
              scheduledTime: timeSlot
            });

            if (!logExists) {
              console.log(`[MISSED MED] Regimen ${med.name} at ${timeSlot} today was missed. Logging and alerting.`);

              // 2. Automatically log the dose as "missed" by system
              // Why? This updates the caregiver's daily checklist UI and prevents future cron cycles
              // from processing this slot again.
              const systemLog = new MedicationLog({
                careCircleId: med.careCircleId,
                medicationId: med._id,
                scheduledTime: timeSlot,
                scheduledDate: todayMidnight,
                status: 'missed',
                loggedBy: med.createdBy, // Attribute to regimen scheduler (Admin) to satisfy database constraint
                notes: 'System Alert: No caregiver logged this dose within the 45-minute grace period.'
              });
              await systemLog.save();

              // 3. Write a red alert to ActivityEvents database
              const alertEvent = new ActivityEvent({
                careCircleId: med.careCircleId,
                actorId: med.createdBy,
                actionType: 'medication_alert',
                description: `[ALERT] Scheduled dose of ${med.name} (${med.dosage}) at ${timeSlot} was NOT logged and is marked as MISSED.`
              });
              await alertEvent.save();

              const populatedEvent = await ActivityEvent.findById(alertEvent._id).populate('actorId', 'name');

              // 4. Emit Socket.io broadcasts to the Care Circle's room:
              // - Emit 'alert:missedMedication' to trigger instant UI alarm banners for online caregivers
              // - Emit 'activity:new' to append the alert into the live activity dashboard stream
              io.to(med.careCircleId.toString()).emit('alert:missedMedication', {
                medicationId: med._id,
                medicationName: med.name,
                dosage: med.dosage,
                scheduledTime: timeSlot,
                description: alertEvent.description
              });

              io.to(med.careCircleId.toString()).emit('activity:new', populatedEvent);
            }
          }
        }
      }
    } catch (error) {
      console.error('Error in Missed Medication Cron Job:', error);
    }
  });
};

module.exports = startMissedMedicationJob;
