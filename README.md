# Personal Planner

Local-only web app to plan small daily actions and big goals:
tasks with subtasks, daily planner, Day/Week/Month/Year calendar,
study subjects/topics/hours, goals broken into milestones, habits,
and notes.

See `PLAN.md` for the full spec and data model.

## Live app (GitHub Pages)

**https://nullpeak03.github.io/persapp/** — homepage explaining the
app and its features. The planner itself lives at
**https://nullpeak03.github.io/persapp/app/** (installed/home-screen
copies open straight into the planner).

Hosted from the `main` branch of this repo (Settings → Pages →
Deploy from a branch). Open that URL on your phone, then use
**Install app** (Chrome/Edge) or Share → Add to Home Screen (iOS)
to put the planner icon on your home screen.

## Run it locally

Option A — static server (recommended):

```bash
cd /home/hirdendra/Desktop/persapp
python3 -m http.server 8000
# open http://localhost:8000
```

Option B — just open `index.html` in your browser (works in most browsers).

No install, no build step, no account, no internet needed.

## Install as app (PWA — home screen)

This is a Progressive Web App: open it over `http://localhost` or
`https` (PWAs cannot install from `file://`), then:

- **Chrome/Edge (Android & desktop):** tap the **Install app** button
  in the top bar (or the install icon in the address bar) → Install.
  An icon is added to your home screen / app list and it opens
  full-screen like a native app.
- **iPhone/iPad (Safari):** Share → **Add to Home Screen** → Add.
- **Firefox:** menu → Add to Home Screen (where offered).

Once installed it works fully **offline** (service worker caches the
app shell). Your planner data stays in this browser profile in
`localStorage` — same storage the browser tab uses, persistent until
you delete it or clear site data. Export a JSON backup from
Data & Backup for a portable copy.

> Updating the app later: bump `CACHE_VERSION` in `sw.js` so installed
> copies pick up new `index.html`/`app.js`/`styles.css`.

## Data safety

- Everything is saved automatically in your browser's local storage
  after every change, on this device only. It stays until you delete it.
- **Back up regularly:** Data & Backup → Export backup (JSON file).
  Import it later to restore on this or another browser/device.
- Note: clearing your browser's site data will clear the app data —
  the export file is your safety copy.
- The app starts completely empty — no sample data. Add your first
  subject, task, goal or habit from any view's `+` button.

## Features (v1)

- **Dashboard** — today, overdue, study hours this week, habits, goals
- **Daily Planner** — hour-by-hour day plan (06:00–23:00), week strip,
  quick-add tasks, habits/study/notes for the selected day
- **Week Planner** — 7-day board: tasks + study per day, tick off from
  the board, add per-day items, week totals at a glance
- **Recurring plans** — tasks and study sessions can repeat daily or on
  chosen weekdays until an end date; tick/delete single days or the
  whole series
- **Planned vs done study** — sessions are Planned or Done; only Done
  counts toward week/month hours (subject has weekly + monthly targets)
- **Calendar** — Day / Week / Month / Year views with task, study and
  goal-deadline markers
- **Tasks** — priorities, categories, due dates/times, subtask
  checklists, search and filters (Today/Upcoming/Overdue/Completed…)
- **Study** — subjects with weekly hour targets, topic checklists,
  logged sessions (minutes, subject, topic, date/time)
- **Goals** — Life/Year/Month/Week/Day horizons, milestone small
  actions, linked tasks, progress bars
- **Habits** — daily check-ins, current/best streaks, last-14-days grid
- **Notes** — tags, pinning, date links, search
- **Data & Backup** — counts/storage size, JSON export/import,
  delete-everything (double-confirmed)

No notifications or cloud sync in v1 (by design — local, personal use).
