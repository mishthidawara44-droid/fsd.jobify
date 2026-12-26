'use strict';

const express = require('express');
const mongoose = require('mongoose');
const MessageThread = require('../models/MessageThread');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

function isThreadParticipant(thread, userId) {
  const jobseeker = thread.jobseekerId?._id || thread.jobseekerId;
  const recruiter = thread.recruiterId?._id || thread.recruiterId;
  return (
    String(jobseeker) === String(userId) ||
    String(recruiter) === String(userId)
  );
}

// GET /api/messages/threads
router.get('/threads', async (req, res) => {
  try {
    const threads = await MessageThread.find({
      $or: [{ jobseekerId: req.user.id }, { recruiterId: req.user.id }]
    })
      .sort({ lastMessageAt: -1 })
      .populate('jobseekerId', 'name email role')
      .populate('recruiterId', 'name email role')
      .lean();

    return res.json({ threads });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/messages/threads
router.post('/threads', async (req, res) => {
  try {
    const recipientEmail = String(req.body?.recipientEmail || '').trim().toLowerCase();
    const company = String(req.body?.company || '').trim();
    const jobTitle = String(req.body?.jobTitle || '').trim();
    const body = String(req.body?.body || '').trim();

    if (!recipientEmail || !body) {
      return res.status(400).json({ error: 'Recipient email and message body are required' });
    }

    const recipient = await User.findOne({ email: recipientEmail }).lean();
    if (!recipient) {
      return res.status(404).json({ error: 'Recipient account not found' });
    }

    if (recipient._id.toString() === req.user.id) {
      return res.status(400).json({ error: 'You cannot message yourself' });
    }

    let applicationId = null;
    if (req.body?.applicationId) {
      if (!mongoose.isValidObjectId(req.body.applicationId)) {
        return res.status(400).json({ error: 'Invalid applicationId' });
      }
      applicationId = req.body.applicationId;
    }

    const isSenderRecruiter = req.user.role === 'recruiter';
    const jobseekerId = isSenderRecruiter ? recipient._id : req.user.id;
    const recruiterId = isSenderRecruiter ? req.user.id : recipient._id;

    const now = new Date();
    const created = await MessageThread.create({
      jobseekerId,
      recruiterId,
      company,
      jobTitle,
      applicationId,
      messages: [
        {
          senderId: req.user.id,
          senderRole: req.user.role || 'jobseeker',
          body,
          sentAt: now
        }
      ],
      lastMessageAt: now
    });

    const thread = await MessageThread.findById(created._id)
      .populate('jobseekerId', 'name email role')
      .populate('recruiterId', 'name email role')
      .lean();

    return res.status(201).json({ thread });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/messages/threads/:id
router.get('/threads/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid thread id' });
    }

    const thread = await MessageThread.findById(id)
      .populate('jobseekerId', 'name email role')
      .populate('recruiterId', 'name email role')
      .lean();

    if (!thread) {
      return res.status(404).json({ error: 'Thread not found' });
    }
    if (!isThreadParticipant(thread, req.user.id)) {
      return res.status(403).json({ error: 'Not authorized to view this thread' });
    }

    return res.json({ thread });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/messages/threads/:id
router.delete('/threads/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid thread id' });
    }

    const thread = await MessageThread.findById(id);
    if (!thread) {
      return res.status(404).json({ error: 'Thread not found' });
    }
    if (!isThreadParticipant(thread, req.user.id)) {
      return res.status(403).json({ error: 'Not authorized to delete this thread' });
    }

    await thread.deleteOne();
    return res.json({ deleted: true, id });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/messages/threads/:id/messages
router.post('/threads/:id/messages', async (req, res) => {
  try {
    const { id } = req.params;
    const body = String(req.body?.body || '').trim();

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid thread id' });
    }
    if (!body) {
      return res.status(400).json({ error: 'Message body is required' });
    }

    const thread = await MessageThread.findById(id);
    if (!thread) {
      return res.status(404).json({ error: 'Thread not found' });
    }

    if (!isThreadParticipant(thread, req.user.id)) {
      return res.status(403).json({ error: 'Not authorized to post in this thread' });
    }

    const now = new Date();
    thread.messages.push({
      senderId: req.user.id,
      senderRole: req.user.role || 'jobseeker',
      body,
      sentAt: now
    });
    thread.lastMessageAt = now;
    await thread.save();

    const populated = await MessageThread.findById(thread._id)
      .populate('jobseekerId', 'name email role')
      .populate('recruiterId', 'name email role')
      .lean();

    return res.status(201).json({ thread: populated });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
