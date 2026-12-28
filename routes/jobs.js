'use strict';

const express = require('express');
const { getListings } = require('../services/listings');

const router = express.Router();

// GET /api/jobs/listings?q=analyst&location=Bangalore&provider=lever&page=1
router.get('/listings', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 100);
    const location = String(req.query.location || '').trim().slice(0, 100);
    const provider = String(req.query.provider || '').trim().toLowerCase();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const jobs = await getListings(q, location, provider);
    res.json({ total: jobs.length, jobs: jobs.slice((page - 1) * 60, page * 60) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
