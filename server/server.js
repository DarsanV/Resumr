require("dotenv").config({ quiet: true });
const { once } = require("node:events");
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const JobAnalysis = require("./models/JobAnalysis");
const CompanyVerification = require("./models/CompanyVerification");
const { Application, Activity, Snapshot } = require("./models/Application");
const User = require("./models/User");
const { Profile, Resume } = require("./models/career");

async function startServer() {
  const { CLIENT_URL, JWT_SECRET, MONGODB_URI, NODE_ENV, PORT = 5001 } = process.env;
  const port = Number(PORT);
  if (!MONGODB_URI || !JWT_SECRET || Buffer.byteLength(JWT_SECRET.trim()) < 32 ||
      !Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid configuration");
  const client = new URL(CLIENT_URL);
  if (client.origin !== CLIENT_URL || !["http:", "https:"].includes(client.protocol)
      || (NODE_ENV === "production" && client.protocol !== "https:")) {
    throw new Error("Invalid client origin");
  }
  const app = require("./app");
  const { closeBrowsers } = require("./services/pdf");
  const { drain } = require("./routes/verifications");
  await connectDB();
  await Promise.all([Application, Activity, Snapshot, User, Profile, Resume, JobAnalysis, CompanyVerification]
    .map(model => model.init()));
  const server = app.listen(port, "0.0.0.0");
  await once(server, "listening");
  console.log("Resumr server running on port " + port);

  async function shutdown() {
    if (app.locals.draining) return;
    app.locals.draining = true;
    // Stay inside the platform's normal shutdown window, even with stuck I/O.
    const stop = setTimeout(() => process.exit(1), 29000);
    stop.unref();
    let timeout;
    try {
      const closed = new Promise(resolve => server.close(resolve));
      await Promise.race([
        closed.then(drain),
        new Promise(resolve => { timeout = setTimeout(resolve, 23000); }),
      ]);
      server.closeAllConnections();
      await closeBrowsers();
      await mongoose.disconnect();
      console.log("Resumr stopped");
    } finally {
      clearTimeout(timeout);
    }
  }
  for (const signal of ["SIGTERM", "SIGINT"]) {
    process.on(signal, () => shutdown().catch(() => {
      console.error("Shutdown failed");
      process.exitCode = 1;
    }));
  }
}

startServer().catch(async () => {
  console.error("Startup failed. Check PORT, CLIENT_URL, MONGODB_URI, JWT_SECRET and database access.");
  await mongoose.disconnect();
  process.exitCode = 1;
});
