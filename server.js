'use strict';

const path = require('path');
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { connectDB } = require('./config/db');
const jobsRouter = require('./routes/jobs');
const authRouter = require('./routes/auth');
const applicationsRouter = require('./routes/applications');
const aiCvTrackerRouter = require('./routes/aiCvTracker');
const messagesRouter = require('./routes/messages');
const cvRouter = require('./routes/cv');
const { startReminderScheduler } = require('./services/reminders');

const app = express();
const PORT = process.env.PORT || 3000;

if (!process.env.MONGODB_URI || !process.env.JWT_SECRET) {
  console.error('Missing required environment variables: MONGODB_URI and JWT_SECRET must be set.');
  process.exit(1);
}

if (process.env.MONGODB_URI.includes('<db_password>')) {
  console.error('Open .env and replace <db_password> in MONGODB_URI with your Atlas database password.');
  process.exit(1);
}

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'jobify-backend' });
});

app.use('/api/jobs', jobsRouter);
app.use('/api/auth', authRouter);
app.use('/api/applications', applicationsRouter);
app.use('/api/ai', aiCvTrackerRouter);
app.use('/api/messages', messagesRouter);
app.use('/api/cv', cvRouter);

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

connectDB()
  .then(() => {
    startReminderScheduler();
    app.listen(PORT, () => {
      console.log(`Jobify server running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
