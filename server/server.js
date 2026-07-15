const express = require('express');
const http = require('http');
const cors = require('cors');
const socketIo = require('socket.io');
require('dotenv').config();

const connectDB = require('./config/db');
const socketHandler = require('./sockets/socketHandler');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true
  }
});

// Attach socket server instance to app to allow controllers to trigger broadcasts
app.set('io', io);
socketHandler(io);

// Start the background cron job for checking missed medication regimens
const startMissedMedicationJob = require('./jobs/missedMedChecker');
startMissedMedicationJob(io);

// Connect to Database
connectDB();

// Middleware
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true
}));
app.use(express.json());

// Routes
const authRoutes = require('./routes/authRoutes');
const circleRoutes = require('./routes/circleRoutes');
const medRoutes = require('./routes/medRoutes');
const apptRoutes = require('./routes/apptRoutes');
const obsRoutes = require('./routes/obsRoutes');

app.use('/api/auth', authRoutes);
app.use('/api/circles', circleRoutes);
app.use('/api/medications', medRoutes);
app.use('/api/appointments', apptRoutes);
app.use('/api/observations', obsRoutes);

// Basic test/health endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', message: 'CareConnect Server is running' });
});

// Centralized error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);

  // MongoDB duplicate key error handling (code 11000)
  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      error: 'Resource already exists (duplicate key error).'
    });
  }

  // Mongoose validation error handling
  if (err.name === 'ValidationError') {
    const errorMessages = Object.values(err.errors).map(val => val.message);
    return res.status(400).json({
      success: false,
      error: errorMessages.join(', ')
    });
  }

  // CastError (e.g. invalid ObjectId format)
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      error: `Invalid formatted ID: ${err.value}`
    });
  }

  res.status(err.status || 500).json({
    success: false,
    error: err.message || 'Internal Server Error'
  });
});

const PORT = process.env.PORT || 5000;
const runningServer = server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

module.exports = { app, server: runningServer };
