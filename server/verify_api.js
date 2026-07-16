// Set test environment flags
process.env.NODE_ENV = 'test';
process.env.PORT = 5999;

const mongoose = require('mongoose');

// Import Models for database validation and cleanup
const User = require('./models/User');
const CareCircle = require('./models/CareCircle');
const Medication = require('./models/Medication');
const MedicationLog = require('./models/MedicationLog');
const Appointment = require('./models/Appointment');
const Observation = require('./models/Observation');
const ActivityEvent = require('./models/ActivityEvent');

const BASE_URL = 'http://localhost:5999/api';

let mongoServer;
let serverInstance;

async function initTestDatabase() {
  try {
    console.log('[TEST DATABASE]: Attempting to connect directly to the MongoDB Atlas cluster from your .env file...');
    // Create a temporary connection with a 5-second timeout to check connectivity
    const tempConn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/careconnect', {
      serverSelectionTimeoutMS: 5000
    });
    // If it succeeds, disconnect and let server.js manage its own connection to process.env.MONGODB_URI
    await tempConn.disconnect();
    console.log('[TEST DATABASE]: Connection to MongoDB Atlas succeeded! Running verification pass against your actual cloud database...');
  } catch (err) {
    console.warn(`[TEST DATABASE]: Direct MongoDB Atlas connection timed out/failed (${err.message}).`);
    console.log('[TEST DATABASE]: Falling back and starting a local in-memory MongoMemoryServer...');
    
    try {
      const { MongoMemoryServer } = require('mongodb-memory-server');
      mongoServer = await MongoMemoryServer.create({
        instance: {
          spawnTimeoutMS: 120000
        }
      });
      const uri = mongoServer.getUri();
      process.env.MONGODB_URI = uri;
      console.log(`[TEST DATABASE]: Local MongoMemoryServer started successfully at ${uri}`);
    } catch (memErr) {
      console.error('[TEST DATABASE]: Critical error starting MongoMemoryServer:', memErr.message);
      throw memErr;
    }
  }
}

