const jwt = require("jsonwebtoken");
const { randomUUID } = require("node:crypto");
const User = require("../models/User");

const secure = process.env.NODE_ENV === "production";
const cookieName = secure ? "__Host-resumr" : "resumr";
const cookie = { httpOnly: true, secure, sameSite: "strict", path: "/" };
const lifetime = 7 * 24 * 60 * 60;
const claims = { issuer: "resumr-api", audience: "resumr-client" };

async function startSession(user, res) {
  const jwtid = randomUUID();
  const token = jwt.sign({}, process.env.JWT_SECRET, {
    ...claims, subject: user.id, jwtid, algorithm: "HS256", expiresIn: lifetime,
  });
  // Bound per-user storage and allow logout to revoke just this browser's token.
  await User.updateOne({ _id: user._id }, {
    $push: { sessions: { $each: [jwtid], $slice: -10 } },
  });
  res.cookie(cookieName, token, { ...cookie, maxAge: lifetime * 1000 });
}

async function readSession(req, res, next) {
  const token = req.cookies[cookieName];
  if (!token) return next();
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { ...claims, algorithms: ["HS256"] });
  } catch {
    return next();
  }
  req.user = await User.findOne({ _id: payload.sub, sessions: payload.jti });
  req.sessionId = payload.jti;
  next();
}

function requireUser(req, res, next) {
  // A stale tab must never save its form into a newly signed-in account.
  const account = req.get("X-Resumr-Account");
  if (!req.user || (account && account !== req.user.id)) {
    return res.status(401).json({ success: false, message: "Please sign in again." });
  }
  next();
}

async function logout(req, res) {
  if (req.user) {
    await User.updateOne({ _id: req.user._id }, { $pull: { sessions: req.sessionId } });
  }
  res.clearCookie(cookieName, cookie);
  res.json({ success: true });
}

module.exports = { startSession, readSession, requireUser, logout };
