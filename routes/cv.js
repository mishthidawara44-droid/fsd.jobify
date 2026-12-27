'use strict';

const express = require('express');
const CvFile = require('../models/CvFile');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const meta = (cv) => cv && { filename: cv.filename, size: cv.size, updatedAt: cv.updatedAt };

// GET /api/cv  (details only)
router.get('/', async (req, res) => {
  try {
    const cv = await CvFile.findOne({ userId: req.user.id }).select('-data').lean();
    res.json({ cv: meta(cv) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/cv?filename=my-cv.pdf  (body = raw PDF, max 5 MB)
router.put('/', express.raw({ type: 'application/pdf', limit: '5mb' }), async (req, res) => {
  try {
    if (!Buffer.isBuffer(req.body) || req.body.subarray(0, 5).toString() !== '%PDF-') {
      return res.status(400).json({ error: 'Please choose a PDF file' });
    }
    const filename = String(req.query.filename || 'cv.pdf').replace(/[^\w. -]/g, '_').slice(0, 100);
    const cv = await CvFile.findOneAndUpdate(
      { userId: req.user.id },
      { $set: { filename, size: req.body.length, data: req.body } },
      { upsert: true, returnDocument: 'after' }
    );
    res.json({ cv: meta(cv) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/cv/file
router.get('/file', async (req, res) => {
  try {
    const cv = await CvFile.findOne({ userId: req.user.id });
    if (!cv) return res.status(404).json({ error: 'No CV uploaded' });
    res.attachment(cv.filename).type('application/pdf').send(cv.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