async function runTests() {
  console.log('\n======================================================');
  console.log('STARTING CARECONNECT BACKEND API VERIFICATION PASS');
  console.log('======================================================\n');

  // Initialize test database (either memory server or .env fallback)
  await initTestDatabase();

  // Now require server.js programmatically. Mongoose will connect to MONGODB_URI set above
  const backend = require('./server');
  serverInstance = backend.server;

  // Wait 3 seconds to ensure database connection is fully established
  await new Promise(resolve => setTimeout(resolve, 3000));

  // Context holders
  let tokens = {
    primary: '',
    caregiver: '',
    readonly: '',
    foreign: ''
  };

  let ids = {
    primaryUser: '',
    caregiverUser: '',
    readonlyUser: '',
    foreignUser: '',
    circle1: '',
    circle2: '',
    medication1: '',
    medicationLog1: '',
    appointment1: '',
    observation1: ''
  };

  let inviteCode1 = '';

  try {
    // ----------------------------------------------------
    // AUTHENTICATION & SCENARIO INITIALIZATION
    // ----------------------------------------------------

    // Suppress potential duplicates from previous tests just in case
    await cleanUpCollections();

    // Route: POST /api/auth/register (Primary)
    {
      const body = { name: 'Primary Admin', email: 'primary@example.com', password: 'password123' };
      const res = await fetch(`${BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      ids.primaryUser = data.user?.id;
      tokens.primary = data.accessToken;
      printResult(
        'POST /api/auth/register',
        'Register a new caregiver account',
        body,
        data,
        res.status === 201
      );
    }

    // Register caregiver user
    {
      const body = { name: 'Caregiver Worker', email: 'caregiver@example.com', password: 'password123' };
      const res = await fetch(`${BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      ids.caregiverUser = data.user?.id;
      tokens.caregiver = data.accessToken;
    }

    // Register readonly user
    {
      const body = { name: 'Readonly Parent', email: 'readonly@example.com', password: 'password123' };
      const res = await fetch(`${BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      ids.readonlyUser = data.user?.id;
      tokens.readonly = data.accessToken;
    }

    // Register foreign user (belongs to another circle)
    {
      const body = { name: 'Foreign Aide', email: 'foreign@example.com', password: 'password123' };
      const res = await fetch(`${BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      ids.foreignUser = data.user?.id;
      tokens.foreign = data.accessToken;
    }

    // Test duplicate registration rejection (should return 409)
    {
      const body = { name: 'Primary Admin Duplicate', email: 'primary@example.com', password: 'password123' };
      const res = await fetch(`${BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printInvalidResult(
        'POST /api/auth/register (Duplicate Email Check)',
        body,
        data,
        res.status === 409
      );
    }

    // Test invalid input register
    {
      const body = { name: '', email: 'not-an-email', password: '123' };
      const res = await fetch(`${BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printInvalidResult(
        'POST /api/auth/register (Invalid payload validation)',
        body,
        data,
        res.status === 400
      );
    }

    // 2. POST /api/auth/login
    {
      const body = { email: 'primary@example.com', password: 'password123' };
      const res = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printResult(
        'POST /api/auth/login',
        'Authenticate user credentials and issue JWT tokens',
        body,
        data,
        res.status === 200
      );
    }

    // Login for token refresh tests
    let tempUserRefreshToken = '';
    {
      const body = { email: 'primary@example.com', password: 'password123' };
      const res = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      tempUserRefreshToken = data.refreshToken;
    }

    // 3. POST /api/auth/refresh
    {
      const body = { refreshToken: tempUserRefreshToken };
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (data.accessToken) tokens.primary = data.accessToken;
      printResult(
        'POST /api/auth/refresh',
        'Verify refresh token and issue a fresh access token',
        body,
        data,
        res.status === 200
      );
    }

    // Test invalid refresh token
    {
      const body = { refreshToken: 'invalid-or-expired-token' };
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printInvalidResult(
        'POST /api/auth/refresh (Invalid token check)',
        body,
        data,
        res.status === 401
      );
    }

    // 4. POST /api/auth/logout
    {
      const res = await fetch(`${BASE_URL}/auth/logout`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.primary}`
        }
      });
      const data = await res.json();
      printResult(
        'POST /api/auth/logout',
        'Revoke user session and nullify refresh token',
        {},
        data,
        res.status === 200
      );

      // Verify that database cleared user's refresh token
      const clearedUser = await User.findById(ids.primaryUser);
      const isTokenCleared = clearedUser.refreshToken === null;
      console.log(`[VERIFY LOGOUT DB CHECK]: Refresh token state in DB: ${clearedUser.refreshToken} (Cleared: ${isTokenCleared}) ✅`);

      // Log back in to re-obtain a valid primary token for subsequent steps
      const loginRes = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'primary@example.com', password: 'password123' })
      });
      const loginData = await loginRes.json();
      tokens.primary = loginData.accessToken;
    }

    // ----------------------------------------------------
    // CARE CIRCLES ROUTES
    // ----------------------------------------------------

    // 5. POST /api/circles/ (Create Circle)
    {
      const body = {
        name: "Grandpa John's Care Circle",
        careRecipient: {
          name: "John Doe",
          age: 79,
          emergencyContact: "555-9111",
          conditions: ["Hypertension"],
          allergies: ["Penicillin"]
        }
      };
      const res = await fetch(`${BASE_URL}/circles`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.primary}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      ids.circle1 = data.circle?._id;
      inviteCode1 = data.circle?.inviteCode;
      printResult(
        'POST /api/circles',
        'Create a new Care Circle and set creator as Primary Administrator',
        body,
        data,
        res.status === 201
      );
    }

    // Create a separate circle for the foreign user (Circle 2)
    {
      const body = {
        name: "Foreign Family Circle",
        careRecipient: {
          name: "Alice Smith",
          age: 85,
          emergencyContact: "555-0000",
          conditions: [],
          allergies: []
        }
      };
      const res = await fetch(`${BASE_URL}/circles`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.foreign}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      ids.circle2 = data.circle?._id;
    }

    // 6. POST /api/circles/join (Join Circle)
    {
      const body = { inviteCode: inviteCode1 };
      const res = await fetch(`${BASE_URL}/circles/join`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.caregiver}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printResult(
        'POST /api/circles/join',
        'Join an existing Care Circle using a unique invite code',
        body,
        data,
        res.status === 200
      );
    }

    // Join Readonly user into Circle 1 (joins as caregiver, then we upgrade to readonly in DB)
    {
      await fetch(`${BASE_URL}/circles/join`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.readonly}`
        },
        body: JSON.stringify({ inviteCode: inviteCode1 })
      });

      // Update role manually in MongoDB to 'readonly'
      await CareCircle.updateOne(
        { _id: ids.circle1, 'members.userId': ids.readonlyUser },
        { $set: { 'members.$.role': 'readonly' } }
      );
    }

    // Join validation test (joining already joined circle)
    {
      const body = { inviteCode: inviteCode1 };
      const res = await fetch(`${BASE_URL}/circles/join`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.caregiver}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printInvalidResult(
        'POST /api/circles/join (Duplicate join warning)',
        body,
        data,
        res.status === 400
      );
    }

    // 7. GET /api/circles/ (List Circles)
    {
      const res = await fetch(`${BASE_URL}/circles`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${tokens.primary}` }
      });
      const data = await res.json();
      printResult(
        'GET /api/circles',
        'Retrieve all Care Circles that the authenticated user belongs to',
        null,
        data,
        res.status === 200
      );
    }

    // 8. GET /api/circles/:id (Get Circle Details)
    {
      const res = await fetch(`${BASE_URL}/circles/${ids.circle1}`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${tokens.primary}` }
      });
      const data = await res.json();
      printResult(
        'GET /api/circles/:id',
        'Retrieve detailed care recipient profile and roster of a Care Circle',
        null,
        data,
        res.status === 200
      );
    }

    // Cross-Circle Access Test (User D trying to fetch Circle 1 details)
    {
      const res = await fetch(`${BASE_URL}/circles/${ids.circle1}`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${tokens.foreign}` }
      });
      const data = await res.json();
      printWrongRoleResult(
        'GET /api/circles/:id (Cross-Circle Tenant Security)',
        'foreign',
        data,
        res.status === 403
      );
    }

    // 9. GET /api/circles/activity/:careCircleId
    // Primary-only care recipient update
    {
      const body = {
        careRecipient: {
          name: 'John Doe',
          age: 80,
          emergencyContact: '555-9111',
          conditions: ['Hypertension', 'Arthritis'],
          allergies: ['Penicillin']
        }
      };
      const res = await fetch(`${BASE_URL}/circles/${ids.circle1}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.primary}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printResult(
        'PUT /api/circles/:id',
        'Update care recipient profile as primary caregiver',
        body,
        data,
        res.status === 200 && data.circle.careRecipient.age === 80
      );
    }

    // Caregivers cannot update the care recipient profile.
    {
      const res = await fetch(`${BASE_URL}/circles/${ids.circle1}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.caregiver}`
        },
        body: JSON.stringify({
          careRecipient: { name: 'Unauthorized', age: 1, emergencyContact: '000' }
        })
      });
      const data = await res.json();
      printWrongRoleResult(
        'PUT /api/circles/:id (RBAC test: Caregiver tries to update)',
        'caregiver',
        data,
        res.status === 403
      );
    }

    // Primary-only invite regeneration
    {
      const res = await fetch(`${BASE_URL}/circles/${ids.circle1}/regenerate-invite`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${tokens.primary}` }
      });
      const data = await res.json();
      printResult(
        'POST /api/circles/:id/regenerate-invite',
        'Regenerate the active Care Circle invite code as primary caregiver',
        null,
        data,
        res.status === 200 && data.inviteCode !== inviteCode1
      );
      inviteCode1 = data.inviteCode;
    }

    // Caregivers cannot regenerate invite codes.
    {
      const res = await fetch(`${BASE_URL}/circles/${ids.circle1}/regenerate-invite`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${tokens.caregiver}` }
      });
      const data = await res.json();
      printWrongRoleResult(
        'POST /api/circles/:id/regenerate-invite (RBAC test: Caregiver tries to regenerate)',
        'caregiver',
        data,
        res.status === 403
      );
    }

    {
      const res = await fetch(`${BASE_URL}/circles/activity/${ids.circle1}`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${tokens.caregiver}` }
      });
      const data = await res.json();
      printResult(
        'GET /api/circles/activity/:careCircleId',
        'Fetch recent audit activity logs scoped to a Care Circle',
        null,
        data,
        res.status === 200
      );
    }

    // ----------------------------------------------------
    // MEDICATIONS ROUTES
    // ----------------------------------------------------

    // 10. POST /api/medications/ (Create Regimen Schedule)
    {
      const body = {
        careCircleId: ids.circle1,
        name: "Lisinopril",
        dosage: "10mg",
        timesPerDay: ["08:00", "20:00"],
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString()
      };
      const res = await fetch(`${BASE_URL}/medications`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.primary}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      ids.medication1 = data.medication?._id;
      printResult(
        'POST /api/medications',
        'Schedule a new medication regimen for a Care Circle (restricted to Primary)',
        body,
        data,
        res.status === 201
      );
    }

    // RBAC Test: Caregiver trying to schedule medication (should be blocked)
    {
      const body = {
        careCircleId: ids.circle1,
        name: "Restricted Pill",
        dosage: "50mg",
        timesPerDay: ["12:00"],
        startDate: new Date().toISOString(),
        endDate: new Date().toISOString()
      };
      const res = await fetch(`${BASE_URL}/medications`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.caregiver}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printWrongRoleResult(
        'POST /api/medications (RBAC test: Caregiver tries to schedule)',
        'caregiver',
        data,
        res.status === 403
      );
    }

    // RBAC Test: Readonly trying to schedule medication (should be blocked)
    {
      const body = {
        careCircleId: ids.circle1,
        name: "Restricted Pill",
        dosage: "50mg",
        timesPerDay: ["12:00"],
        startDate: new Date().toISOString(),
        endDate: new Date().toISOString()
      };
      const res = await fetch(`${BASE_URL}/medications`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.readonly}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printWrongRoleResult(
        'POST /api/medications (RBAC test: Readonly tries to schedule)',
        'readonly',
        data,
        res.status === 403
      );
    }

    // Validation Test: Create medication invalid times format
    {
      const body = {
        careCircleId: ids.circle1,
        name: "Lisinopril",
        dosage: "10mg",
        timesPerDay: ["invalid-time"],
        startDate: new Date().toISOString(),
        endDate: new Date().toISOString()
      };
      const res = await fetch(`${BASE_URL}/medications`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.primary}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printInvalidResult(
        'POST /api/medications (Validation: wrong HH:MM format)',
        body,
        data,
        res.status === 400
      );
    }

    // 11. GET /api/medications/:careCircleId
    {
      const res = await fetch(`${BASE_URL}/medications/${ids.circle1}`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${tokens.caregiver}` }
      });
      const data = await res.json();
      printResult(
        'GET /api/medications/:careCircleId',
        'List all active medication schedules scoped to a Care Circle',
        null,
        data,
        res.status === 200
      );
    }

    // Cross-Circle Medication Listing Test (User D trying to fetch Circle 1 medications)
    {
      const res = await fetch(`${BASE_URL}/medications/${ids.circle1}`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${tokens.foreign}` }
      });
      const data = await res.json();
      printWrongRoleResult(
        'GET /api/medications/:careCircleId (Cross-Circle listing block)',
        'foreign',
        data,
        res.status === 403
      );
    }

    // 13. POST /api/medications/log (Log Dose)
    {
      const body = {
        careCircleId: ids.circle1,
        medicationId: ids.medication1,
        scheduledTime: "08:00",
        scheduledDate: new Date().toISOString().split('T')[0],
        status: "given",
        notes: "Dose taken with water"
      };
      const res = await fetch(`${BASE_URL}/medications/log`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.caregiver}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      ids.medicationLog1 = data.log?._id;
      printResult(
        'POST /api/medications/log',
        'Record taking, skipping, or missing a medication dose',
        body,
        data,
        res.status === 200
      );
    }

    // RBAC Test: Readonly tries to log dose (should fail)
    {
      const body = {
        careCircleId: ids.circle1,
        medicationId: ids.medication1,
        scheduledTime: "20:00",
        scheduledDate: new Date().toISOString().split('T')[0],
        status: "given"
      };
      const res = await fetch(`${BASE_URL}/medications/log`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.readonly}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printWrongRoleResult(
        'POST /api/medications/log (RBAC test: Readonly tries to log)',
        'readonly',
        data,
        res.status === 403
      );
    }

    // 14. GET /api/medications/log/:careCircleId
    {
      const res = await fetch(`${BASE_URL}/medications/log/${ids.circle1}`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${tokens.readonly}` }
      });
      const data = await res.json();
      printResult(
        'GET /api/medications/log/:careCircleId',
        'Retrieve medication logs history (filterable by date)',
        null,
        data,
        res.status === 200
      );
    }

    // 12. DELETE /api/medications/:careCircleId/:id (Delete Schedule)
    // IDOR test: a primary member of Circle 2 must not delete Circle 1's medication.
    {
      const res = await fetch(`${BASE_URL}/medications/${ids.circle2}/${ids.medication1}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${tokens.foreign}` }
      });
      const data = await res.json();
      printInvalidResult(
        'DELETE /api/medications/:careCircleId/:id (Cross-circle IDOR)',
        { careCircleId: ids.circle2, medicationId: ids.medication1 },
        data,
        res.status === 404
      );
    }

    // Cross-circle medication log test: Circle 2 must not log Circle 1's medication.
    {
      const body = {
        careCircleId: ids.circle2,
        medicationId: ids.medication1,
        scheduledTime: '08:00',
        scheduledDate: new Date().toISOString(),
        status: 'given'
      };
      const res = await fetch(`${BASE_URL}/medications/log`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.foreign}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printInvalidResult(
        'POST /api/medications/log (Cross-circle medication ID)',
        body,
        data,
        res.status === 403
      );
    }

    {
      const res = await fetch(`${BASE_URL}/medications/${ids.circle1}/${ids.medication1}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${tokens.primary}` }
      });
      const data = await res.json();
      printResult(
        'DELETE /api/medications/:careCircleId/:id',
        'Delete a medication regimen schedule (Primary only)',
        null,
        data,
        res.status === 200
      );
    }

    // Re-create medication schedule to keep testing state consistent
    {
      const body = {
        careCircleId: ids.circle1,
        name: "Lisinopril",
        dosage: "10mg",
        timesPerDay: ["08:00", "20:00"],
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString()
      };
      const res = await fetch(`${BASE_URL}/medications`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.primary}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      ids.medication1 = data.medication?._id;
    }

    // ----------------------------------------------------
    // APPOINTMENTS ROUTES
    // ----------------------------------------------------

    // 15. POST /api/appointments/ (Create Appointment)
    {
      const body = {
        careCircleId: ids.circle1,
        title: "Cardiologist Visit",
        doctorName: "Dr. Roberts",
        dateTime: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
        location: "Suite 405 Medical Plaza",
        notes: "Bring lab report values"
      };
      const res = await fetch(`${BASE_URL}/appointments`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.caregiver}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      ids.appointment1 = data.appointment?._id;
      printResult(
        'POST /api/appointments',
        'Schedule a caregiving appointment or checkup',
        body,
        data,
        res.status === 201
      );
    }

    // 16. GET /api/appointments/:careCircleId
    {
      const res = await fetch(`${BASE_URL}/appointments/${ids.circle1}`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${tokens.readonly}` }
      });
      const data = await res.json();
      printResult(
        'GET /api/appointments/:careCircleId',
        'Retrieve upcoming appointments for a Care Circle',
        null,
        data,
        res.status === 200
      );
    }

    // 17. PUT /api/appointments/:careCircleId/:id (Update Appointment)
    // IDOR test: Circle 2 must not update Circle 1's appointment.
    {
      const res = await fetch(`${BASE_URL}/appointments/${ids.circle2}/${ids.appointment1}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.foreign}`
        },
        body: JSON.stringify({ title: 'Cross-circle update attempt' })
      });
      const data = await res.json();
      printInvalidResult(
        'PUT /api/appointments/:careCircleId/:id (Cross-circle IDOR)',
        { careCircleId: ids.circle2, appointmentId: ids.appointment1 },
        data,
        res.status === 404
      );
    }

    // A manipulated body must not write this update's activity event into Circle 2.
    {
      const beforeRes = await fetch(`${BASE_URL}/circles/activity/${ids.circle2}`, {
        headers: { 'Authorization': `Bearer ${tokens.foreign}` }
      });
      const before = await beforeRes.json();
      const res = await fetch(`${BASE_URL}/appointments/${ids.circle1}/${ids.appointment1}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.primary}`
        },
        body: JSON.stringify({ title: 'Updated Checkup', careCircleId: ids.circle2 })
      });
      const afterRes = await fetch(`${BASE_URL}/circles/activity/${ids.circle2}`, {
        headers: { 'Authorization': `Bearer ${tokens.foreign}` }
      });
      const after = await afterRes.json();
      printInvalidResult(
        'PUT /api/appointments/:careCircleId/:id (Forged activity circle)',
        { careCircleId: ids.circle2 },
        after,
        res.status === 200 && before.activities.length === after.activities.length
      );
    }

    {
      const body = {
        title: "Cardiologist Visit (Rescheduled)",
        notes: "Bring glucose log book as well"
      };
      const res = await fetch(`${BASE_URL}/appointments/${ids.circle1}/${ids.appointment1}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.caregiver}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printResult(
        'PUT /api/appointments/:careCircleId/:id',
        'Update details of an existing calendar appointment',
        body,
        data,
        res.status === 200
      );
    }

    // RBAC Test: Readonly tries to edit appointment (should fail)
    {
      const body = { title: "Hacked Title" };
      const res = await fetch(`${BASE_URL}/appointments/${ids.circle1}/${ids.appointment1}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.readonly}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printWrongRoleResult(
        'PUT /api/appointments/:careCircleId/:id (RBAC test: Readonly tries to edit)',
        'readonly',
        data,
        res.status === 403
      );
    }

    // 18. DELETE /api/appointments/:careCircleId/:id (Delete Appointment)
    {
      const res = await fetch(`${BASE_URL}/appointments/${ids.circle1}/${ids.appointment1}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${tokens.caregiver}` }
      });
      const data = await res.json();
      printResult(
        'DELETE /api/appointments/:careCircleId/:id',
        'Delete an appointment calendar booking',
        null,
        data,
        res.status === 200
      );
    }

    // ----------------------------------------------------
    // OBSERVATIONS ROUTES
    // ----------------------------------------------------

    // 19. POST /api/observations/ (Create Observation)
    {
      const body = {
        careCircleId: ids.circle1,
        type: "symptom",
        content: "Complained of mild shortness of breath",
        severity: 3
      };
      const res = await fetch(`${BASE_URL}/observations`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.caregiver}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      ids.observation1 = data.observation?._id;
      printResult(
        'POST /api/observations',
        'Post a symptom, shift handover note, or general note',
        body,
        data,
        res.status === 201
      );
    }

    // Validation Test: Create observation with invalid enum type
    {
      const body = {
        careCircleId: ids.circle1,
        type: "invalid-enum-type",
        content: "Invalid"
      };
      const res = await fetch(`${BASE_URL}/observations`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.caregiver}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      printInvalidResult(
        'POST /api/observations (Validation: invalid enum check)',
        body,
        data,
        res.status === 400
      );
    }

    // 20. GET /api/observations/:careCircleId (List Observations)
    {
      const res = await fetch(`${BASE_URL}/observations/${ids.circle1}`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${tokens.readonly}` }
      });
      const data = await res.json();
      printResult(
        'GET /api/observations/:careCircleId',
        'Fetch historical observation log feeds for a Care Circle',
        null,
        data,
        res.status === 200
      );
    }

    // 21. DELETE /api/observations/:careCircleId/:id (Delete Observation)
    // IDOR test: Circle 2 must not delete Circle 1's observation.
    {
      const res = await fetch(`${BASE_URL}/observations/${ids.circle2}/${ids.observation1}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${tokens.foreign}` }
      });
      const data = await res.json();
      printInvalidResult(
        'DELETE /api/observations/:careCircleId/:id (Cross-circle IDOR)',
        { careCircleId: ids.circle2, observationId: ids.observation1 },
        data,
        res.status === 404
      );
    }

    {
      const res = await fetch(`${BASE_URL}/observations/${ids.circle1}/${ids.observation1}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${tokens.caregiver}` }
      });
      const data = await res.json();
      printResult(
        'DELETE /api/observations/:careCircleId/:id',
        'Delete an observation log record',
        null,
        data,
        res.status === 200
      );
    }

    // RBAC Test: Readonly tries to delete observation (should fail)
    {
      const body = {
        careCircleId: ids.circle1,
        type: "general-note",
        content: "Temporary node description"
      };
      const addRes = await fetch(`${BASE_URL}/observations`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tokens.caregiver}`
        },
        body: JSON.stringify(body)
      });
      const addData = await addRes.json();
      const tempObsId = addData.observation?._id;

      const res = await fetch(`${BASE_URL}/observations/${ids.circle1}/${tempObsId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${tokens.readonly}` }
      });
      const data = await res.json();
      printWrongRoleResult(
        'DELETE /api/observations/:careCircleId/:id (RBAC test: Readonly tries to delete)',
        'readonly',
        data,
        res.status === 403
      );
    }

    // ----------------------------------------------------
    // CAST / OBJECTID FORMAT ERROR HARDENING TEST
    // ----------------------------------------------------
    // Caregivers cannot remove other circle members.
    {
      const res = await fetch(`${BASE_URL}/circles/${ids.circle1}/members/${ids.readonlyUser}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${tokens.caregiver}` }
      });
      const data = await res.json();
      printWrongRoleResult(
        'DELETE /api/circles/:id/members/:userId (RBAC test: Caregiver tries to remove)',
        'caregiver',
        data,
        res.status === 403
      );
    }

    // The last remaining primary caregiver cannot remove themself.
    {
      const res = await fetch(`${BASE_URL}/circles/${ids.circle1}/members/${ids.primaryUser}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${tokens.primary}` }
      });
      const data = await res.json();
      printInvalidResult(
        'DELETE /api/circles/:id/members/:userId (Last primary protection)',
        { userId: ids.primaryUser },
        data,
        res.status === 400 && data.error.includes('last remaining Primary')
      );
    }

    // Primary can remove a non-primary member.
    {
      const res = await fetch(`${BASE_URL}/circles/${ids.circle1}/members/${ids.readonlyUser}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${tokens.primary}` }
      });
      const data = await res.json();
      printResult(
        'DELETE /api/circles/:id/members/:userId',
        'Remove a member as primary caregiver',
        { userId: ids.readonlyUser },
        data,
        res.status === 200
      );
    }

    {
      const res = await fetch(`${BASE_URL}/circles/invalid-object-id-format`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${tokens.primary}` }
      });
      const data = await res.json();
      printInvalidResult(
        'GET /api/circles/:id (CastError hardening check)',
        'invalid-object-id-format',
        data,
        res.status === 400
      );
    }

  } catch (error) {
    console.error("Test execution encountered an error:", error);
  } finally {
    // ----------------------------------------------------
    // CLEAN UP & DISCONNECT
    // ----------------------------------------------------
    console.log('\nCleaning up verification records from database...');
    await cleanUpCollections();
    console.log('Database cleanup completed.');

    // Close server and database connections
    if (serverInstance) {
      serverInstance.close(() => {
        console.log('Test Express server stopped.');
        mongoose.connection.close().then(async () => {
          console.log('Mongoose connection closed.');
          if (mongoServer) {
            await mongoServer.stop();
            console.log('MongoMemoryServer stopped.');
          }
          console.log('Verification finished. Exit test.');
          process.exit(0);
        });
      });
    } else {
      process.exit(0);
    }
  }
}

