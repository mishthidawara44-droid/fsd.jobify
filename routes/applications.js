'use strict';

const express = require('express');
const mongoose = require('mongoose');
const Application = require('../models/Application');
const { requireAuth } = require('../middleware/auth');
const { sendReminders, emailEnabled } = require('../services/reminders');

const router = express.Router();
const ALLOWED_STATUSES = Application.APPLICATION_STATUSES || [
  'Saved',
  'Applied',
  'Interview',
  'Offer',
  'Rejected'
];

router.use(requireAuth);

// '' (no deadline) or a real YYYY-MM-DD date
function isValidLastDate(value) {
  if (value === '') return true;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// POST /api/applications/remind-now
router.post('/remind-now', async (req, res) => {
  try {
    if (!emailEnabled()) {
      return res.status(400).json({ error: 'Email is not set up. Add SMTP settings to .env.' });
    }
    return res.json(await sendReminders(req.user.id));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/applications
router.get('/', async (req, res) => {
  try {
    const applications = await Application.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ applications });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/applications
router.post('/', async (req, res) => {
  try {
    const company = String(req.body?.company || '').trim();
    const role = String(req.body?.role || '').trim();
    const status = req.body?.status ? String(req.body.status).trim() : 'Saved';
    const url = String(req.body?.url || '').trim();
    const date = String(req.body?.date || new Date().toISOString().slice(0, 10)).trim();
    const source = String(req.body?.source || 'manual').trim();

    const lastDate = String(req.body?.lastDate || '').trim();
    if (!isValidLastDate(lastDate)) {
      return res.status(400).json({ error: 'Invalid last date' });
    }

    if (!company || !role) {
      return res.status(400).json({ error: 'Company and role are required' });
    }
    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid application status' });
    }

    let cvSnapshotId = null;
    if (req.body?.cvSnapshotId) {
      if (!mongoose.isValidObjectId(req.body.cvSnapshotId)) {
        return res.status(400).json({ error: 'Invalid cvSnapshotId' });
      }
      cvSnapshotId = req.body.cvSnapshotId;
    }

    let matchScore = null;
    if (req.body?.matchScore !== undefined && req.body?.matchScore !== null && req.body?.matchScore !== '') {
      const parsed = Number(req.body.matchScore);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
        return res.status(400).json({ error: 'matchScore must be between 0 and 100' });
      }
      matchScore = Math.round(parsed);
    }

    const application = await Application.create({
      userId: req.user.id,
      company,
      role,
      status,
      url,
      date,
      lastDate,
      cvSnapshotId,
      matchScore,
      source
    });

    return res.status(201).json({ application });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// PATCH /api/applications/:id
router.patch('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid application id' });
    }

    const updates = {};
    if (req.body?.status !== undefined) {
      const status = String(req.body.status).trim();
      if (!ALLOWED_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid application status' });
      }
      updates.status = status;
    }
    if (req.body?.company !== undefined) updates.company = String(req.body.company).trim();
    if (req.body?.role !== undefined) updates.role = String(req.body.role).trim();
    if (req.body?.url !== undefined) updates.url = String(req.body.url).trim();
    if (req.body?.date !== undefined) updates.date = String(req.body.date).trim();

    if (req.body?.lastDate !== undefined) {
      const lastDate = String(req.body.lastDate).trim();
      if (!isValidLastDate(lastDate)) {
        return res.status(400).json({ error: 'Invalid last date' });
      }
      updates.lastDate = lastDate;
      updates.reminderSentOn = '';
    }

    const application = await Application.findOneAndUpdate(
      { _id: id, userId: req.user.id },
      { $set: updates },
      { returnDocument: 'after' }
    ).lean();

    if (!application) {
      return res.status(404).json({ error: 'Application not found' });
    }

    return res.json({ application });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/applications/:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid application id' });
    }

    const deleted = await Application.findOneAndDelete({
      _id: id,
      userId: req.user.id
    }).lean();

    if (!deleted) {
      return res.status(404).json({ error: 'Application not found' });
    }

    return res.json({ deleted: true, id });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
