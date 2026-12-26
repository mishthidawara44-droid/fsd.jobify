'use strict';

const mongoose = require('mongoose');

const messageItemSchema = new mongoose.Schema(
  {
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    senderRole: {
      type: String,
      enum: ['jobseeker', 'recruiter'],
      required: true
    },
    body: { type: String, required: true, trim: true },
    sentAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const messageThreadSchema = new mongoose.Schema(
  {
    jobseekerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    recruiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    jobTitle: { type: String, default: '', trim: true },
    company: { type: String, default: '', trim: true },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      default: null
    },
    messages: [messageItemSchema],
    lastMessageAt: { type: Date, default: Date.now, index: true }
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.MessageThread ||
  mongoose.model('MessageThread', messageThreadSchema);
