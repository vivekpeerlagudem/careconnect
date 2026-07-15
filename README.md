# CareConnect — Real-Time Family Caregiving Coordination Platform

CareConnect is a full-stack MERN application that helps families coordinate the care of an elderly or chronically ill relative in real time. 

Often, multiple caregivers (family members, hired aides) coordinate medication logs, doctor appointments, and physical observations using scattered text threads, emails, spreadsheets, or memory. This fragmentation leads to missed doses, duplicated visits, and lack of visibility. CareConnect solves this by providing a unified, real-time dashboard displaying patient status, scheduling, symptom trackers, and active caregiver presence.

---

## 1. Architecture Overview & Design Patterns

CareConnect follows the **REST-Write / Socket-Broadcast** architecture:

```
                  +-----------------------------------+
                  |        Caregiver (Client)         |
                  +-------+--------------------+------+
                          |                    ^
              1. HTTP POST|                    | 4. Socket.io
             (REST Write) |                    | (Real-time Broadcast)
                          v                    |
                  +-------+--------------------+------+
                  |        Express.js Server          |
                  +-------+--------------------+------+
                          |                    |
             2. DB Save   |                    | 3. Emit Room
             (Mongoose)   v                    |    Broadcast
                  +-------+--------------------+------+
                  |        MongoDB Database           |
                  +-----------------------------------+
```

### Why REST-Write / Socket-Broadcast?
* **Transactional Reliability:** Writes go through standard REST controllers which authenticate using token headers, execute schema-level validations via `express-validator`, and return standard HTTP statuses.
* **Separation of Concerns:** Socket.io is used strictly as a real-time event distribution layer. Sockets do not perform raw database mutations.
* **Security & Auditing:** Route protection and circle-level role validation (RBAC) are checked easily on Express middlewares before database commits occur.

---

## 2. Real-Time Mechanics (Socket.io)

### Room Partitioning
We avoid cross-tenant information leaks by partitioning socket connections using Mongoose `CareCircle` IDs:
```javascript
socket.join(careCircleId);
```
All broadcasts are room-scoped (`io.to(careCircleId).emit(...)`). Sockets outside of the Care Circle receive zero events.

### Presence Tracking
Caregiver online indicators are tracked dynamically by inspecting active socket connections inside the circle's room. This prevents in-memory leaks and keeps client presences accurate on disconnect.

### Missed Medication Safety Net (Background Cron)
We run a background scheduler (`node-cron`) inside the Express app. Every minute, it checks active regimens. If a medication time slot is overdue by 45 minutes and no caregiver has logged the dose, the system:
1. Commits a **Missed** status log in MongoDB.
2. Saves a warning alert to `ActivityEvents`.
3. Broadcasts `alert:missedMedication` to the Care Circle socket room, triggering a banner alarm and chime on caregivers' dashboards.

---

## 3. Data Schema Definitions

* **`User`**: Account identity details, bcrypt hashed passwords, and a JWT refresh token reference.
* **`CareCircle`**: Houses the care recipient profile (allergies, clinical details) and members roster containing caregiver user IDs and roles (`primary` admin, `caregiver`, `readonly`).
* **`Medication`**: Represents medication regimens scheduled by circle admins, containing dosage and target times (e.g., `["08:00", "20:00"]`).
* **`MedicationLog`**: Holds checklist check-off statuses (`given`, `skipped`, `missed`) logged at particular slots. Enforces a compound unique index on `{ medicationId, scheduledDate, scheduledTime }`.
* **`Appointment`**: Chronological log of clinical visits and therapy dates.
* **`Observation`**: Captures notes, shift handovers, and symptoms (rated on a 1-5 severity scale).
* **`ActivityEvent`**: Audit logs populating the live care feed dashboard.

---

## 4. Setup & Installation Instructions

### Prerequisites
* Node.js (v18+)
* MongoDB (Local installation or MongoDB Atlas cluster connection string)

### 1. Backend Setup
1. Open a terminal and navigate to `/server`:
   ```bash
   cd server
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure the `.env` file with your credentials:
   ```env
   PORT=5000
   MONGODB_URI=mongodb://localhost:27017/careconnect
   JWT_ACCESS_SECRET=your_short_term_access_secret
   JWT_REFRESH_SECRET=your_long_term_refresh_secret
   NODE_ENV=development
   ```
4. Start the development server (uses `nodemon` for auto-restart):
   ```bash
   npm run dev
   ```

### 2. Frontend Setup
1. Open a separate terminal and navigate to `/client`:
   ```bash
   cd client
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the Vite React development server:
   ```bash
   npm run dev
   ```
4. Open the displayed URL in your browser (usually `http://localhost:5173`).

---

## 5. Out of Scope / Future Work
For a production, clinical-ready release, the following items are listed for development:
* **HIPAA Compliance:** Incorporate end-to-end data encryption at rest and in transit, complete access audit logging, and run on a HIPAA-compliant cloud hosting environment.
* **Payments & Billing:** Integrate Stripe billing to allow families to coordinate paid aides, track shift hours, and execute payroll directly.
* **Native Mobile Applications:** Rebuild the client layer using React Native to support system push notifications, background sync, and offline logging for remote aides.
* **Video & Audio Calling:** Set up WebRTC signaling to let caregivers trigger quick video sessions or medical consults inside circles.
* **ML Health Predictions:** Analyze symptom diary notes and medication log histories using light machine learning models to highlight declining health trends to circle primary admins.
