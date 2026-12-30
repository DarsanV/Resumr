const router = require("express").Router();
const bcrypt = require("bcrypt");
const { randomBytes } = require("node:crypto");
const { rateLimit } = require("express-rate-limit");
const User = require("../models/User");
const validate = require("../middleware/validation");
const { startSession, readSession, logout } = require("../middleware/auth");

const attempts = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Too many attempts. Try again in 15 minutes." },
});
// Keep bcrypt work comparable for unknown accounts and incorrect passwords.
const dummyHash = bcrypt.hashSync(randomBytes(32), 12);

router.post("/register", attempts, validate.register, async (req, res) => {
  const user = await User.register(req.body);
  await startSession(user, res);
  res.status(201).json({ success: true, user });
});

router.post("/login", attempts, validate.login, async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select("+passwordHash");
  const matches = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
  if (!matches || !user) {
    return res.status(401).json({ success: false, message: "Email or password is incorrect." });
  }
  await startSession(user, res);
  res.json({ success: true, user });
});

router.get("/me", readSession, (req, res) => {
  res.json({ success: true, user: req.user ?? null });
});
router.post("/logout", readSession, logout);

module.exports = router;
