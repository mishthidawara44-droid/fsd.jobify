'use strict';

const fs = require('fs');
const path = require('path');
require('dotenv').config();

const { connectDB, disconnectDB } = require('../config/db');
const Job = require('../models/Job');

const SOURCES_PATH = path.join(__dirname, '..', 'config', 'custom-sources.json');

async function fetchGreenhouse(source) {
  const token = source.boardToken || source.company.toLowerCase();
  const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return (data.jobs || []).map((j) => ({
    externalId: String(j.id),
    provider: 'greenhouse',
    company: source.company,
    title: j.title || '',
    url: j.absolute_url || '',
    location: j.location?.name || '',
    department: (j.departments && j.departments[0]?.name) || '',
    updatedAtRemote: j.updated_at ? new Date(j.updated_at) : undefined
  }));
}

async function fetchLever(source) {
  const site = source.site || source.company.toLowerCase();
  const url = `https://api.lever.co/v0/postings/${encodeURIComponent(site)}?mode=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return (Array.isArray(data) ? data : []).map((j) => ({
    externalId: String(j.id),
    provider: 'lever',
    company: source.company,
    title: j.text || '',
    url: j.hostedUrl || j.applyUrl || '',
    location: j.categories?.location || '',
    department: j.categories?.team || j.categories?.department || '',
    updatedAtRemote: j.createdAt ? new Date(j.createdAt) : undefined
  }));
}

async function fetchAshby(source) {
  const slug = source.organizationSlug || source.company.toLowerCase();
  const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return (data.jobs || []).map((j) => ({
    externalId: String(j.id),
    provider: 'ashby',
    company: source.company,
    title: j.title || '',
    url: j.jobUrl || j.applyUrl || '',
    location: j.location || '',
    department: j.department || j.team || '',
    updatedAtRemote: j.publishedAt ? new Date(j.publishedAt) : undefined
  }));
}

async function fetchProviderJobs(source) {
  const provider = (source.provider || '').toLowerCase();
  if (provider === 'greenhouse') return fetchGreenhouse(source);
  if (provider === 'lever') return fetchLever(source);
  if (provider === 'ashby') return fetchAshby(source);
  throw new Error(`Unsupported provider: ${source.provider}`);
}

async function syncSource(source, summary) {
  try {
    const jobs = await fetchProviderJobs(source);
    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    for (const item of jobs) {
      if (!item || !item.externalId || !item.url) {
        skipped += 1;
        continue;
      }
      const res = await Job.updateOne(
        { provider: item.provider, externalId: item.externalId },
        { $set: item },
        { upsert: true }
      );
      if (res.upsertedCount > 0) inserted += 1;
      else if (res.modifiedCount > 0) updated += 1;
      else skipped += 1;
    }

    summary.fetched += jobs.length;
    summary.inserted += inserted;
    summary.updated += updated;
    summary.skipped += skipped;

    const label = source.provider[0].toUpperCase() + source.provider.slice(1);
    console.log(
      `[ok] ${label}: ${source.company}: fetched=${jobs.length}, inserted=${inserted}, updated=${updated}, skipped=${skipped}`
    );
  } catch (err) {
    summary.failedSources += 1;
    console.error(`[err] ${source.provider}: ${source.company}: ${err.message}`);
  }
}

async function main() {
  const raw = fs.readFileSync(SOURCES_PATH, 'utf8');
  const config = JSON.parse(raw);
  const sources = (config.sources || []).filter((s) => s.enabled !== false);

  await connectDB();

  const summary = {
    fetched: 0,
    inserted: 0,
    updated: 0,
    skipped: 0,
    failedSources: 0
  };

  for (const source of sources) {
    await syncSource(source, summary);
  }

  console.log(
    `Done. fetched=${summary.fetched}, inserted=${summary.inserted}, updated=${summary.updated}, skipped=${summary.skipped}, failedSources=${summary.failedSources}`
  );

  await disconnectDB();
}

main().catch(async (err) => {
  console.error(err);
  try {
    await disconnectDB();
  } catch (_) {}
  process.exit(1);
});