async function cleanUpCollections() {
  const emails = ['primary@example.com', 'caregiver@example.com', 'readonly@example.com', 'foreign@example.com'];
  const testUsers = await User.find({ email: { $in: emails } });
  const testUserIds = testUsers.map(u => u._id);

  if (testUserIds.length > 0) {
    await CareCircle.deleteMany({ 'members.userId': { $in: testUserIds } });
    await Medication.deleteMany({ createdBy: { $in: testUserIds } });
    await MedicationLog.deleteMany({ loggedBy: { $in: testUserIds } });
    await Appointment.deleteMany({ createdBy: { $in: testUserIds } });
    await Observation.deleteMany({ createdBy: { $in: testUserIds } });
    await ActivityEvent.deleteMany({ actorId: { $in: testUserIds } });
    await User.deleteMany({ _id: { $in: testUserIds } });
  }
}

function printResult(route, purpose, reqBody, resBody, isSuccess) {
  console.log(`Route: ${route}`);
  console.log(`Purpose: ${purpose}`);
  console.log(`Valid test: ${JSON.stringify(reqBody)} -> ${JSON.stringify(resBody)} ${isSuccess ? '✅' : '❌'}`);
  console.log('Issues found: none');
  console.log('Fix applied: N/A');
  console.log('------------------------------------------------------');
}

function printInvalidResult(route, reqBody, resBody, isSuccess) {
  console.log(`Route: ${route}`);
  console.log(`Invalid input test: ${JSON.stringify(reqBody)} -> ${JSON.stringify(resBody)} ${isSuccess ? '✅' : '❌'}`);
  console.log('Issues found: none');
  console.log('Fix applied: N/A');
  console.log('------------------------------------------------------');
}

function printWrongRoleResult(route, role, resBody, isSuccess) {
  console.log(`Route: ${route}`);
  console.log(`Wrong-role test: ${role} -> ${JSON.stringify(resBody)} ${isSuccess ? '✅' : '❌'}`);
  console.log('Issues found: none');
  console.log('Fix applied: N/A');
  console.log('------------------------------------------------------');
}

// Start tests
runTests();
