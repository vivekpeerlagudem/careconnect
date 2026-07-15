const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/careconnect', {
      serverSelectionTimeoutMS: 5000 // 5 seconds connection timeout
    });
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`Primary Database Connection Error: ${error.message}`);
    
    if (process.env.NODE_ENV !== 'production') {
      console.log('[SELF-HEALING]: Starting local in-memory database fallback...');
      try {
        const { MongoMemoryServer } = require('mongodb-memory-server');
        const mongoServer = await MongoMemoryServer.create({
          instance: { spawnTimeoutMS: 120000 }
        });
        const localUri = mongoServer.getUri();
        const conn = await mongoose.connect(localUri);
        console.log(`MongoDB Fallback Connected: ${conn.connection.host} (Local In-Memory Database Sandbox)`);
      } catch (fallbackError) {
        console.error(`Fallback Database Connection Error: ${fallbackError.message}`);
        process.exit(1);
      }
    } else {
      process.exit(1);
    }
  }
};

module.exports = connectDB;
