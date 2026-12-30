const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  sessions: { type: [String], select: false, default: [] },
}, { timestamps: true });

userSchema.statics.register = async function ({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, 12);
  return this.create({ name, email, passwordHash });
};

// Use an explicit allowlist even for newly created documents and login queries.
userSchema.methods.toJSON = function () {
  return { id: this.id, name: this.name, email: this.email };
};

module.exports = mongoose.model("User", userSchema);
