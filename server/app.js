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

//the access test goes through this list, so add new routers here
app.routers = {
  '/api/auth': authRoutes,
  '/api/pantry': pantryRoutes,
  '/api/recipes': recipesRoutes,
  '/api/billing': billingRoutes,
  '/api/receipts': receiptsRoutes,
  '/api/planner': plannerRoutes,
  '/api/shopping': shoppingRoutes,
  '/api/household': householdRoutes,
  '/api/jobs': jobsRoutes,
  '/api/promo': promoRoutes,
};
Object.entries(app.routers).forEach(([path, router]) => app.use(path, router));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
