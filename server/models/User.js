const mongoose = require('mongoose');

const emailTokenSchema = new mongoose.Schema(
  {
    hash: { type: String },
    expires: { type: Date },
    sentAt: { type: Date },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email format'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
    },

    tokenVersion: { type: Number, default: 0 },
    emailVerified: { type: Boolean }, //missing on accounts from before verification, they count as verified
    verifyToken: { type: emailTokenSchema, select: false },
    resetToken: { type: emailTokenSchema, select: false },

    stripeCustomerId: { type: String, index: true, sparse: true },
    stripeSubscriptionId: { type: String },
    subscriptionStatus: { type: String, default: 'none' },
    currentPeriodEnd: { type: Date },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    graceUntil: { type: Date },
    failedInvoiceId: { type: String }, //already emailed about it

    householdId: { type: mongoose.Schema.Types.ObjectId, ref: 'Household', default: null },
    emailReminders: { type: Boolean, default: true },

    preferences: {
      diet: { type: String, default: '' },
      intolerances: { type: [String], default: [] },
      servings: { type: Number, default: 2, min: 1, max: 20 },
    },

    usage: {
      searchesDay: { type: String, default: '' }, //YYYY-MM-DD
      searchesCount: { type: Number, default: 0 },
      receiptsMonth: { type: String, default: '' }, //YYYY-MM
      receiptsCount: { type: Number, default: 0 },
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model('User', userSchema);
