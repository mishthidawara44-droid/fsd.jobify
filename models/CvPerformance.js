'use strict';

const mongoose = require('mongoose');

const cvPerformanceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    targetRole: { type: String, default: '', trim: true },
    overallScore: { type: Number, required: true, min: 0, max: 100 },
    breakdown: {
      summary: { type: Number, min: 0, max: 100, default: 0 },
      skills: { type: Number, min: 0, max: 100, default: 0 },
      experience: { type: Number, min: 0, max: 100, default: 0 },
      atsKeywords: { type: Number, min: 0, max: 100, default: 0 }
    },
    missingKeywords: [{ type: String }],
    topImprovements: [{ type: String }],
    appliedCount: { type: Number, default: 0, min: 0 },
    interviewCount: { type: Number, default: 0, min: 0 }
  },
  { timestamps: true }
);

cvPerformanceSchema.index({ userId: 1, createdAt: -1 });

module.exports =
  mongoose.models.CvPerformance ||
  mongoose.model('CvPerformance', cvPerformanceSchema);
