const mongoose = require('mongoose');

//daily totals only, no user ids
const promoStatSchema = new mongoose.Schema({
  day: { type: String, required: true }, //YYYY-MM-DD
  kind: { type: String, enum: ['sponsored', 'partner'], required: true },
  targetId: { type: String, required: true },
  views: { type: Number, default: 0 },
  clicks: { type: Number, default: 0 },
});

promoStatSchema.index({ day: 1, kind: 1, targetId: 1 }, { unique: true });

module.exports = mongoose.model('PromoStat', promoStatSchema);
