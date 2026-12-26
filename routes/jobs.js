'use strict';

const express = require('express');
const Job = require('../models/Job');

const router = express.Router();

// GET /api/jobs?q=&company=&provider=&limit=50&page=1
router.get('/', async (req, res) => {
  try {
    const { q = '', company = '', provider = '', page = 1, limit = 50 } = req.query;
    const filter = {};

    if (company) filter.company = new RegExp(`^${escapeRegex(company)}$`, 'i');
    if (provider) filter.provider = provider.toLowerCase();
    if (q.trim()) {
      const rx = new RegExp(escapeRegex(q.trim()), 'i');
      filter.$or = [{ title: rx }, { company: rx }, { location: rx }, { department: rx }];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [jobs, total] = await Promise.all([
      Job.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limitNum).lean(),
      Job.countDocuments(filter)
    ]);

    res.json({
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(total / limitNum),
      jobs
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/jobs/stats
router.get('/stats', async (req, res) => {
  try {
    const [total, byCompany, byProvider] = await Promise.all([
      Job.countDocuments(),
      Job.aggregate([
        { $group: { _id: '$company', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      Job.aggregate([
        { $group: { _id: '$provider', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ])
    ]);

    res.json({ total, byCompany, byProvider });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = router;
