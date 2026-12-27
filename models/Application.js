'use strict';

const mongoose = require('mongoose');

const APPLICATION_STATUSES = ['Saved', 'Applied', 'Interview', 'Offer', 'Rejected'];

const applicationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    company: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      default: 'Saved'
    },
    url: { type: String, default: '', trim: true },
    date: {
      type: String,
      default: () => new Date().toISOString().slice(0, 10)
    },
    lastDate: { type: String, default: '' },
    reminderSentOn: { type: String, default: '' },
    cvSnapshotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CvPerformance',
      default: null
    },
    matchScore: { type: Number, min: 0, max: 100, default: null },
    source: { type: String, default: 'manual', trim: true }
  },
  { timestamps: true }
);

applicationSchema.index({ userId: 1, createdAt: -1 });
const Application =
  mongoose.models.Application ||
  mongoose.model('Application', applicationSchema);

function dropLegacyJobUserIndex() {
  if (mongoose.connection.readyState === 1) {
    Application.collection.dropIndex('job_1_user_1').catch(() => {});
  }
}

if (mongoose.connection.readyState === 1) {
  dropLegacyJobUserIndex();
} else {
  mongoose.connection.once('open', dropLegacyJobUserIndex);
}

module.exports = Application;
module.exports.APPLICATION_STATUSES = APPLICATION_STATUSES;
