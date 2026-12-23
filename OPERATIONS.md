# LeadDesk operations guide

Written for someone who does not write code. If something below does not match what you see, tell the developer.

## What runs automatically

| What | When it happens | What it does |
|------|-----------------|--------------|
| **Qualified-lead webhook** | The moment a staff member sets a lead's status to "qualified" | LeadDesk sends the lead's details to another system (the address saved as `WEBHOOK_URL`). If the other system does not answer, LeadDesk tries again up to 3 more times, waiting a little longer each time (about 1, 5 and 25 seconds). |
| **Restart recovery** | Every time the app starts | Any webhook that was still "sending" when the app stopped is sent again. |
| **Daily summary** | Once a day, when an outside scheduler (cron-job.org) opens the address `/api/cron/daily` | Returns yesterday's new leads (Indian time) counted by status and by budget. See "Setting up the daily summary" below. |
| **Spam protection** | Every enquiry | Blocks a 6th enquiry from the same internet address within an hour, and quietly drops enquiries where the hidden field was filled in. |
| **Clean-up** | Automatically | Old spam-protection counters delete themselves. |

## How to tell something failed

1. **Webhook failed.** In the admin page, the lead shows a red "Webhook failed" note with the reason. A lead that still says "Webhook sending…" after 5 minutes is also stuck.
2. **Daily summary failed.** The scheduler (cron-job.org) emails you when the address does not answer with "OK". No email and no summary in your inbox/log means check the scheduler.
3. **Site is down.** The uptime monitor (UptimeRobot, free) opens `/api/health` every 5 minutes and emails you if it is not "ok". It also stops the free hosting plan from going to sleep.
4. **People say the form does not work.** Open the public page yourself and send a test enquiry.

The daily summary also contains `webhooksFailed`. If that number is above 0, at least one lead needs its webhook retried.

## What to do when it fails

**A webhook failed**
1. Ask the other team whether their system was down or their address changed.
2. Once it is working, open LeadDesk admin, find the lead, and click **Retry** next to the red note.
3. Still failing after two tries? Send the developer the lead's name and the reason shown in red.

**The site or daily summary is down**
1. Open the hosting dashboard (Render) and look at the **Logs** tab. A red error line near the bottom is what to send the developer.
2. Click **Manual Deploy, then Restart** (or "Deploy latest commit"). Wait 2 minutes and open `/api/health`.
3. On the free plan the first visit after a quiet period can take about 50 seconds. That is normal.

**Staff cannot log in**
1. Check the password with whoever manages the settings. It is stored in the hosting dashboard as `ADMIN_PASSWORD`.
2. After 10 wrong tries from one internet address, logging in is blocked for up to 15 minutes. Wait, then try again.

## Settings (kept in the hosting dashboard, never in the code)

`MONGODB_URI` (database address), `ADMIN_PASSWORD`, `SESSION_SECRET`, `CRON_SECRET`, `WEBHOOK_URL`. Changing a setting needs a restart to take effect. If `WEBHOOK_URL` is empty, no webhooks are sent.

## Setting up the daily summary (one time)

1. Create a free account at cron-job.org.
2. New cron job. Address: `https://<your-site>/api/cron/daily`.
3. Under Advanced, add a header named `x-cron-secret` whose value is the `CRON_SECRET` setting.
4. Schedule: every day at 09:00 (choose the Asia/Kolkata time zone).
5. Turn on "notify me when the job fails".
6. Press "Test run". A reply starting `{"ok":true` means it works.
