# Personal Planner — Plan

## Analysed requirement
A personal web app to plan everything from small daily actions to big goals:
todo list with subtasks, daily planner, Day/Week/Month/Year calendar,
study planning (subjects/topics/hours for week/month/year), goals broken
into milestones/small actions, habits, and notes.

Decisions from clarification:
- Form: **Web app** (browser, no install)
- Data: **local-only, no login, v1 personal use** — must persist until the
  user deletes it. Implemented as a single state saved to `localStorage`
  on every change + JSON Export/Import backup in the Data view.
- Reminders: **none in v1** (visual overdue/upcoming highlighting only)
- Stack: vanilla HTML/CSS/JS, no dependencies, no build step. Runs offline.
- PWA: installable (`manifest.webmanifest`, icons 192/512 + apple-touch
  180, `standalone` display) with a service worker caching the app
  shell for offline use. Served over http(s) only for install — data
  remains in `localStorage`, unchanged.

## Data model (single state object, key `persapp_clean_v1`)
- `tasks` — title, date, time, priority, category, notes, done,
  goalId link, `subtasks[{id,text,done}]`
- `subjects` — name, colour, weekly target hours
- `topics` — subjectId, title, done, completedAt
- `studySessions` — subjectId, topicId, date, startTime, durationMin, notes
- `goals` — title, description, horizon (`life|year|month|week|day`),
  deadline, `milestones[{id,text,done}]`
- `habits` — name, colour, `checks{ "YYYY-MM-DD": true }` (streak derived)
- `notes` — title, body, date, tags[], pinned
- `ui` — current view, selectedDate, calendar mode/cursor, filters

## Views
1. **Dashboard** — today stats, overdue, study hours this week, habit
   check-ins today, upcoming 7 days, subject & goal progress.
2. **Planner (Day)** — prev/today/next, week strip, all-day tasks, hourly
   timeline (06:00–23:00) with tasks + study sessions, habits & notes
   for the selected date, quick-add task.
2b. **Week Planner** — Mon–Sun board with per-day tasks/sessions,
   tick-off, per-day add, week totals. Tasks/sessions support
   recurrence (daily / chosen weekdays until a date) with per-day
   occurrence state; study sessions carry planned/done status.
3. **Calendar** — Day / Week / Month / Year modes; month grid dots for
   tasks/study/goal deadlines; year = 12 month cards with counts/hours;
   click a day to select it and see its panel.
4. **Tasks** — search, filters (All/Today/Upcoming/Overdue/Completed/No date),
   priority, subtask checklists + inline subtask add, edit/delete.
5. **Study** — subject cards (topic progress %, hours this week vs target),
   topics with done toggles, session log (duration), delete/edit flows.
6. **Goals** — horizon badges (Year/Month/Week/Day), deadline, milestone
   checklists (small actions), progress bars, linked-task counts.
7. **Habits** — daily check-in for today/any recent day, current + best
   streak, last-14-days dots.
8. **Notes** — cards with tags, pin, search, date link, edit/delete.
9. **Data** — counts, storage size, Export backup (JSON download),
   Import backup (validated, replace with confirmation),
   Delete everything (double confirmation only).

## Notes / limits (v1)
- Browser storage can be cleared by the user/browser settings — Export
  an occasional backup JSON from the Data view.
- No account/sync/notifications in v1 by decision.
- App starts completely empty — no sample/mock data. First added
  subject/task/habit is the user's own. See `V1_ANALYSIS.md` for the
  remaining-feature audit before calling v1 complete.
