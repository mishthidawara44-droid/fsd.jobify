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
      company, title: j.title || '', location: j.location?.name || '', url: j.absolute_url || '', via: 'Company site'
    }));
  }
  const data = await getJson(`https://api.lever.co/v0/postings/${id}?mode=json`);
  return (Array.isArray(data) ? data : []).map((j) => ({
    company, title: j.text || '', location: j.categories?.location || '', url: j.hostedUrl || '', via: 'Company site'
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
    .filter((j) => j.title && j.url)
    .sort((a, b) => INDIA.test(b.location) - INDIA.test(a.location));
  if (jobs.length) boardCache = { at: Date.now(), jobs };
  return jobs;
}

// JSearch (OpenWeb Ninja): listings gathered from LinkedIn, Indeed and other sites.
// The free plan has 200 requests a month, so results are cached and calls are capped per day.
const searchCache = new Map();
let usage = { day: '', count: 0 };
const DAILY_LIMIT = 6;

async function aggregatorJobs(q, location) {
  if (!process.env.JSEARCH_API_KEY || !q) return [];
  const key = `${q}|${location}`.toLowerCase();
  const hit = searchCache.get(key);
  if (hit && Date.now() - hit.at < 12 * HOUR) return hit.jobs;

  const day = new Date().toISOString().slice(0, 10);
  if (usage.day !== day) usage = { day, count: 0 };
  if (usage.count >= DAILY_LIMIT) return [];
  usage.count += 1;

  const params = new URLSearchParams({ query: `${q} jobs in ${location || 'India'}`, country: 'in' });
  const body = await getJson(`https://api.openwebninja.com/jsearch/search-v2?${params}`, {
    'x-api-key': process.env.JSEARCH_API_KEY
  });
  const list = Array.isArray(body.data) ? body.data : body.data?.jobs || [];
  const jobs = list.map((j) => ({
    company: j.employer_name || '',
    title: j.job_title || '',
    location: j.job_location || j.job_city || '',
    url: j.job_apply_link || '',
    via: j.job_publisher || 'Web'
  })).filter((j) => j.title && j.url);

  if (searchCache.size > 100) searchCache.clear();
  searchCache.set(key, { at: Date.now(), jobs });
  return jobs;
}

async function getListings(q, location) {
  const has = (text, part) => text.toLowerCase().includes(part.toLowerCase());
  const [fromSearch, fromBoards] = await Promise.all([
    aggregatorJobs(q, location).catch((err) => {
      console.error(`JSearch failed: ${err.message}`);
      return [];
    }),
    boardJobs()
  ]);
  const matching = fromBoards.filter((j) =>
    (!q || has(`${j.title} ${j.company}`, q)) && (!location || has(j.location, location)));
  return [...fromSearch, ...matching];
}

module.exports = { getListings };
