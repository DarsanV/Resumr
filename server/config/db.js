const mongoose = require("mongoose");

module.exports = async function connectDB() {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000, maxPoolSize: 10, waitQueueTimeoutMS: 5000 });
  console.log("MongoDB connected");
};
