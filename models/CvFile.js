'use strict';

const mongoose = require('mongoose');

// One uploaded CV (PDF) per user.
const cvFileSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    filename: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true }
  },
  { timestamps: true }
);

module.exports = mongoose.models.CvFile || mongoose.model('CvFile', cvFileSchema);
