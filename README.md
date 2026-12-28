# Jobify

Search jobs on LinkedIn, Naukri and Indeed, save them with a last date, keep your CV ready and get reminded.

## Run
1. Open `.env` and replace `<db_password>` with your Atlas database password (URL-encode characters such as `@ : / # ?`).
2. In Atlas > Network Access, allow your current IP address.
3. `npm install`
4. `npm start`, then open http://localhost:3000

Needs Node.js 20.19 or newer.

## Reminders
- **In the app:** a banner lists saved jobs closing within 3 days.
- **Calendar:** "Add to calendar" downloads an .ics file with alerts.
- **Email (optional):** fill in the `SMTP_*` lines in `.env`. While the server is running it checks hourly and emails you with your CV attached.

## Note
LinkedIn, Naukri and Indeed have no public job-search API, so Jobify opens their search pages. You apply on those sites.


## Job listings
The Jobs page shows openings from the company boards in `config/job-boards.js`. Set `JSEARCH_API_KEY` to add results gathered from LinkedIn, Indeed and other sites when searching.
