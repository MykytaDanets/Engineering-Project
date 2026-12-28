const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const authRoutes = require('./routes/auth');
const pantryRoutes = require('./routes/pantry');
const recipesRoutes = require('./routes/recipes');
const billingRoutes = require('./routes/billing');
const webhookRoutes = require('./routes/webhook');
const receiptsRoutes = require('./routes/receipts');
const plannerRoutes = require('./routes/planner');
const shoppingRoutes = require('./routes/shopping');
const householdRoutes = require('./routes/household');
const jobsRoutes = require('./routes/jobs');
const promoRoutes = require('./routes/promo');
const { notFound, errorHandler } = require('./middleware/errors');

const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));

app.use('/api/billing/webhook', webhookRoutes);

app.use(express.json({ limit: '500kb' }));
app.use((req, _res, next) => {
  req.body ??= {};
  next();
});

app.use('/api/auth', authRoutes);
app.use('/api/pantry', pantryRoutes);
app.use('/api/recipes', recipesRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/receipts', receiptsRoutes);
app.use('/api/planner', plannerRoutes);
app.use('/api/shopping', shoppingRoutes);
app.use('/api/household', householdRoutes);
app.use('/api/jobs', jobsRoutes);
app.use('/api/promo', promoRoutes);

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
