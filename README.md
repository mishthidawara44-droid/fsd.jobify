# Jobify

Browse openings from Greenhouse, Lever and Ashby job boards, apply directly, save jobs with a last date, keep your CV ready and get reminded.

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

## Job listings
The companies shown are listed in `config/job-boards.js`.
