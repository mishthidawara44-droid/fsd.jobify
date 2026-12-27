'use strict';

const enc = encodeURIComponent;
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// These sites offer no public job-search API, so we open their own search pages.
const JOB_SITES = [
  {
    id: 'linkedin',
    name: 'LinkedIn',
    url: (q, l) => `https://www.linkedin.com/jobs/search/?keywords=${enc(q)}&location=${enc(l)}`
  },
  {
    id: 'naukri',
    name: 'Naukri',
    url: (q, l) => {
      const path = `${slug(q) || 'all'}-jobs${slug(l) ? `-in-${slug(l)}` : ''}`;
      return `https://www.naukri.com/${path}?k=${enc(q)}${l ? `&l=${enc(l)}` : ''}`;
    }
  },
  {
    id: 'indeed',
    name: 'Indeed',
    url: (q, l) => `https://in.indeed.com/jobs?q=${enc(q)}&l=${enc(l)}`
  }
];

module.exports = { JOB_SITES };
