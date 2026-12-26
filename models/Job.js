'use strict';

const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema(
  {
    externalId: { type: String, required: true },
    provider: {
      type: String,
      required: true,
      enum: ['greenhouse', 'lever', 'ashby']
    },
    company: { type: String, required: true, index: true },
    title: { type: String, required: true },
    url: { type: String, required: true },
    location: { type: String, default: '' },
    department: { type: String, default: '' },
    updatedAtRemote: { type: Date }
  },
  { timestamps: true }
);

jobSchema.index({ provider: 1, externalId: 1 }, { unique: true });
jobSchema.index({ title: 'text', company: 'text', location: 'text', department: 'text' });

module.exports = mongoose.models.Job || mongoose.model('Job', jobSchema);
