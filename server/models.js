const m = require('mongoose');
const { Schema } = m;

const User = m.model('User', new Schema({
  name: String,
  email: { type: String, unique: true, lowercase: true, trim: true },
  password: String,
}, { timestamps: true }));

const Api = m.model('Api', new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  name: String,
  url: String,
  method: { type: String, enum: ['GET', 'HEAD', 'POST'], default: 'GET' },
  intervalMin: { type: Number, default: 5, min: 1, max: 60 },
  lastChecked: Date,
}, { timestamps: true }));

// Logs auto-delete after 14 days
const Log = m.model('Log', new Schema({
  api: { type: Schema.Types.ObjectId, index: true },
  status: Number,
  ok: Boolean,
  ms: Number,
  error: String,
  anomaly: Boolean,
  at: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 14 },
}));

module.exports = { User, Api, Log };
