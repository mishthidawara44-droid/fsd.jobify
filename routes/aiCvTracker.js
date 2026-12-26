'use strict';

const express = require('express');
const mongoose = require('mongoose');
const CvPerformance = require('../models/CvPerformance');
const Job = require('../models/Job');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'you', 'are',
  'will', 'have', 'has', 'our', 'can', 'not', 'but', 'all', 'any', 'into',
  'about', 'more', 'who', 'what', 'when', 'where', 'how', 'role', 'team',
  'work', 'years', 'year', 'experience', 'using', 'build', 'built'
]);

const ROLE_DEFAULT_KEYWORDS = [
  'javascript', 'typescript', 'node.js', 'python', 'sql', 'mongodb', 'react',
  'api', 'rest', 'docker', 'git', 'testing', 'cloud', 'aws', 'ci/cd'
];

function normalizeCv(raw = {}) {
  return {
    name: String(raw.name || raw.cvName || '').trim(),
    targetRole: String(raw.targetRole || raw.role || raw.cvRole || '').trim(),
    contact: String(raw.contact || raw.cvContact || '').trim(),
    skills: String(raw.skills || raw.cvSkills || '').trim(),
    summary: String(raw.summary || raw.cvSummary || '').trim(),
    experience: String(raw.experience || raw.cvExperience || '').trim()
  };
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9.+#/-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function clampScore(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function heuristicEvaluateCv(cv, job) {
  const summaryWords = cv.summary ? cv.summary.split(/\s+/).filter(Boolean).length : 0;
  const summaryHasImpact = /\b(built|led|designed|improved|reduced|increased|scaled|launched|delivered|engineered)\b/i.test(cv.summary);
  let summaryScore = Math.min(75, summaryWords * 3);
  if (summaryHasImpact) summaryScore += 20;
  if (cv.targetRole && cv.summary.toLowerCase().includes(cv.targetRole.toLowerCase().split(/\s+/)[0] || '')) {
    summaryScore += 5;
  }
  summaryScore = clampScore(summaryScore);

  const skillList = cv.skills
    .split(/[,;\n|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const skillsScore = clampScore(Math.min(100, skillList.length * 11 + (skillList.length >= 5 ? 15 : 0)));

  const expLines = cv.experience ? cv.experience.split(/\n+/).filter((l) => l.trim()).length : 0;
  const expWords = cv.experience ? cv.experience.split(/\s+/).filter(Boolean).length : 0;
  const hasMetrics = /(\d+%|\$\d+|\d+\s*(users|requests|ms|x|projects|months|years))/i.test(cv.experience);
  let experienceScore = Math.min(65, expWords * 1.4) + Math.min(20, expLines * 5);
  if (hasMetrics) experienceScore += 15;
  experienceScore = clampScore(experienceScore);

  const cvTokens = new Set(tokenize(`${cv.targetRole} ${cv.skills} ${cv.summary} ${cv.experience}`));
  const jobText = job
    ? `${job.title || ''} ${job.company || ''} ${job.department || ''} ${job.description || ''} ${job.skills || ''}`
    : `${cv.targetRole} ${ROLE_DEFAULT_KEYWORDS.slice(0, 8).join(' ')}`;

  const targetKeywords = Array.from(new Set(tokenize(jobText))).slice(0, 18);
  const matched = targetKeywords.filter((kw) => cvTokens.has(kw));
  const missingKeywords = targetKeywords.filter((kw) => !cvTokens.has(kw)).slice(0, 8);

  const atsKeywords = targetKeywords.length
    ? clampScore((matched.length / Math.min(targetKeywords.length, 10)) * 100)
    : clampScore(skillList.length * 10);

  const overallScore = clampScore(
    summaryScore * 0.2 + skillsScore * 0.25 + experienceScore * 0.35 + atsKeywords * 0.2
  );

  const topImprovements = [];
  if (summaryScore < 70) {
    topImprovements.push('Expand your summary to 2-3 concise sentences highlighting your target role and measurable strengths.');
  }
  if (skillsScore < 70) {
    topImprovements.push('List 6-10 concrete technical and domain skills separated by commas for stronger ATS matching.');
  }
  if (experienceScore < 75) {
    topImprovements.push('Add quantified impact to your experience bullets (e.g., latency reduced by 30%, 10k+ users served).');
  }
  if (missingKeywords.length > 0) {
    topImprovements.push(`Incorporate relevant missing keywords where truthful: ${missingKeywords.slice(0, 4).join(', ')}.`);
  }
  if (topImprovements.length === 0) {
    topImprovements.push('Tailor the top 3 bullets of your experience to mirror the exact phrasing of the target job posting.');
  }

  return {
    overallScore,
    breakdown: {
      summary: summaryScore,
      skills: skillsScore,
      experience: experienceScore,
      atsKeywords
    },
    missingKeywords,
    topImprovements: topImprovements.slice(0, 4)
  };
}

async function callLlmJson(systemPrompt, userPrompt) {
  const apiKey = process.env.OPENAI_API_KEY || process.env.LLM_API_KEY;
  if (!apiKey) return null;

  const baseUrl = (process.env.OPENAI_BASE_URL || process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = process.env.OPENAI_MODEL || process.env.LLM_MODEL || 'gpt-4o-mini';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      }),
      signal: controller.signal
    });

    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) return null;
    return JSON.parse(content);
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function heuristicRankJobs(cv, jobs) {
  const cvTokens = new Set(tokenize(`${cv.targetRole} ${cv.skills} ${cv.summary} ${cv.experience}`));
  const roleTokens = tokenize(cv.targetRole);
  const skillTokens = cv.skills
    .split(/[,;\n|]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  return jobs
    .map((job) => {
      const jobText = `${job.title || ''} ${job.company || ''} ${job.department || ''} ${job.location || ''}`.toLowerCase();
      const jobTokens = Array.from(new Set(tokenize(jobText)));

      const roleHits = roleTokens.filter((t) => jobText.includes(t));
      const skillHits = skillTokens.filter((s) => jobText.includes(s));
      const tokenOverlap = jobTokens.filter((t) => cvTokens.has(t));

      let score = 32;
      if (roleTokens.length) score += Math.min(35, (roleHits.length / roleTokens.length) * 35);
      if (skillTokens.length) score += Math.min(20, skillHits.length * 8);
      score += Math.min(13, tokenOverlap.length * 4);
      const matchScore = clampScore(score);

      const matchedTerms = Array.from(new Set([...roleHits, ...skillHits, ...tokenOverlap])).slice(0, 3);
      const reason = matchedTerms.length
        ? `Matches your profile on ${matchedTerms.join(', ')}.`
        : `General fit for ${cv.targetRole || 'your background'} at ${job.company || 'this company'}.`;

      return {
        ...job,
        matchScore,
        reason
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}

// POST /api/ai/cv-evaluate
router.post('/cv-evaluate', async (req, res) => {
  try {
    const cv = normalizeCv(req.body?.cv || req.body || {});
    const job = req.body?.job || null;

    if (!cv.targetRole && !cv.skills && !cv.summary && !cv.experience) {
      return res.status(400).json({ error: 'Please fill in CV details before evaluating' });
    }

    let evaluated = null;
    const llmResult = await callLlmJson(
      'You are an ATS and technical recruiter CV evaluator. Return strict JSON only with keys: overallScore (0-100 number), breakdown ({ summary, skills, experience, atsKeywords } each 0-100), missingKeywords (string array, max 8), topImprovements (string array, max 4).',
      JSON.stringify({ cv, job })
    );

    if (
      llmResult &&
      typeof llmResult.overallScore === 'number' &&
      llmResult.breakdown &&
      Array.isArray(llmResult.missingKeywords) &&
      Array.isArray(llmResult.topImprovements)
    ) {
      evaluated = {
        overallScore: clampScore(llmResult.overallScore),
        breakdown: {
          summary: clampScore(llmResult.breakdown.summary),
          skills: clampScore(llmResult.breakdown.skills),
          experience: clampScore(llmResult.breakdown.experience),
          atsKeywords: clampScore(llmResult.breakdown.atsKeywords)
        },
        missingKeywords: llmResult.missingKeywords.map((s) => String(s)).slice(0, 8),
        topImprovements: llmResult.topImprovements.map((s) => String(s)).slice(0, 4)
      };
    } else {
      evaluated = heuristicEvaluateCv(cv, job);
    }

    const snapshot = await CvPerformance.create({
      userId: req.user.id,
      targetRole: cv.targetRole || 'General',
      overallScore: evaluated.overallScore,
      breakdown: evaluated.breakdown,
      missingKeywords: evaluated.missingKeywords,
      topImprovements: evaluated.topImprovements
    });

    return res.status(201).json({ snapshot });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/ai/cv-history
router.get('/cv-history', async (req, res) => {
  try {
    const snapshots = await CvPerformance.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(15)
      .lean();
    return res.json({ snapshots });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/ai/recommend-jobs
router.post('/recommend-jobs', async (req, res) => {
  try {
    const cv = normalizeCv(req.body?.cv || {});
    let jobs = Array.isArray(req.body?.jobs) ? req.body.jobs : [];

    if (!jobs.length) {
      jobs = await Job.find({}).sort({ updatedAt: -1 }).limit(30).lean();
    }

    if (!jobs.length) {
      return res.json({ recommendations: [] });
    }

    const compactJobs = jobs.slice(0, 25).map((j, idx) => ({
      idx,
      _id: j._id,
      title: j.title,
      company: j.company,
      provider: j.provider,
      location: j.location,
      department: j.department,
      url: j.url
    }));

    const llmResult = await callLlmJson(
      'Rank the provided jobs for the candidate CV. Return strict JSON: { "rankings": [ { "idx": number, "matchScore": 0-100, "reason": "one concise sentence" } ] }.',
      JSON.stringify({
        cv,
        jobs: compactJobs.map((j) => ({
          idx: j.idx,
          title: j.title,
          company: j.company,
          location: j.location,
          department: j.department
        }))
      })
    );

    let recommendations;
    if (llmResult && Array.isArray(llmResult.rankings) && llmResult.rankings.length) {
      const byIdx = new Map();
      llmResult.rankings.forEach((r) => {
        if (typeof r.idx === 'number' && compactJobs[r.idx]) {
          byIdx.set(r.idx, {
            ...compactJobs[r.idx],
            matchScore: clampScore(r.matchScore),
            reason: String(r.reason || 'Relevant to your profile.').trim()
          });
        }
      });
      recommendations = compactJobs
        .map((j) => byIdx.get(j.idx) || heuristicRankJobs(cv, [j])[0])
        .sort((a, b) => b.matchScore - a.matchScore);
    } else {
      recommendations = heuristicRankJobs(cv, compactJobs);
    }

    return res.json({ recommendations });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/ai/track-outcome
router.post('/track-outcome', async (req, res) => {
  try {
    const { snapshotId } = req.body || {};
    const rawOutcome = String(req.body?.outcome || req.body?.status || req.body?.type || '')
      .trim()
      .toLowerCase();

    if (!snapshotId || !mongoose.isValidObjectId(snapshotId)) {
      return res.status(400).json({ error: 'Valid snapshotId is required' });
    }

    let incField = null;
    if (rawOutcome === 'applied') incField = 'appliedCount';
    if (rawOutcome === 'interview') incField = 'interviewCount';
    if (!incField) {
      return res.status(400).json({ error: 'Outcome must be applied or interview' });
    }

    const snapshot = await CvPerformance.findOneAndUpdate(
      { _id: snapshotId, userId: req.user.id },
      { $inc: { [incField]: 1 } },
      { returnDocument: 'after' }
    ).lean();

    if (!snapshot) {
      return res.status(404).json({ error: 'CV snapshot not found' });
    }

    return res.json({ snapshot });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
