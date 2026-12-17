# V1 Analysis — what is built, what is partial, what is left

Audited against the original request: plan small-to-big actions, plans,
notes, todo list, and study plans for day / week / months / year.
Decisions already made by the user: web app, local-only data (persist
until deleted), no notifications in v1, no login/sync.

Mock/sample data has been **removed**: no seeding on first run, no
"Load sample data" button, fresh storage key (`persapp_clean_v1`) so
the old seeded copy in a browser is no longer read. The app now starts
completely empty.

## 1. Already built (works, verified in browser)

| Area | Built |
|---|---|
| Dashboard | Today done/total, overdue count, study hours this week, habits today, goals, upcoming 7 days, subject/goal progress |
| Daily planner | Hourly timeline 06:00–23:00, all-day tasks, quick-add, week strip, habits + study + notes for the selected day |
| Calendar | Day / Week / Month / Year modes; month dots (tasks, study, goal deadlines); year cards with task counts + study hours |
| Tasks | CRUD, priority, category, date/time, subtasks (add + tick), goal/subject links, search, filters (Today/Upcoming/Overdue/Completed/Pending/No date) |
| Study | Subjects (colour, weekly hour target), topics with done-toggle + % progress, sessions (subject/topic/date/time/duration), week & month hour totals |
| Goals | Life/Year/Month/Week/Day horizons, deadline, milestone (small action) checklists, progress %, linked-task counts |
| Habits | Daily check-in (today or any of last 14 days), current + best streak |
| Notes | Title/body/date/tags, pin, search, edit/delete |
| Data | localStorage auto-save on every change, JSON export/import backup, delete-all (double confirm), storage size/counts |

## 2. Partial — exists but incomplete or misleading

1. **Study sessions = planned vs done is conflated.** A session is just
   a record with date + duration. A future-dated session already counts
   toward "this week/month" totals before it happens. There is no
   `planned/done` status, so a *study plan* (what I will study) and a
   *study log* (what I studied) cannot be told apart.
2. **Topic edit is unreachable.** `topicForm()` has an edit path but no
   Edit button/action calls it — topics can only be added, ticked done,
   or deleted. Mistyped topic names cannot be fixed.
3. **Week/Month/Year "planning" is calendar display only.** Calendar
   Week shows items per day and Year shows counts/hours per month, but
   there is no Week plan board (plan Mon–Sun ahead in one place) and no
   Month/Year plan list (goals/tasks/sessions grouped by period).
4. **Goal → milestone → task chain is loose.** Milestones are checklists
   inside a goal; "＋ Task for this goal" exists, but a milestone cannot
   be turned into a dated task, and completing tasks does not move
   milestone/goal progress (progress = milestones only).
5. **Subtasks:** can add and tick, cannot delete/edit/reorder one
   subtask (only by editing the whole task's subtask text list).
6. **Daily planner timeline:** tasks have a start time but no duration/
   end time, so blocks cannot show length; sessions/tasks before 06:00
   or without time fall outside the hourly rows (shown separately).
7. **Habits are daily-only.** No "3× per week", no start/end/archive;
   streak logic assumes consecutive calendar days.
8. **Notes link only to a date + tags** — not to a task/subject/goal.
9. **Backup is manual-only.** No "last backup on …" hint; browser
   storage clear still wipes local data (export JSON is the safety net).

## 3. Missing — needed to fully match the original request

1. **Recurring plans (biggest gap):** no repeat for tasks or study
   sessions (e.g. "Maths every Mon/Wed/Fri 17:00, 2h" for weeks/months).
   Today every occurrence must be created by hand, so week/month/year
   study planning is impractical beyond one-offs.
2. **Planned vs actual study:** no session status, no per-topic planned
   hours, no monthly/yearly study targets (only weekly per subject),
   no revision-due concept (user chose subjects+topics+hours for v1 —
   revision cycles were the rejected option, so this is optional).
3. **Overdue handling:** overdue tasks are labelled/filterable, but
   there is no one-tap "carry over to today / reschedule" action.
4. **Week planner view:** a board to lay out Mon–Sun (tasks + study
   blocks + habits) and copy/repeat it — the core "plan for a week"
   surface implied by the request.

## 4. Recommended V1 completion scope (before calling it v1)

**P0 — must-have to match the request: ✅ ALL BUILT (user approved all four)**
- Recurring tasks + recurring study sessions (daily/weekly patterns,
  end date) rendered as occurrences; per-day done/status via `.occ`;
  delete prompts for this-day-only vs whole series.
- Session status `planned/done` (+ planned hours vs completed hours in
  week/month totals); monthly study target per subject.
- Week planner board (7-day columns, add task/session per day).
- Topic Edit button wired up (small fix).
- Overdue task shortcut: "Move to today" on the task card.
- First-run empty-state guidance: "Getting started" card shown only
  while the app has zero data — replaces the removed mock data.
- Subtask delete. All verified in headless Chromium (tests pass,
  persistence across reload confirmed, zero console errors).

**P1 — strongly recommended (next candidates, not yet built):**
- Milestone → "make dated task" conversion; task duration/end time in
  planner timeline.
- Habit frequency (daily or N×/week); notes linked to task/subject/goal.
- "Last backup" date in Data view.

**P2 — defer after v1 (explicit user decisions / later versions):**
- Notifications/reminders (user: not in v1) · login/cloud sync
  (user: personal local-only v1) · print / iCal export · drag-and-drop
  rescheduling · global search.

## 5. Explicit non-goals for v1 (by decision, not missing)

- No account, no server, no sync — data lives in this browser only.
- No push/email/browser reminders yet.
- No social/sharing/collaboration.
