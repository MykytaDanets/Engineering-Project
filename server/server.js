require('dotenv').config();
const http = require('http');
const mongoose = require('mongoose');
const app = require('./app');
const { checkEnv } = require('./config/env');
const { initRealtime, closeRealtime } = require('./services/realtime');

const PORT = process.env.PORT || 5000;
const SHUTDOWN_MS = 10000;

const { missing, warnings } = checkEnv();
warnings.forEach((warning) => console.warn(warning));
if (missing.length) {
  console.error(`The server can't start without: ${missing.join(', ')}. Add them to server/.env or to the settings on Render.`);
  process.exit(1);
}

const server = http.createServer(app);
initRealtime(server);

//Render sends SIGTERM before a restart: finish the open requests, take no new ones
async function shutdown() {
  console.log('Shutting down');
  setTimeout(() => process.exit(1), SHUTDOWN_MS).unref();
  await closeRealtime();
  await mongoose.disconnect();
  process.exit(0);
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');
    server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });
