'use strict';

const express = require('express');
const { JOB_SITES } = require('../config/job-sites');

const router = express.Router();

// GET /api/jobs/search-links?q=data+analyst&location=Noida
router.get('/search-links', (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 100);
  const location = String(req.query.location || '').trim().slice(0, 100);
  if (!q) return res.status(400).json({ error: 'Enter a role or skill to search' });

  res.json({
    links: JOB_SITES.map((s) => ({ id: s.id, name: s.name, url: s.url(q, location) }))
  });
});

module.exports = router;
