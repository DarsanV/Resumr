require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const JobAnalysis = require("./models/JobAnalysis");
const CompanyVerification = require("./models/CompanyVerification");
const User = require("./models/User");
const { Profile, Resume } = require("./models/career");

async function startServer() {
  const { CLIENT_URL, JWT_SECRET, MONGODB_URI, NODE_ENV, PORT = 5001 } = process.env;
  if (!MONGODB_URI || !JWT_SECRET || Buffer.byteLength(JWT_SECRET.trim()) < 32) {
    throw new Error("Missing database URI or signing key");
  }
  const client = new URL(CLIENT_URL);
  if (client.origin !== CLIENT_URL || !["http:", "https:"].includes(client.protocol)
      || (NODE_ENV === "production" && client.protocol !== "https:")) {
    throw new Error("Invalid client origin");
  }
  const app = require("./app");
  await connectDB();
  await Promise.all([User.init(), Profile.init(), Resume.init(), JobAnalysis.init(), CompanyVerification.init()]);
  app.listen(PORT, () => console.log(`Resumr server running on port ${PORT}`));
}

startServer().catch(async error => {
  console.error("Startup failed. Check CLIENT_URL, MONGODB_URI, JWT_SECRET and database access.", error.name);
  await mongoose.disconnect();
  process.exitCode = 1;
});
