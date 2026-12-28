'use strict';

const BOARDS = require('../config/job-boards');

const HOUR = 60 * 60 * 1000;
const INDIA = /india|bengaluru|bangalore|mumbai|delhi|gurgaon|gurugram|noida|ghaziabad|hyderabad|pune|chennai|kolkata|jaipur|lucknow/i;

const getJson = async (url, headers) => {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};

async function fetchBoard({ provider, company, id }) {
  if (provider === 'greenhouse') {
    const data = await getJson(`https://boards-api.greenhouse.io/v1/boards/${id}/jobs`);
    return (data.jobs || []).map((j) => ({
      company, provider, title: j.title || '', location: j.location?.name || '', url: j.absolute_url || '', via: 'Greenhouse'
    }));
  }
  if (provider === 'ashby') {
    const data = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${id}`);
    return (data.jobs || []).map((j) => ({
      company, provider, title: j.title || '', location: j.location || '', url: j.jobUrl || j.applyUrl || '', via: 'Ashby'
    }));
  }
  const data = await getJson(`https://api.lever.co/v0/postings/${id}?mode=json`);
  return (Array.isArray(data) ? data : []).map((j) => ({
    company, provider, title: j.text || '', location: j.categories?.location || '', url: j.hostedUrl || j.applyUrl || '', via: 'Lever'
  }));
}

let boardCache = { at: 0, jobs: [] };

// All board jobs, India first, refreshed hourly. A board that fails is skipped.
async function boardJobs() {
  if (Date.now() - boardCache.at < HOUR && boardCache.jobs.length) return boardCache.jobs;
  const results = await Promise.allSettled(BOARDS.map(fetchBoard));
  results.forEach((r, i) => {
    if (r.status === 'rejected') console.error(`Job board ${BOARDS[i].company} failed: ${r.reason.message}`);
  });
  const jobs = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
    .filter((j) => j.title && j.url);
  if (jobs.length) boardCache = { at: Date.now(), jobs };
  return jobs;
}

// Takes one job from each company in turn, so no single company fills the first page.
function mix(jobs) {
  const seen = {};
  return jobs
    .map((j) => ({ j, turn: (seen[j.company] = (seen[j.company] || 0) + 1) }))
    .sort((a, b) => INDIA.test(b.j.location) - INDIA.test(a.j.location) || a.turn - b.turn)
    .map((x) => x.j);
}

async function getListings(q, location, provider) {
  const has = (text, part) => text.toLowerCase().includes(part.toLowerCase());
  const jobs = await boardJobs();
  return mix(jobs.filter((j) =>
    (!q || has(`${j.title} ${j.company}`, q)) &&
    (!location || has(j.location, location)) &&
    (!provider || j.provider === provider)));
}

module.exports = { getListings };
