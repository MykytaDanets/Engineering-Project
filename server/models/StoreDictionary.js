const mongoose = require('mongoose');

const correctionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true },
  },
  { _id: false },
);

const storeDictionarySchema = new mongoose.Schema(
  {
    store: { type: String, required: true }, //normalised store name, e.g. "biedronka"
    text: { type: String, required: true }, //normalised receipt line, e.g. "SER GOUDA PLAST"
    corrections: [correctionSchema], //one per user

    //entries from before corrections were kept per user, updatedBy made the correction
    name: { type: String, trim: true },
    category: { type: String },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

storeDictionarySchema.index({ store: 1, text: 1 }, { unique: true });

module.exports = mongoose.model('StoreDictionary', storeDictionarySchema);
