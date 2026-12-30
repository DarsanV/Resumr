const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const { rateLimit } = require("express-rate-limit");
const auth = require("./routes/auth");
const ServiceError = require("./services/ServiceError");
const career = require("./routes/career");

const app = express();
app.disable("x-powered-by");
app.use(cors({
  origin: process.env.CLIENT_URL,
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE"],
  allowedHeaders: ["Content-Type", "X-Resumr-Request", "X-Resumr-Account"],
}));
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  // Require an exact trusted origin plus a non-simple header, even before login.
  if (req.get("Origin") !== process.env.CLIENT_URL || req.get("X-Resumr-Request") !== "1") {
    return res.status(403).json({ success: false, message: "Request origin or header rejected." });
  }
  next();
});

app.get("/api/health", (req, res) => {
  res.json({ success: true, message: "Resumr API is running" });
});

app.use("/api", rateLimit({
  windowMs: 60 * 1000, limit: 180, standardHeaders: "draft-8", legacyHeaders: false,
  message: { success: false, message: "Too many requests. Try again in a minute." },
}));
app.use(cookieParser());
app.use(express.json({ limit: "256kb" }));
app.use("/api/auth", auth);
app.use("/api", career);
app.use((req, res) => res.status(404).json({ success: false, message: "Route not found." }));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ServiceError) {
    return res.status(error.status).json({ success: false, message: error.message });
  }
  if (error.code === 11000 && error.keyPattern?.email) {
    return res.status(409).json({ success: false, message: "An account with this email already exists." });
  }
  if (error.status === 413) {
    return res.status(413).json({ success: false, message: "Data is too large. Shorten the entries and try again." });
  }
  if (error.status === 400 || error.status === 415 || error.name === "ValidationError") {
    return res.status(400).json({ success: false, message: "Invalid request data." });
  }
  console.error("Request failed", error.name);
  res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
});

module.exports = app;
