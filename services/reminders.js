'use strict';

const nodemailer = require('nodemailer');
const Application = require('../models/Application');
const CvFile = require('../models/CvFile');
const User = require('../models/User');

const DAYS_BEFORE = 3;

const emailEnabled = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

// YYYY-MM-DD in India time, `offset` days from now
function dayString(offset = 0) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
    .format(new Date(Date.now() + offset * 86400000));
}

// Emails each user one list of "Saved" jobs closing within DAYS_BEFORE days, CV attached.
// A job is included at most once per day. Pass userId to limit to one user.
async function sendReminders(userId) {
  if (!emailEnabled()) return { sent: 0, jobs: 0 };

  const today = dayString();
  const filter = {
    status: 'Saved',
    lastDate: { $gte: today, $lte: dayString(DAYS_BEFORE) },
    reminderSentOn: { $ne: today }
  };
  if (userId) filter.userId = userId;

  const due = await Application.find(filter).sort({ lastDate: 1 }).lean();
  const byUser = new Map();
  for (const a of due) {
    const key = String(a.userId);
    if (!byUser.has(key)) byUser.set(key, []);
    byUser.get(key).push(a);
  }
  if (!byUser.size) return { sent: 0, jobs: 0 };

  const port = Number(process.env.SMTP_PORT) || 587;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });

  let sent = 0;
  let jobs = 0;
  for (const [id, list] of byUser) {
    try {
      const user = await User.findById(id).lean();
      if (!user) continue;
      const cv = await CvFile.findOne({ userId: id });
      const lines = list.map((a) => `- ${a.role} at ${a.company}: apply by ${a.lastDate}${a.url ? `\n  ${a.url}` : ''}`);
      await transport.sendMail({
        from: process.env.SMTP_USER,
        to: user.email,
        subject: `Jobify reminder: ${list.length} application(s) closing soon`,
        text: `Hi ${user.name},\n\n${lines.join('\n')}\n\n${cv ? 'Your CV is attached.' : 'Upload your CV in Jobify to get it attached to reminders.'}`,
        attachments: cv ? [{ filename: cv.filename, content: cv.data, contentType: 'application/pdf' }] : []
      });
      await Application.updateMany({ _id: { $in: list.map((a) => a._id) } }, { $set: { reminderSentOn: today } });
      sent += 1;
      jobs += list.length;
    } catch (err) {
      console.error(`Reminder email failed: ${err.message}`);
    }
  }
  return { sent, jobs };
}

// Checks at startup and then every hour while the server is running.
function startReminderScheduler() {
  if (!emailEnabled()) {
    console.log('Email reminders off (set SMTP_HOST, SMTP_USER, SMTP_PASS in .env to enable)');
    return;
  }
  const run = () => sendReminders().catch((err) => console.error(`Reminder check failed: ${err.message}`));
  run();
  setInterval(run, 60 * 60 * 1000);
}

module.exports = { sendReminders, startReminderScheduler, emailEnabled };
