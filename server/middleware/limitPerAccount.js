const { rateLimit } = require("express-rate-limit");

module.exports = function limitPerAccount(limit) {
  return rateLimit({
    windowMs: 60000, limit, keyGenerator: req => req.user.id,
    standardHeaders: "draft-8", legacyHeaders: false,
    message: { success: false, message: "Too many requests. Wait a minute, then try again." },
  });
};
