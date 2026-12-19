"use strict";
/* Personal Planner v1 — local-only app. State saved to localStorage on every change. */

const STORE_KEY = "persapp_clean_v1";
const COLOURS = ["#4f46e5", "#0891b2", "#16a34a", "#d97706", "#dc2626", "#7c3aed", "#db2777", "#475569"];
const VIEW_TITLES = {
  dashboard: ["Dashboard", "Your day, week and goals at a glance"],
  planner: ["Daily Planner", "Plan small actions hour by hour"],
  week: ["Week Planner", "Lay out the whole week — tasks and study, day by day"],
  calendar: ["Calendar", "Day, week, month and year view"],
  tasks: ["Tasks", "Todo list with subtasks, priorities and due dates"],
  study: ["Study Planner", "Subjects, topics and logged hours"],
  goals: ["Goals", "Big goals broken into small milestone actions"],
  habits: ["Habits", "Daily check-ins and streaks"],
  notes: ["Notes", "Notes linked to dates, with tags"],
  chess: ["Chess", "Play the computer or pass & play with a friend"],
  data: ["Data & Backup", "Export, import and storage — your data stays on this device"],
};

/* Confetti burst for completing things (respects reduced motion). */
function funConfetti(x, y) {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = document.createElement("canvas");
  canvas.className = "confetti-canvas";
  canvas.width = window.innerWidth; canvas.height = window.innerHeight;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  const colors = ["#7c3aed", "#0ea5e9", "#f43f5e", "#f59e0b", "#10b981", "#ec4899"];
  const parts = Array.from({ length: 80 }, () => ({
    x: x == null ? window.innerWidth / 2 : x, y: y == null ? window.innerHeight / 3 : y,
    vx: (Math.random() - 0.5) * 13, vy: Math.random() * -10 - 3,
    size: 4 + Math.random() * 6, color: colors[Math.floor(Math.random() * colors.length)],
    rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.32, life: 70 + Math.random() * 30,
  }));
  (function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = 0;
    for (const p of parts) {
      if (p.life <= 0) continue;
      alive++;
      p.life--; p.vy += 0.36; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color; ctx.globalAlpha = Math.min(1, p.life / 30);
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      ctx.restore();
    }
    if (alive) requestAnimationFrame(tick); else canvas.remove();
  })();
}
window.funConfetti = funConfetti;

/* ---------- date helpers (local, timezone-safe) ---------- */
function pad(n) { return String(n).padStart(2, "0"); }
function toISO(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function todayISO() { return toISO(new Date()); }
function parseISO(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}
function addDaysISO(iso, n) {
  const d = parseISO(iso) || new Date();
  d.setDate(d.getDate() + n);
  return toISO(d);
}
function ordinal(iso) { // days since epoch, UTC-based so DST cannot skew diffs
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}
function fmtDate(iso) {
  const d = parseISO(iso);
  if (!d) return "No date";
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
function fmtDayShort(iso) {
  const d = parseISO(iso);
  return d ? d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "";
}
function mondayOf(iso) { // Monday of the week containing iso
  const d = parseISO(iso);
  const day = (d.getDay() + 6) % 7; // Mon=0
  d.setDate(d.getDate() - day);
  return toISO(d);
}
function monthKey(iso) { return iso ? iso.slice(0, 7) : ""; }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function fmtDuration(min) {
  min = Number(min) || 0;
  if (min < 60) return min + "m";
  const h = Math.floor(min / 60), m = min % 60;
  return m ? h + "h " + m + "m" : h + "h";
}
function pct(done, total) { return total ? Math.round((done / total) * 100) : 0; }
function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

/* ---------- state ---------- */
let state = null;

function defaultUI() {
  return {
    view: "dashboard",
    selectedDate: todayISO(),
    calMode: "month",
    calCursor: todayISO().slice(0, 8) + "01",
    taskFilter: "all",
    taskSearch: "",
    noteSearch: "",
    weekCursor: mondayOf(todayISO()),
  };
}
function emptyState() {
  return { version: 1, tasks: [], subjects: [], topics: [], studySessions: [], goals: [], habits: [], notes: [], ui: defaultUI() };
}
function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || parsed.version !== 1) return null;
    const base = emptyState();
    for (const k of Object.keys(base)) if (parsed[k] === undefined) parsed[k] = base[k];
    parsed.ui = Object.assign(defaultUI(), parsed.ui || {});
    return parsed;
  } catch (e) { return null; }
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { alert("Could not save: browser storage is unavailable or full. Please Export a backup from Data & Backup."); }
}
/* ---------- lookups & derived data ---------- */
const byId = (arr, id) => arr.find((x) => x.id === id) || null;
const subjectOf = (id) => byId(state.subjects, id);
const notesOn = (iso) => state.notes.filter((n) => n.date === iso);
const isOverdue = (t) => !t.done && t.date && t.date < todayISO();

/* Recurrence: item.repeat = {type:"none"|"daily"|"weekly", until:"YYYY-MM-DD", weekdays:[0=Mon..6=Sun]}
   Occurrences are expanded on the fly; per-date completion/status lives in item.occ = {"YYYY-MM-DD": {...}}.
   Legacy items without repeat keep working as single dated records. */
function repeatLabel(rep) {
  if (!rep || rep.type === "none") return "";
  if (rep.type === "daily") return "Repeats daily" + (rep.until ? " until " + fmtDayShort(rep.until) : "");
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const days = (rep.weekdays && rep.weekdays.length ? rep.weekdays : []).map((w) => names[w]).join(", ");
  return "Repeats weekly (" + days + ")" + (rep.until ? " until " + fmtDayShort(rep.until) : "");
}
function occursOn(item, iso) {
  if (!item.date) return false;
  if (item.occ && item.occ[iso] && item.occ[iso]._skip) return false;
  const rep = item.repeat;
  if (!rep || rep.type === "none") return item.date === iso;
  if (iso < item.date) return false;
  if (rep.until && iso > rep.until) return false;
  if (rep.type === "daily") return true;
  if (rep.type === "weekly") {
    if (ordinal(iso) - ordinal(item.date) < 0) return false;
    const dow = (parseISO(iso).getDay() + 6) % 7;
    return (!rep.weekdays || !rep.weekdays.length) || rep.weekdays.includes(dow);
  }
  return item.date === iso;
}
function withOcc(item, iso) { // view object for one date's occurrence
  const o = Object.assign({}, item);
  o.date = iso;
  if (item.occ && item.occ[iso]) Object.assign(o, item.occ[iso]);
  o._baseId = item.id;
  o._isOccurrence = !!(item.repeat && item.repeat.type !== "none");
  return o;
}
function occItemsOn(list, iso) {
  const out = [];
  for (const it of list) if (occursOn(it, iso)) out.push(withOcc(it, iso));
  return out;
}
const tasksOn = (iso) => occItemsOn(state.tasks, iso);
const sessionsOn = (iso) => occItemsOn(state.studySessions, iso);
function setOccField(baseId, listKey, iso, patch) {
  const base = byId(state[listKey], baseId);
  if (!base) return null;
  if (base.repeat && base.repeat.type !== "none") {
    base.occ = base.occ || {};
    base.occ[iso] = Object.assign({}, base.occ[iso] || {}, patch);
  } else {
    Object.assign(base, patch);
  }
  return base;
}
function sessionDone(s) { return s.status ? s.status === "done" : true; } // legacy sessions without status count as done
function habitStreaks(h) {
  const days = Object.keys(h.checks || {}).filter((d) => h.checks[d]).sort();
  let best = 0, run = 0, prev = null;
  for (const d of days) {
    run = prev !== null && ordinal(d) - ordinal(prev) === 1 ? run + 1 : 1;
    if (run > best) best = run;
    prev = d;
  }
  let current = 0;
  let cursor = h.checks[todayISO()] ? todayISO() : addDaysISO(todayISO(), -1);
  while (h.checks[cursor]) { current++; cursor = addDaysISO(cursor, -1); }
  return { current, best };
}
function studyMinutesInRange(fromIso, toIso, subjectId, statusWanted) {
  let total = 0;
  for (const s of state.studySessions) {
    if (subjectId && s.subjectId !== subjectId) continue;
    // expand recurring occurrences day range (iterate dates)
    let cursor = s.date;
    const end = (s.repeat && s.repeat.until) ? s.repeat.until : s.date;
    let guard = 0;
    while (cursor && cursor <= (end > toIso ? toIso : end) && guard++ < 4000) {
      if (cursor >= fromIso && occursOn(s, cursor)) {
        const occ = (s.occ && s.occ[cursor]) || {};
        const st = occ.status !== undefined ? occ.status : s.status;
        const done = st ? st === "done" : true;
        if (!statusWanted || (statusWanted === "done" && done) || (statusWanted === "planned" && !done)) {
          total += Number(occ.durationMin !== undefined ? occ.durationMin : s.durationMin) || 0;
        }
      }
      cursor = addDaysISO(cursor, 1);
    }
  }
  return total;
}
function weekRange(iso) { const mon = mondayOf(iso); return { from: mon, to: addDaysISO(mon, 6) }; }
function tasksInRange(fromIso, toIso) { // expanded occurrences (incl. recurring) with base id preserved
  const out = [];
  for (const base of state.tasks) {
    if (!base.date) { if (!fromIso && !toIso) out.push(base); continue; }
    const start = fromIso && fromIso > base.date ? fromIso : base.date;
    const endCap = toIso || base.date;
    let cursor = start, guard = 0;
    while (cursor <= endCap && guard++ < 4000) {
      if (occursOn(base, cursor)) out.push(withOcc(base, cursor));
      cursor = addDaysISO(cursor, 1);
    }
  }
  return out;
}
function taskSort(a, b) {
  if (a.done !== b.done) return a.done ? 1 : -1;
  const da = a.date || "9999-12-31", db = b.date || "9999-12-31";
  if (da !== db) return da < db ? -1 : 1;
  return (a.time || "").localeCompare(b.time || "");
}

/* ---------- shared render bits ---------- */
function priorityBadge(p) {
  const label = { high: "High", medium: "Medium", low: "Low" }[p] || "Medium";
  return '<span class="badge ' + esc(p || "medium") + '">' + label + "</span>";
}
function taskBadges(t) {
  let h = "";
  if (t.done) h += '<span class="badge done">Done</span> ';
  else if (isOverdue(t)) h += '<span class="badge overdue">Overdue</span> ';
  if (t.category) h += '<span class="badge ' + (t.category === "Study" ? "study" : "") + '">' + esc(t.category) + "</span> ";
  h += priorityBadge(t.priority);
  const rl = repeatLabel(t.repeat);
  if (rl) h += ' <span class="badge tag" title="' + esc(rl) + '">↻ ' + esc(rl) + "</span>";
  return h;
}
function occId(t) { return t._isOccurrence ? t._baseId : t.id; }
function subtaskHTML(t) {
  const canEdit = !t._isOccurrence; // subtask edits apply to the series base task; occurrences share the checklist
  if (!t.subtasks || !t.subtasks.length) return "";
  const done = t.subtasks.filter((s) => s.done).length;
  return '<div class="subtasks"><strong style="font-size:.85rem">' + done + "/" + t.subtasks.length + " subtasks</strong>" +
    t.subtasks.map((s) =>
      '<div class="subtask ' + (s.done ? "done" : "") + '"><input type="checkbox" data-action-change="toggle-subtask" data-task-id="' + occId(t) + '" data-date="' + esc(t.date || "") + '" data-sub-id="' + s.id + '"><span style="flex:1">' + esc(s.text) + "</span>" +
      (canEdit ? '<button class="icon-btn" data-action="delete-subtask" data-task-id="' + t.id + '" data-sub-id="' + s.id + '" title="Delete subtask">Delete</button>' : "") + "</div>"
    ).join("") +
    (canEdit ? '<div class="subtask-add"><input class="subtask-input" placeholder="Add a small step..."><button class="btn btn-small" data-action="add-subtask" data-task-id="' + t.id + '">Add step</button></div>' : "") + "</div>";
}
function taskCardHTML(t) {
  const subDone = t.subtasks ? t.subtasks.filter((s) => s.done).length : 0;
  const id = occId(t);
  const showMove = !t.done && t.date && t.date < todayISO();
  return '<article class="task-card ' + (t.done ? "done" : "") + '">' +
    '<div class="task-top">' +
    '<input type="checkbox" data-action-change="toggle-task" data-task-id="' + id + '" data-date="' + esc(t.date || "") + '" ' + (t.done ? "checked" : "") + ' aria-label="Mark task done">' +
    '<div class="task-title">' + esc(t.title) + (t.subtasks && t.subtasks.length ? ' <span class="muted" style="font-weight:400">(' + subDone + "/" + t.subtasks.length + ")</span>" : "") + "</div>" +
    '<div class="task-actions">' +
    (showMove ? '<button class="btn btn-small" data-action="move-task-today" data-task-id="' + id + '" data-date="' + esc(t.date || "") + '">Move to today</button>' : "") +
    '<button class="btn btn-small" data-action="edit-task" data-task-id="' + id + '" data-date="' + esc(t.date || "") + '">Edit</button>' +
    '<button class="btn btn-small btn-danger" data-action="delete-task" data-task-id="' + id + '" data-date="' + esc(t.date || "") + '">Delete</button></div></div>' +
    '<p class="task-meta">' + (t.date ? esc(fmtDate(t.date)) : "No date") + (t.time ? " · " + esc(t.time) : "") + " " + taskBadges(t) + "</p>" +
    (t.notes ? '<p class="task-meta">' + esc(t.notes) + "</p>" : "") +
    subtaskHTML(t) + "</article>";
}
function habitRowHTML(h, dateIso) {
  const on = !!(h.checks && h.checks[dateIso]);
  const st = habitStreaks(h);
  return '<button class="inline-check" data-action="toggle-habit" data-habit-id="' + h.id + '" data-date="' + dateIso + '">' +
    '<span class="check-pill' + (on ? " on" : "") + '">' + (on ? "&#10003;" : "") + "</span>" +
    '<span style="flex:1"><span class="swatch" style="background:' + esc(h.colour || "#4f46e5") + '"></span>' + esc(h.name) + "</span>" +
    '<span class="muted" style="font-size:.8rem">' + st.current + " day streak</span></button>";
}
function sessionLineHTML(s) {
  const subj = subjectOf(s.subjectId);
  const topic = s.topicId ? byId(state.topics, s.topicId) : null;
  const id = occId(s);
  const done = sessionDone(s);
  const rl = repeatLabel(s.repeat);
  const statusBadge = done ? '<span class="badge done">Done</span>' : '<span class="badge" style="background:#fef3c7;color:#92400e">Planned</span>';
  return '<div class="mini-item"><label style="display:flex;gap:8px;align-items:flex-start;cursor:pointer">' +
    '<input type="checkbox" data-action-change="toggle-session" data-session-id="' + id + '" data-date="' + esc(s.date || "") + '" ' + (done ? "checked" : "") + ' style="margin-top:3px;accent-color:var(--ok)">' +
    '<span style="flex:1"><strong>' + esc(subj ? subj.name : "Study") + "</strong> · " +
    esc(topic ? topic.title : "General study") + (s.startTime ? " · " + esc(s.startTime) : "") +
    ' <span class="badge study">' + fmtDuration(s.durationMin) + "</span> " + statusBadge +
    (rl ? ' <span class="badge tag" title="' + esc(rl) + '">↻ ' + esc(rl) + "</span>" : "") +
    (s.notes ? '<div class="muted" style="font-size:.85rem">' + esc(s.notes) + "</div>" : "") +
    '</span><span><button class="btn btn-small" data-action="edit-session" data-session-id="' + id + '" data-date="' + esc(s.date || "") + '">Edit</button>' +
    ' <button class="icon-btn" data-action="delete-session" data-session-id="' + id + '" data-date="' + esc(s.date || "") + '">Delete</button></span></label></div>';
}
function emptyHTML(msg) { return '<div class="empty">' + esc(msg) + "</div>"; }

/* ---------- views ---------- */
function renderNav() {
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === state.ui.view));
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  const el = document.getElementById("view-" + state.ui.view);
  if (el) el.classList.remove("hidden");
  const [title, sub] = VIEW_TITLES[state.ui.view] || VIEW_TITLES.dashboard;
  document.getElementById("pageTitle").textContent = title;
  document.getElementById("pageSub").textContent = sub;
  const hasAny = state.tasks.length || state.subjects.length || state.goals.length || state.habits.length || state.notes.length;
  const gs = document.getElementById("gettingStarted");
  if (gs) gs.classList.toggle("hidden", !!hasAny);
}

function renderDashboard() {
  const t = todayISO();
  const todayTasks = tasksOn(t);
  const todayDone = todayTasks.filter((x) => x.done).length;
  const overdue = tasksInRange(null, addDaysISO(t, -1)).filter((x) => !x.done && x.date).length;
  const wr = weekRange(t);
  const weekMin = studyMinutesInRange(wr.from, wr.to, null, "done");
  const weekPlanned = studyMinutesInRange(wr.from, wr.to, null, "planned");
  const habitsToday = state.habits.filter((h) => h.checks && h.checks[t]).length;
  document.getElementById("dashStats").innerHTML =
    statCard(todayDone + "/" + todayTasks.length, "Today's tasks done", todayTasks.length && todayDone === todayTasks.length ? "ok" : "") +
    statCard(overdue, "Overdue tasks", overdue ? "danger" : "") +
    statCard(fmtDuration(weekMin), "Study done this week" + (weekPlanned ? " (+" + fmtDuration(weekPlanned) + " planned)" : "")) +
    statCard(habitsToday + "/" + state.habits.length, "Habits checked today", state.habits.length && habitsToday === state.habits.length ? "ok" : "") +
    statCard(state.goals.length, "Active goals") +
    statCard(state.notes.length, "Notes saved");

  const pending = todayTasks.slice().sort(taskSort);
  document.getElementById("dashTodayTasks").innerHTML =
    pending.length ? pending.map(taskCardHTML).join("") : emptyHTML("No tasks for today yet. Add one from the Daily Planner.");

  document.getElementById("dashHabits").innerHTML = state.habits.length
    ? state.habits.map((h) => habitRowHTML(h, t)).join("")
    : emptyHTML("No habits yet. Add your first daily habit.");

  const upcoming = tasksInRange(t, addDaysISO(t, 7)).filter((x) => !x.done)
    .slice().sort(taskSort).slice(0, 6);
  document.getElementById("dashUpcoming").innerHTML = upcoming.length
    ? upcoming.map((x) => '<div class="kv"><span>' + esc(x.title) + '</span><span class="muted">' + esc(fmtDayShort(x.date)) + (x.time ? " " + esc(x.time) : "") + "</span></div>").join("")
    : emptyHTML("Nothing due in the next 7 days.");

  document.getElementById("dashStudy").innerHTML = state.subjects.length
    ? state.subjects.map((sub) => {
        const topics = state.topics.filter((x) => x.subjectId === sub.id);
        const done = topics.filter((x) => x.done).length;
        const mins = studyMinutesInRange(wr.from, wr.to, sub.id, "done");
        const plannedMins = studyMinutesInRange(wr.from, wr.to, sub.id, "planned");
        return '<div style="margin-bottom:10px"><div class="kv" style="border:none;padding-bottom:0"><span><span class="swatch" style="background:' + esc(sub.colour) + '"></span><strong>' + esc(sub.name) + "</strong></span><span class=\"muted\">" + fmtDuration(mins) + " done this week" + (plannedMins ? " (+" + fmtDuration(plannedMins) + " planned)" : "") + "</span></div>" +
          '<div class="progress"><div style="width:' + pct(done, topics.length) + "%\"></div></div>" +
          '<div class="muted" style="font-size:.82rem">' + done + "/" + topics.length + " topics done</div></div>";
      }).join("")
    : emptyHTML("No subjects yet. Add one in Study to start tracking topics and hours.");

  document.getElementById("dashGoals").innerHTML = state.goals.length
    ? state.goals.slice(0, 4).map((g) => {
        const p = goalProgress(g);
        return '<div style="margin-bottom:10px"><div class="kv" style="border:none;padding-bottom:0"><span><strong>' + esc(g.title) + '</strong> <span class="badge goal-' + esc(g.horizon) + '">' + esc(capitalise(g.horizon)) + "</span></span><span class=\"muted\">" + p + "%</span></div>" +
          '<div class="progress"><div style="width:' + p + '%"></div></div></div>';
      }).join("")
    : emptyHTML("No goals yet. Break a big goal into small milestones in Goals.");
}
function statCard(num, lbl, cls) {
  return '<div class="stat ' + (cls || "") + '"><div class="num">' + esc(String(num)) + '</div><div class="lbl">' + esc(lbl) + "</div></div>";
}
function capitalise(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }
function goalProgress(g) {
  if (!g.milestones || !g.milestones.length) return 0;
  return pct(g.milestones.filter((m) => m.done).length, g.milestones.length);
}

function renderPlanner() {
  const sel = state.ui.selectedDate;
  document.getElementById("plannerDateInput").value = sel;
  document.getElementById("plannerDayTitle").textContent = "Day plan — " + fmtDate(sel) + (sel === todayISO() ? " (Today)" : "");

  const mon = mondayOf(sel);
  document.getElementById("weekStrip").innerHTML = Array.from({ length: 7 }, (_, i) => {
    const iso = addDaysISO(mon, i);
    const d = parseISO(iso);
    const count = tasksOn(iso).filter((x) => !x.done).length;
    return '<button class="week-day' + (iso === sel ? " selected" : "") + (iso === todayISO() ? " today" : "") + '" data-action="select-date" data-date="' + iso + '">' +
      '<div class="dow">' + d.toLocaleDateString(undefined, { weekday: "short" }) + '</div><div class="dnum">' + d.getDate() +
      '</div><div class="dcount">' + (count ? plural(count, "task") : "—") + "</div></button>";
  }).join("");

  const dayTasks = tasksOn(sel);
  const allDay = dayTasks.filter((x) => !x.time).sort(taskSort);
  let html = "";
  if (allDay.length) {
    html += '<div class="timeline-row"><div class="timeline-hour">All day</div><div>' + allDay.map(taskCardHTML).join("") + "</div></div>";
  }
  for (let h = 6; h <= 23; h++) {
    const hh = pad(h);
    const hourTasks = dayTasks.filter((x) => (x.time || "").startsWith(hh)).sort(taskSort);
    const hourSessions = sessionsOn(sel).filter((s) => (s.startTime || "").startsWith(hh));
    html += '<div class="timeline-row"><div class="timeline-hour">' + hh + ":00</div><div>" +
      (hourTasks.length ? hourTasks.map(taskCardHTML).join("") : "") +
      hourSessions.map(sessionLineHTML).join("") +
      (!hourTasks.length && !hourSessions.length ? '<div class="timeline-empty">—</div>' : "") +
      "</div></div>";
  }
  // tasks/sessions outside 06-23 window still shown at the end
  const early = dayTasks.filter((x) => x.time && +x.time.slice(0, 2) < 6);
  if (early.length) html += '<div class="timeline-row"><div class="timeline-hour">Before 6</div><div>' + early.map(taskCardHTML).join("") + "</div></div>";
  document.getElementById("plannerTimeline").innerHTML = html;

  document.getElementById("plannerHabits").innerHTML = state.habits.length
    ? state.habits.map((h) => habitRowHTML(h, sel)).join("")
    : emptyHTML("No habits yet.");
  const sess = sessionsOn(sel);
  document.getElementById("plannerStudy").innerHTML = sess.length ? sess.map(sessionLineHTML).join("") : emptyHTML("No study sessions on this day.");
  const notes = notesOn(sel);
  document.getElementById("plannerNotes").innerHTML = notes.length
    ? notes.map((n) => '<div class="mini-item"><strong>' + esc(n.title) + "</strong><div class=\"muted\" style=\"font-size:.85rem\">" + esc((n.body || "").slice(0, 120)) + "</div></div>").join("")
    : emptyHTML("No notes for this day.");
}

function renderCalendar() {
  const mode = state.ui.calMode;
  document.querySelectorAll("#calModeGroup .btn").forEach((b) => b.classList.toggle("cal-mode-active", b.dataset.mode === mode));
  const cursor = state.ui.calCursor;
  const sel = state.ui.selectedDate;
  const body = document.getElementById("calBody");
  const titleEl = document.getElementById("calTitle");

  if (mode === "month") {
    const d = parseISO(cursor);
    titleEl.textContent = d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const first = toISO(new Date(d.getFullYear(), d.getMonth(), 1));
    const start = mondayOf(first);
    let cells = "";
    for (let i = 0; i < 42; i++) {
      const iso = addDaysISO(start, i);
      const dd = parseISO(iso);
      const inMonth = dd.getMonth() === d.getMonth();
      const tCount = tasksOn(iso).filter((x) => !x.done).length;
      const sCount = sessionsOn(iso).length;
      const gCount = state.goals.filter((g) => g.deadline === iso).length;
      let dots = "";
      if (tCount) dots += '<span class="cal-dot task">' + esc(plural(tCount, "task")) + "</span>";
      if (sCount) dots += '<span class="cal-dot study">' + esc(plural(sCount, "session")) + "</span>";
      if (gCount) dots += '<span class="cal-dot goal">Goal due</span>';
      cells += '<button class="cal-cell' + (inMonth ? "" : " other-month") + (iso === sel ? " selected" : "") + (iso === todayISO() ? " today" : "") + '" data-action="select-date" data-date="' + iso + '">' +
        '<span class="daynum">' + dd.getDate() + '</span><span class="cal-dots">' + dots + "</span></button>";
    }
    body.innerHTML = '<div class="cal-dow"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div><div class="cal-grid">' + cells + "</div>" +
      '<p class="legend" style="margin-top:10px">Click any day to select it below. Dots show pending tasks, study sessions and goal deadlines.</p>';
  } else if (mode === "week") {
    const mon = mondayOf(cursor);
    const sun = addDaysISO(mon, 6);
    titleEl.textContent = fmtDayShort(mon) + " – " + fmtDate(sun);
    body.innerHTML = '<div class="cal-week">' + Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysISO(mon, i);
      const d = parseISO(iso);
      const items = tasksOn(iso).slice().sort(taskSort).slice(0, 5).map((x) => '<div class="cal-dot task" style="margin-bottom:4px">' + esc(x.done ? "✓ " : "") + esc(x.title) + "</div>").join("") +
        sessionsOn(iso).map((s) => { const sub = subjectOf(s.subjectId); return '<div class="cal-dot study" style="margin-bottom:4px">Study: ' + esc(sub ? sub.name : "") + " " + fmtDuration(s.durationMin) + "</div>"; }).join("");
      return '<button class="cal-week-col' + (iso === sel ? " selected" : "") + '" data-action="select-date" data-date="' + iso + '"><strong>' +
        d.toLocaleDateString(undefined, { weekday: "short" }) + " " + d.getDate() + "</strong><div style=\"margin-top:8px\">" + (items || '<span class="muted">Nothing planned</span>') + "</div></button>";
    }).join("") + "</div>";
  } else if (mode === "year") {
    const year = parseISO(cursor).getFullYear();
    titleEl.textContent = String(year);
    body.innerHTML = '<div class="cal-year">' + Array.from({ length: 12 }, (_, m) => {
      const mk = year + "-" + pad(m + 1);
      const monthTasks = state.tasks.filter((x) => monthKey(x.date) === mk);
      const monthDone = monthTasks.filter((x) => x.done).length;
      const monthMin = state.studySessions.filter((s) => monthKey(s.date) === mk).reduce((a, s) => a + (Number(s.durationMin) || 0), 0);
      const activeDays = new Set(monthTasks.map((x) => x.date).concat(state.studySessions.filter((s) => monthKey(s.date) === mk).map((s) => s.date)));
      const daysInMonth = new Date(year, m + 1, 0).getDate();
      let mini = "";
      for (let dd = 1; dd <= daysInMonth; dd++) {
        const iso = mk + "-" + pad(dd);
        // leading blanks for Monday-start alignment
        if (dd === 1) { const lead = (parseISO(iso).getDay() + 6) % 7; mini += "<span></span>".repeat(lead); }
        mini += '<span class="' + (activeDays.has(iso) ? "has" : "") + '">' + dd + "</span>";
      }
      return '<button class="cal-month-card" data-action="cal-goto-month" data-month="' + mk + '"><strong>' +
        new Date(year, m, 1).toLocaleDateString(undefined, { month: "long" }) + '</strong><div class="muted" style="font-size:.85rem;margin-top:4px">' +
        plural(monthTasks.length, "task") + " · " + monthDone + " done<br>Study: " + fmtDuration(monthMin) + '</div><div class="mini-cal">' + mini + "</div></button>";
    }).join("") + "</div>" +
      '<p class="legend" style="margin-top:10px">Click a month to open it in Month view.</p>';
  } else { // day
    titleEl.textContent = fmtDate(sel);
    body.innerHTML = '<p class="muted">Showing the selected day below. Use Planner for the hour-by-hour timeline.</p>';
  }

  // Selected-day panel (all modes)
  document.getElementById("calDayPanelTitle").textContent = "Selected day — " + fmtDate(sel) + (sel === todayISO() ? " (Today)" : "");
  const dt = tasksOn(sel).slice().sort(taskSort);
  const ds = sessionsOn(sel);
  const dn = notesOn(sel);
  document.getElementById("calDayPanel").innerHTML =
    (dt.length ? dt.map(taskCardHTML).join("") : emptyHTML("No tasks on this day.")) +
    (ds.length ? '<h4 style="margin:14px 0 6px">Study sessions</h4>' + ds.map(sessionLineHTML).join("") : "") +
    (dn.length ? '<h4 style="margin:14px 0 6px">Notes</h4>' + dn.map((n) => '<div class="mini-item"><strong>' + esc(n.title) + "</strong></div>").join("") : "") +
    '<div style="margin-top:12px"><button class="btn btn-small" data-action="nav" data-view="planner">Open in Daily Planner</button> <button class="btn btn-small btn-primary" data-action="add-task">+ Task on this day</button></div>';
}

function renderTasks() {
  const f = state.ui.taskFilter, q = (state.ui.taskSearch || "").toLowerCase();
  const t = todayISO();
  let list = state.tasks.slice(); // base records; recurring show here once with their pattern
  if (q) list = list.filter((x) => (x.title + " " + (x.notes || "") + " " + (x.category || "")).toLowerCase().includes(q));
  if (f === "today") list = list.filter((x) => x.date === t);
  else if (f === "upcoming") list = list.filter((x) => !x.done && x.date && x.date > t);
  else if (f === "overdue") list = list.filter(isOverdue);
  else if (f === "completed") list = list.filter((x) => x.done);
  else if (f === "pending") list = list.filter((x) => !x.done);
  else if (f === "nodate") list = list.filter((x) => !x.date);
  list.sort(taskSort);
  document.getElementById("taskCount").textContent = "Showing " + list.length + " of " + state.tasks.length + " tasks (recurring tasks shown once — open Planner/Week for each day's occurrence).";
  document.getElementById("taskList").innerHTML = list.length ? list.map(taskCardHTML).join("") : emptyHTML("No tasks match. Add a task — try breaking it into small subtasks.");
}

function renderStudy() {
  const t = todayISO();
  const wr = weekRange(t);
  const weekDoneMin = studyMinutesInRange(wr.from, wr.to, null, "done");
  const weekPlannedMin = studyMinutesInRange(wr.from, wr.to, null, "planned");
  const monthStart = t.slice(0, 8) + "01";
  const monthDoneMin = studyMinutesInRange(monthStart, addDaysISO(monthStart, 31), null, "done");
  const monthPlannedMin = studyMinutesInRange(monthStart, addDaysISO(monthStart, 31), null, "planned");
  const totalTopics = state.topics.length, doneTopics = state.topics.filter((x) => x.done).length;
  document.getElementById("studyStats").innerHTML =
    statCard(fmtDuration(weekDoneMin), "Study done this week" + (weekPlannedMin ? " (+ " + fmtDuration(weekPlannedMin) + " planned)" : "")) +
    statCard(fmtDuration(monthDoneMin), "Study done this month" + (monthPlannedMin ? " (+ " + fmtDuration(monthPlannedMin) + " planned)" : "")) +
    statCard(doneTopics + "/" + totalTopics, "Topics completed") +
    statCard(state.subjects.length, "Subjects");

  document.getElementById("studySubjects").innerHTML = state.subjects.length ? state.subjects.map((sub) => {
    const topics = state.topics.filter((x) => x.subjectId === sub.id);
    const done = topics.filter((x) => x.done).length;
    const mins = studyMinutesInRange(wr.from, wr.to, sub.id, "done");
    const plannedMins = studyMinutesInRange(wr.from, wr.to, sub.id, "planned");
    const monthMins = studyMinutesInRange(monthStart, addDaysISO(monthStart, 31), sub.id, "done");
    const monthPlanned = studyMinutesInRange(monthStart, addDaysISO(monthStart, 31), sub.id, "planned");
    const targetMin = (Number(sub.targetHoursPerWeek) || 0) * 60;
    const monthTargetMin = (Number(sub.targetHoursPerMonth) || 0) * 60;
    return '<div class="card" style="margin-bottom:0"><div class="card-head"><h3><span class="swatch" style="background:' + esc(sub.colour) + '"></span>' + esc(sub.name) + "</h3>" +
      '<span><button class="btn btn-small" data-action="edit-subject" data-subject-id="' + sub.id + '">Edit</button> <button class="btn btn-small btn-danger" data-action="delete-subject" data-subject-id="' + sub.id + '">Delete</button></span></div>' +
      '<div class="kv"><span>Topics done</span><strong>' + done + "/" + topics.length + " (" + pct(done, topics.length) + "%)</strong></div>" +
      '<div class="progress"><div style="width:' + pct(done, topics.length) + '%"></div></div>' +
      '<div class="kv"><span>This week (done' + (plannedMins ? " + " + fmtDuration(plannedMins) + " planned" : "") + ')</span><strong>' + fmtDuration(mins) + (targetMin ? " / target " + fmtDuration(targetMin) : "") + "</strong></div>" +
      (targetMin ? '<div class="progress"><div style="width:' + Math.min(100, pct(mins, targetMin)) + '%"></div></div>' : "") +
      '<div class="kv"><span>This month (done' + (monthPlanned ? " + " + fmtDuration(monthPlanned) + " planned" : "") + ')</span><strong>' + fmtDuration(monthMins) + (monthTargetMin ? " / target " + fmtDuration(monthTargetMin) : "") + "</strong></div>" +
      (monthTargetMin ? '<div class="progress"><div style="width:' + Math.min(100, pct(monthMins, monthTargetMin)) + '%"></div></div>' : "") +
      "<h4 style=\"margin:12px 0 4px\">Topics</h4>" +
      (topics.length ? topics.map((tp) =>
        '<div class="topic-row"><input type="checkbox" data-action-change="toggle-topic" data-topic-id="' + tp.id + '" ' + (tp.done ? "checked" : "") + "><span style=\"flex:1" + (tp.done ? ";text-decoration:line-through;color:var(--muted)" : "") + "\">" + esc(tp.title) + "</span>" +
        '<button class="icon-btn edit" data-action="edit-topic" data-topic-id="' + tp.id + '">Edit</button>' +
        '<button class="icon-btn" data-action="delete-topic" data-topic-id="' + tp.id + '">Delete</button></div>').join("")
        : '<p class="muted">No topics yet — add chapters/sections you want to cover.</p>') +
      '<div style="margin-top:10px"><button class="btn btn-small" data-action="add-topic-for" data-subject-id="' + sub.id + '">+ Topic in ' + esc(sub.name) + '</button> <button class="btn btn-small btn-primary" data-action="add-session-for" data-subject-id="' + sub.id + '">+ Plan / log session</button></div></div>';
  }).join("") : '<div class="empty" style="grid-column:1/-1">No subjects yet. Click "+ Subject" and add what you are studying (e.g. Mathematics, Physics, English).</div>';

  const recent = state.studySessions.slice().sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 10);
  document.getElementById("studySessionsList").innerHTML = recent.length
    ? recent.map((s) => '<div class="kv"><span>' + esc(fmtDayShort(s.date)) + " — " + esc((subjectOf(s.subjectId) || {}).name || "Study") + " · " + esc((byId(state.topics, s.topicId) || {}).title || "General") + (s.repeat && s.repeat.type !== "none" ? " · " + esc(repeatLabel(s.repeat)) : "") + '</span><span>' + (sessionDone(s) ? '<span class="badge done">Done</span>' : '<span class="badge" style="background:#fef3c7;color:#92400e">Planned</span>') + ' <span class="badge study">' + fmtDuration(s.durationMin) + '</span> <button class="icon-btn" data-action="delete-session" data-session-id="' + s.id + '" data-date="' + esc(s.date || "") + '">Delete</button></span></div>').join("")
    : emptyHTML("No study sessions logged yet.");
}

function renderGoals() {
  const order = { life: 0, year: 1, month: 2, week: 3, day: 4 };
  const goals = state.goals.slice().sort((a, b) => (order[a.horizon] ?? 9) - (order[b.horizon] ?? 9));
  document.getElementById("goalsList").innerHTML = goals.length ? goals.map((g) => {
    const p = goalProgress(g);
    const linked = state.tasks.filter((x) => x.goalId === g.id);
    const linkedDone = linked.filter((x) => x.done).length;
    return '<div class="card" style="margin-bottom:0"><div class="card-head"><h3>' + esc(g.title) + "</h3>" +
      '<span class="badge goal-' + esc(g.horizon) + '">' + esc(capitalise(g.horizon)) + " goal</span></div>" +
      (g.description ? '<p class="muted" style="margin:0 0 8px">' + esc(g.description) + "</p>" : "") +
      '<div class="kv"><span>Deadline</span><strong>' + (g.deadline ? esc(fmtDate(g.deadline)) : "—") + "</strong></div>" +
      '<div class="progress"><div style="width:' + p + '%"></div></div>' +
      '<div class="muted" style="font-size:.85rem">' + p + "% complete" + (linked.length ? " · " + linkedDone + "/" + linked.length + " linked tasks done" : "") + "</div>" +
      "<h4 style=\"margin:12px 0 4px\">Milestones (small actions)</h4>" +
      (g.milestones && g.milestones.length ? g.milestones.map((m) =>
        '<label class="subtask ' + (m.done ? "done" : "") + '"><input type="checkbox" data-action-change="toggle-milestone" data-goal-id="' + g.id + '" data-milestone-id="' + m.id + '" ' + (m.done ? "checked" : "") + "><span>" + esc(m.text) + "</span></label>").join("")
        : '<p class="muted">No milestones yet — break this goal into small steps when editing.</p>') +
      '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-small" data-action="edit-goal" data-goal-id="' + g.id + '">Edit goal</button>' +
      '<button class="btn btn-small" data-action="add-task-for-goal" data-goal-id="' + g.id + '">+ Task for this goal</button>' +
      '<button class="btn btn-small btn-danger" data-action="delete-goal" data-goal-id="' + g.id + '">Delete</button></div></div>';
  }).join("") : '<div class="empty" style="grid-column:1/-1">No goals yet. Add a big goal (for the year, month or week) and break it into small milestone actions.</div>';
}

function renderHabits() {
  const t = todayISO();
  document.getElementById("habitsList").innerHTML = state.habits.length ? state.habits.map((h) => {
    const st = habitStreaks(h);
    let dots = "";
    for (let i = 13; i >= 0; i--) {
      const iso = addDaysISO(t, -i);
      const on = !!(h.checks && h.checks[iso]);
      dots += '<button class="habit-dot' + (on ? " on" : "") + (i === 0 ? " today" : "") + '" title="' + iso + '" data-action="toggle-habit" data-habit-id="' + h.id + '" data-date="' + iso + '">' + parseISO(iso).getDate() + "</button>";
    }
    return '<div class="card" style="margin-bottom:0"><div class="card-head"><h3><span class="swatch" style="background:' + esc(h.colour || "#4f46e5") + '"></span>' + esc(h.name) + "</h3>" +
      '<span><button class="btn btn-small" data-action="edit-habit" data-habit-id="' + h.id + '">Edit</button> <button class="btn btn-small btn-danger" data-action="delete-habit" data-habit-id="' + h.id + '">Delete</button></span></div>' +
      '<div class="kv"><span>Current streak</span><strong>' + plural(st.current, "day") + '</strong></div><div class="kv"><span>Best streak</span><strong>' + plural(st.best, "day") + "</strong></div>" +
      '<div class="habit-dots">' + dots + '</div><p class="muted" style="font-size:.8rem;margin:0">Last 14 days — click a square to toggle that day.</p>' +
      '<button class="btn btn-primary btn-block" style="margin-top:10px" data-action="toggle-habit" data-habit-id="' + h.id + '" data-date="' + t + '">' +
      (h.checks && h.checks[t] ? "Done today — tap to undo" : "Mark done today") + "</button></div>";
  }).join("") : '<div class="empty" style="grid-column:1/-1">No habits yet. Add a daily habit like exercise, reading, or revision.</div>';
}

function renderNotes() {
  const q = (state.ui.noteSearch || "").toLowerCase();
  let notes = state.notes.slice();
  if (q) notes = notes.filter((n) => (n.title + " " + (n.body || "") + " " + (n.tags || []).join(" ")).toLowerCase().includes(q));
  notes.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.date || "").localeCompare(a.date || ""));
  document.getElementById("notesGrid").innerHTML = notes.length ? notes.map((n) =>
    '<div class="card note-card" style="margin-bottom:0"><div class="card-head"><h3>' + esc(n.title) + (n.pinned ? ' <span class="badge">Pinned</span>' : "") + "</h3></div>" +
    '<p class="muted" style="font-size:.82rem;margin:0">' + (n.date ? esc(fmtDate(n.date)) : "") + "</p>" +
    "<p>" + esc((n.body || "").slice(0, 300)) + ((n.body || "").length > 300 ? "…" : "") + "</p>" +
    '<div>' + (n.tags || []).map((tg) => '<span class="badge tag">' + esc(tg) + "</span> ").join("") + "</div>" +
    '<div class="note-actions"><button class="btn btn-small" data-action="edit-note" data-note-id="' + n.id + '">Edit / read</button>' +
    '<button class="btn btn-small" data-action="pin-note" data-note-id="' + n.id + '">' + (n.pinned ? "Unpin" : "Pin") + "</button>" +
    '<button class="btn btn-small btn-danger" data-action="delete-note" data-note-id="' + n.id + '">Delete</button></div></div>'
  ).join("") : emptyHTML("No notes found. Write a note — it can be linked to any date.");
}

function renderData() {
  const raw = localStorage.getItem(STORE_KEY) || "";
  const kb = (new Blob([raw]).size / 1024).toFixed(1);
  document.getElementById("dataStats").innerHTML =
    '<div class="kv"><span>Tasks</span><strong>' + state.tasks.length + "</strong></div>" +
    '<div class="kv"><span>Subject topics</span><strong>' + state.topics.length + " topics in " + state.subjects.length + " subjects</strong></div>" +
    '<div class="kv"><span>Study sessions</span><strong>' + state.studySessions.length + "</strong></div>" +
    '<div class="kv"><span>Goals</span><strong>' + state.goals.length + "</strong></div>" +
    '<div class="kv"><span>Habits</span><strong>' + state.habits.length + "</strong></div>" +
    '<div class="kv"><span>Notes</span><strong>' + state.notes.length + "</strong></div>" +
    '<div class="kv"><span>Stored size</span><strong>' + kb + " KB (browser local storage)</strong></div>";
}

function renderWeek() {
  const mon = mondayOf(state.ui.weekCursor || todayISO());
  state.ui.weekCursor = mon;
  const sun = addDaysISO(mon, 6);
  document.getElementById("weekTitle").textContent = fmtDayShort(mon) + " – " + fmtDate(sun);
  const today = todayISO();
  let totalTasks = 0, doneTasks = 0, doneMin = 0, plannedMin = 0;
  const cols = Array.from({ length: 7 }, (_, i) => {
    const iso = addDaysISO(mon, i);
    const d = parseISO(iso);
    const dayTasks = tasksOn(iso).slice().sort(taskSort);
    const daySessions = sessionsOn(iso);
    totalTasks += dayTasks.length;
    doneTasks += dayTasks.filter((x) => x.done).length;
    daySessions.forEach((s) => { if (sessionDone(s)) doneMin += Number(s.durationMin) || 0; else plannedMin += Number(s.durationMin) || 0; });
    const habitsDone = state.habits.filter((h) => h.checks && h.checks[iso]).length;
    const items = dayTasks.map((x) =>
      '<label class="week-item' + (x.done ? " done" : "") + '"><input type="checkbox" data-action-change="toggle-task" data-task-id="' + occId(x) + '" data-date="' + iso + '" ' + (x.done ? "checked" : "") + "><span class=\"week-item-text\">" + esc(x.title) + (x.time ? " · " + esc(x.time) : "") + (x._isOccurrence ? ' <span class="badge tag">↻</span>' : "") + "</span></label>").join("") +
      daySessions.map((s) => { const sub = subjectOf(s.subjectId); return '<div class="week-item study-item"><input type="checkbox" data-action-change="toggle-session" data-session-id="' + occId(s) + '" data-date="' + iso + '" ' + (sessionDone(s) ? "checked" : "") + ' style="accent-color:var(--ok)"><span class="week-item-text"><strong>' + esc(sub ? sub.name : "Study") + "</strong> · " + fmtDuration(s.durationMin) + (sessionDone(s) ? "" : " · planned") + (s._isOccurrence ? ' <span class="badge tag">↻</span>' : "") + "</span></div>"; }).join("");
    return '<div class="week-col' + (iso === today ? " today" : "") + (iso === state.ui.selectedDate ? " selected" : "") + '">' +
      '<button class="week-col-head" data-action="week-open-day" data-date="' + iso + '"><span>' + d.toLocaleDateString(undefined, { weekday: "short" }) + '</span><strong>' + d.getDate() + "</strong>" +
      '<span class="muted" style="font-size:.75rem">' + (dayTasks.filter((x) => !x.done).length ? plural(dayTasks.filter((x) => !x.done).length, "task") : "") + "</span></button>" +
      '<div class="week-col-body">' + (items || '<p class="muted" style="font-size:.82rem;margin:6px 0">Nothing planned</p>') + "</div>" +
      '<div class="week-col-foot"><button class="btn btn-small" data-action="week-add-task" data-date="' + iso + '">+ Task</button> <button class="btn btn-small" data-action="week-add-session" data-date="' + iso + '">+ Study</button>' +
      (state.habits.length ? '<span class="muted" style="font-size:.75rem;margin-left:4px">☑ ' + habitsDone + "/" + state.habits.length + " habits</span>" : "") + "</div></div>";
  }).join("");
  document.getElementById("weekBoard").innerHTML = cols;
  document.getElementById("weekSummary").textContent =
    doneTasks + "/" + totalTasks + " tasks done · Study done " + fmtDuration(doneMin) + (plannedMin ? " · planned " + fmtDuration(plannedMin) : "");
}

function renderAll() {
  renderNav(); renderDashboard(); renderPlanner(); renderWeek(); renderCalendar();
  renderTasks(); renderStudy(); renderGoals(); renderHabits(); renderNotes(); renderData();
  if (typeof renderChess === "function") renderChess(); // defined in chess.js
}
function commit() { save(); renderAll(); }

/* ---------- modal helpers ---------- */
const overlay = document.getElementById("modalOverlay");
const modalContent = document.getElementById("modalContent");
function openModal(html) { modalContent.innerHTML = html; overlay.classList.remove("hidden"); const f = modalContent.querySelector("input,select,textarea"); if (f) f.focus(); }
function closeModal() { overlay.classList.add("hidden"); modalContent.innerHTML = ""; }
overlay.addEventListener("click", (e) => { if (e.target === overlay) closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
function modalShell(title, formId, inner, submitLabel) {
  return "<h3>" + esc(title) + "</h3><form id=\"" + formId + "\">" + inner +
    '<div class="modal-actions"><button type="button" class="btn" data-action="close-modal">Cancel</button>' +
    '<button type="submit" class="btn btn-primary">' + esc(submitLabel || "Save") + "</button></div></form>";
}
function field(label, inner) { return '<label class="field">' + esc(label) + inner + "</label>"; }
function val(id) { const el = document.getElementById(id); return el ? el.value.trim() : ""; }
function repeatFields(item) {
  const rep = (item && item.repeat) || { type: "none", until: "", weekdays: [] };
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const checks = names.map((n, i) => '<label style="display:inline-flex;gap:4px;align-items:center;margin-right:8px"><input type="checkbox" class="f-weekday" value="' + i + '"' + ((rep.weekdays || []).includes(i) ? " checked" : "") + "> " + n + "</label>").join("");
  return '<div class="field-row">' +
    field("Repeat", '<select id="f_repeat"><option value="none"' + (rep.type === "none" ? " selected" : "") + '>Does not repeat</option><option value="daily"' + (rep.type === "daily" ? " selected" : "") + '>Every day</option><option value="weekly"' + (rep.type === "weekly" ? " selected" : "") + '>Every week on selected days</option></select>') +
    field("Repeat until (optional)", '<input type="date" id="f_until" value="' + esc(rep.until || "") + '">') + "</div>" +
    '<div id="f_weekdaysWrap" style="margin-bottom:12px"><span class="muted" style="font-size:.85rem">Weekly days: </span>' + checks + "</div>";
}
function readRepeat() {
  const typeEl = document.getElementById("f_repeat");
  const type = typeEl ? typeEl.value : "none";
  if (type === "none") return { type: "none", until: "", weekdays: [] };
  const weekdays = Array.from(document.querySelectorAll(".f-weekday:checked")).map((x) => Number(x.value));
  return { type, until: val("f_until"), weekdays };
}
function wireRepeatToggle() {
  const sel = document.getElementById("f_repeat");
  const wrap = document.getElementById("f_weekdaysWrap");
  if (!sel || !wrap) return;
  const upd = () => { wrap.style.display = sel.value === "weekly" ? "" : "none"; };
  sel.addEventListener("change", upd); upd();
}

/* ---------- forms: Task ---------- */
function taskForm(task) {
  const isNew = !task;
  task = task || { title: "", date: state.ui.selectedDate, time: "", priority: "medium", category: "General", notes: "", goalId: "", subjectId: "", subtasks: [] };
  const goalOpts = '<option value="">No linked goal</option>' + state.goals.map((g) => '<option value="' + g.id + '"' + (g.id === task.goalId ? " selected" : "") + ">" + esc(g.title) + "</option>").join("");
  const subjOpts = '<option value="">No subject</option>' + state.subjects.map((s) => '<option value="' + s.id + '"' + (s.id === task.subjectId ? " selected" : "") + ">" + esc(s.name) + "</option>").join("");
  const subText = (task.subtasks || []).map((s) => s.text).join("\n");
  openModal(modalShell(isNew ? "New task" : "Edit task", "taskForm",
    field("Title *", '<input id="f_title" required value="' + esc(task.title) + '" placeholder="What needs to be done?">') +
    '<div class="field-row">' +
    field("Date", '<input type="date" id="f_date" value="' + esc(task.date || "") + '">') +
    field("Time (optional)", '<input type="time" id="f_time" value="' + esc(task.time || "") + '">') + "</div>" +
    '<div class="field-row">' +
    field("Priority", '<select id="f_priority">' + ["high", "medium", "low"].map((p) => '<option value="' + p + '"' + (p === task.priority ? " selected" : "") + ">" + capitalise(p) + "</option>").join("") + "</select>") +
    field("Category", '<select id="f_category">' + ["General", "Study", "Work", "Personal", "Health", "Other"].map((c) => '<option' + (c === task.category ? " selected" : "") + ">" + c + "</option>").join("") + "</select>") + "</div>" +
    '<div class="field-row">' +
    field("Linked goal (optional)", '<select id="f_goal">' + goalOpts + "</select>") +
    field("Subject (optional)", '<select id="f_subject">' + subjOpts + "</select>") + "</div>" +
    repeatFields(task) +
    field("Notes (optional)", '<textarea id="f_notes" rows="2">' + esc(task.notes || "") + "</textarea>") +
    field("Subtasks — one small step per line (optional)", '<textarea id="f_subtasks" rows="4" placeholder="Open book to chapter 3&#10;Read first 10 pages&#10;Write summary">' + esc(subText) + "</textarea>"),
    isNew ? "Add task" : "Save changes"));
  wireRepeatToggle();
  document.getElementById("taskForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const title = val("f_title");
    if (!title) return;
    const existingByText = {};
    (task.subtasks || []).forEach((s) => { existingByText[s.text] = s; });
    const subtasks = val("f_subtasks").split("\n").map((x) => x.trim()).filter(Boolean).map((text) =>
      existingByText[text] ? { id: existingByText[text].id, text, done: existingByText[text].done } : { id: uid(), text, done: false });
    const data = {
      title, date: val("f_date"), time: val("f_time"),
      priority: val("f_priority"), category: val("f_category"),
      goalId: val("f_goal"), subjectId: val("f_subject"),
      notes: val("f_notes"), subtasks, repeat: readRepeat(),
    };
    if (isNew) state.tasks.push(Object.assign({ id: uid(), done: false }, data));
    else Object.assign(byId(state.tasks, task.id), data);
    closeModal(); commit();
  });
}

/* ---------- forms: Study ---------- */
function subjectForm(subject) {
  const isNew = !subject;
  subject = subject || { name: "", colour: COLOURS[state.subjects.length % COLOURS.length], targetHoursPerWeek: 5, targetHoursPerMonth: 20 };
  openModal(modalShell(isNew ? "New subject" : "Edit subject", "subjectForm",
    field("Subject name *", '<input id="f_name" required value="' + esc(subject.name) + '" placeholder="e.g. Mathematics">') +
    '<div class="field-row">' +
    field("Colour", '<input type="color" id="f_colour" value="' + esc(subject.colour || "#4f46e5") + '" style="height:44px;padding:4px">') +
    field("Target hours / week", '<input type="number" id="f_target" min="0" step="0.5" value="' + esc(subject.targetHoursPerWeek ?? 5) + '">') + "</div>" +
    field("Target hours / month (optional)", '<input type="number" id="f_targetMonth" min="0" step="0.5" value="' + esc(subject.targetHoursPerMonth ?? 20) + '">'),
    isNew ? "Add subject" : "Save changes"));
  document.getElementById("subjectForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const data = { name: val("f_name"), colour: val("f_colour"), targetHoursPerWeek: Number(val("f_target")) || 0, targetHoursPerMonth: Number(val("f_targetMonth")) || 0 };
    if (isNew) state.subjects.push(Object.assign({ id: uid(), createdAt: todayISO() }, data));
    else Object.assign(byId(state.subjects, subject.id), data);
    closeModal(); commit();
  });
}
function topicForm(topic, presetSubjectId) {
  const isNew = !topic;
  topic = topic || { title: "", subjectId: presetSubjectId || (state.subjects[0] || {}).id || "" };
  if (!state.subjects.length) { alert("Add a subject first, then add topics to it."); return; }
  openModal(modalShell(isNew ? "New topic" : "Edit topic", "topicForm",
    field("Subject", '<select id="f_subject">' + state.subjects.map((s) => '<option value="' + s.id + '"' + (s.id === topic.subjectId ? " selected" : "") + ">" + esc(s.name) + "</option>").join("") + "</select>") +
    field("Topic / chapter *", '<input id="f_title" required value="' + esc(topic.title) + '" placeholder="e.g. Trigonometry basics">'),
    isNew ? "Add topic" : "Save changes"));
  document.getElementById("topicForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (isNew) state.topics.push({ id: uid(), subjectId: val("f_subject"), title: val("f_title"), done: false });
    else Object.assign(byId(state.topics, topic.id), { subjectId: val("f_subject"), title: val("f_title") });
    closeModal(); commit();
  });
}
function topicOptions(subjectId, selectedId) {
  const topics = state.topics.filter((x) => x.subjectId === subjectId);
  return '<option value="">General study (no specific topic)</option>' + topics.map((t) =>
    '<option value="' + t.id + '"' + (t.id === selectedId ? " selected" : "") + ">" + esc(t.title) + (t.done ? " (done)" : "") + "</option>").join("");
}
function sessionForm(session, presetSubjectId) {
  const isNew = !session;
  if (isNew) session = { subjectId: presetSubjectId || (state.subjects[0] || {}).id || "", topicId: "", date: state.ui.selectedDate, startTime: "", durationMin: 60, notes: "", status: (state.ui.selectedDate > todayISO() ? "planned" : "done"), repeat: { type: "none", until: "", weekdays: [] } };
  if (!state.subjects.length) { alert("Add a subject first (Study → + Subject), then you can log sessions."); return; }
  openModal(modalShell(isNew ? "Plan / log study session" : "Edit study session", "sessionForm",
    field("Subject", '<select id="f_subject">' + state.subjects.map((s) => '<option value="' + s.id + '"' + (s.id === session.subjectId ? " selected" : "") + ">" + esc(s.name) + "</option>").join("") + "</select>") +
    field("Topic (optional)", '<select id="f_topic">' + topicOptions(session.subjectId, session.topicId) + "</select>") +
    '<div class="field-row">' +
    field("Date", '<input type="date" id="f_date" value="' + esc(session.date || todayISO()) + '">') +
    field("Start time (optional)", '<input type="time" id="f_time" value="' + esc(session.startTime || "") + '">') + "</div>" +
    '<div class="field-row">' +
    field("Duration (minutes) *", '<input type="number" id="f_duration" min="1" required value="' + esc(session.durationMin || 60) + '">') +
    field("Quick picks", '<select id="f_quick"><option value="">Choose...</option><option value="30">30 minutes</option><option value="60">1 hour</option><option value="90">1.5 hours</option><option value="120">2 hours</option><option value="180">3 hours</option></select>') + "</div>" +
    field("What did you cover? (optional)", '<textarea id="f_notes" rows="2">' + esc(session.notes || "") + "</textarea>") +
    field("Status", '<select id="f_status"><option value="planned"' + (session.status === "planned" ? " selected" : "") + '>Planned (not done yet — does not count in hours done)</option><option value="done"' + (session.status !== "planned" ? " selected" : "") + '>Done (counts toward study hours)</option></select>') +
    repeatFields(session) +
    '<label style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><input type="checkbox" id="f_markTopic"> Mark selected topic as done</label>',
    isNew ? "Save session" : "Save changes"));
  wireRepeatToggle();
  document.getElementById("f_subject").addEventListener("change", (e) => {
    document.getElementById("f_topic").innerHTML = topicOptions(e.target.value, "");
  });
  document.getElementById("f_quick").addEventListener("change", (e) => {
    if (e.target.value) document.getElementById("f_duration").value = e.target.value;
  });
  document.getElementById("sessionForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const data = {
      subjectId: val("f_subject"), topicId: val("f_topic"), date: val("f_date") || todayISO(),
      startTime: val("f_time"), durationMin: Number(val("f_duration")) || 60, notes: val("f_notes"),
      status: val("f_status") || "done", repeat: readRepeat(),
    };
    if (isNew) state.studySessions.push(Object.assign({ id: uid() }, data));
    else Object.assign(byId(state.studySessions, session.id), data);
    if (document.getElementById("f_markTopic").checked && data.topicId) {
      const tp = byId(state.topics, data.topicId);
      if (tp && !tp.done) { tp.done = true; tp.completedAt = data.date; }
    }
    closeModal(); commit();
  });
}

/* ---------- forms: Goal / Habit / Note ---------- */
function goalForm(goal) {
  const isNew = !goal;
  goal = goal || { title: "", description: "", horizon: "month", deadline: "", milestones: [] };
  const mileText = (goal.milestones || []).map((m) => m.text).join("\n");
  openModal(modalShell(isNew ? "New goal" : "Edit goal", "goalForm",
    field("Goal title *", '<input id="f_title" required value="' + esc(goal.title) + '" placeholder="e.g. Score well in Maths this term">') +
    field("Description (optional)", '<textarea id="f_desc" rows="2">' + esc(goal.description || "") + "</textarea>") +
    '<div class="field-row">' +
    field("Horizon", '<select id="f_horizon">' + ["life", "year", "month", "week", "day"].map((h) => '<option value="' + h + '"' + (h === goal.horizon ? " selected" : "") + ">" + capitalise(h) + "</option>").join("") + "</select>") +
    field("Deadline", '<input type="date" id="f_deadline" value="' + esc(goal.deadline || "") + '">') + "</div>" +
    field("Milestones — break it into small actions, one per line", '<textarea id="f_milestones" rows="5" placeholder="Finish chapter 1&#10;Practice 20 questions daily&#10;Give 2 mock tests">' + esc(mileText) + "</textarea>"),
    isNew ? "Add goal" : "Save changes"));
  document.getElementById("goalForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const existingByText = {};
    (goal.milestones || []).forEach((m) => { existingByText[m.text] = m; });
    const milestones = val("f_milestones").split("\n").map((x) => x.trim()).filter(Boolean).map((text) =>
      existingByText[text] ? { id: existingByText[text].id, text, done: existingByText[text].done } : { id: uid(), text, done: false });
    const data = { title: val("f_title"), description: val("f_desc"), horizon: val("f_horizon"), deadline: val("f_deadline"), milestones };
    if (isNew) state.goals.push(Object.assign({ id: uid(), createdAt: todayISO() }, data));
    else Object.assign(byId(state.goals, goal.id), data);
    closeModal(); commit();
  });
}
function habitForm(habit) {
  const isNew = !habit;
  habit = habit || { name: "", colour: COLOURS[state.habits.length % COLOURS.length] };
  openModal(modalShell(isNew ? "New habit" : "Edit habit", "habitForm",
    field("Habit name *", '<input id="f_name" required value="' + esc(habit.name) + '" placeholder="e.g. Exercise in the morning">') +
    field("Colour", '<input type="color" id="f_colour" value="' + esc(habit.colour || "#4f46e5") + '" style="height:44px;padding:4px;width:100%">'),
    isNew ? "Add habit" : "Save changes"));
  document.getElementById("habitForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const data = { name: val("f_name"), colour: val("f_colour") };
    if (isNew) state.habits.push(Object.assign({ id: uid(), createdAt: todayISO(), checks: {} }, data));
    else Object.assign(byId(state.habits, habit.id), data);
    closeModal(); commit();
  });
}
function noteForm(note) {
  const isNew = !note;
  note = note || { title: "", body: "", date: state.ui.selectedDate, tags: [], pinned: false };
  openModal(modalShell(isNew ? "New note" : "Edit note", "noteForm",
    field("Title *", '<input id="f_title" required value="' + esc(note.title) + '">') +
    '<div class="field-row">' +
    field("Date", '<input type="date" id="f_date" value="' + esc(note.date || todayISO()) + '">') +
    field("Tags (comma separated)", '<input id="f_tags" value="' + esc((note.tags || []).join(", ")) + '" placeholder="study, ideas">') + "</div>" +
    field("Note", '<textarea id="f_body" rows="8">' + esc(note.body || "") + "</textarea>") +
    '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="f_pinned" ' + (note.pinned ? "checked" : "") + "> Pin this note</label>",
    isNew ? "Save note" : "Save changes"));
  document.getElementById("noteForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const data = {
      title: val("f_title"), body: val("f_body"), date: val("f_date"),
      tags: val("f_tags").split(",").map((x) => x.trim()).filter(Boolean),
      pinned: document.getElementById("f_pinned").checked,
    };
    if (isNew) state.notes.push(Object.assign({ id: uid(), createdAt: todayISO() }, data));
    else Object.assign(byId(state.notes, note.id), data);
    closeModal(); commit();
  });
}

/* ---------- backup ---------- */
function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "personal-planner-backup-" + todayISO() + ".json";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.tasks)) throw new Error("bad file");
      if (!confirm("Import this backup? It will REPLACE all current data in this browser. Export a backup of current data first if unsure.")) return;
      const base = emptyState();
      for (const k of Object.keys(base)) if (parsed[k] === undefined) parsed[k] = base[k];
      parsed.ui = Object.assign(defaultUI(), parsed.ui || {});
      state = parsed;
      closeModal(); commit();
      alert("Backup imported successfully.");
    } catch (e) {
      alert("That file does not look like a Personal Planner backup. Nothing was changed.");
    }
  };
  reader.readAsText(file);
}

/* ---------- actions (event delegation) ---------- */
function shiftCalendar(dir) {
  const mode = state.ui.calMode;
  const cur = parseISO(state.ui.calCursor);
  if (mode === "year") cur.setFullYear(cur.getFullYear() + dir);
  else if (mode === "month") { cur.setDate(1); cur.setMonth(cur.getMonth() + dir); }
  else if (mode === "week") cur.setDate(cur.getDate() + dir * 7);
  else cur.setDate(cur.getDate() + dir);
  state.ui.calCursor = toISO(cur);
  if (mode === "day") state.ui.selectedDate = state.ui.calCursor;
}
function handleAction(action, el) {
  const t = todayISO();
  switch (action) {
    case "nav": state.ui.view = el.dataset.view; commit(); window.scrollTo({ top: 0 }); break;
    case "close-modal": closeModal(); break;
    case "add-task": taskForm(null); break;
    case "edit-task": taskForm(byId(state.tasks, el.dataset.taskId)); break;
    case "delete-task": {
      const x = byId(state.tasks, el.dataset.taskId);
      const occDate = el.dataset.date || "";
      if (x && x.repeat && x.repeat.type !== "none" && occDate) {
        const choice = confirm("This task repeats. Delete ONLY this day (" + fmtDayShort(occDate) + ")?\n\nOK = only this day   ·   Cancel = delete the whole repeating task");
        if (choice) { setOccField(x.id, "tasks", occDate, { _skip: true, done: true }); commit(); break; }
        if (confirm("Delete the whole repeating task \"" + x.title + "\" and all its occurrences?")) { state.tasks = state.tasks.filter((y) => y.id !== x.id); commit(); }
      } else if (x && confirm("Delete task \"" + x.title + "\"?")) { state.tasks = state.tasks.filter((y) => y.id !== x.id); commit(); }
      break;
    }
    case "delete-subtask": {
      const task = byId(state.tasks, el.dataset.taskId);
      if (task && task.subtasks) { task.subtasks = task.subtasks.filter((s) => s.id !== el.dataset.subId); commit(); }
      break;
    }
    case "move-task-today": {
      const task = byId(state.tasks, el.dataset.taskId);
      const occDate = el.dataset.date || "";
      if (!task) break;
      if (task.repeat && task.repeat.type !== "none" && occDate && occDate !== task.date) {
        // cannot move a mid-series occurrence easily — complete the past occurrence and add a fresh one today
        setOccField(task.id, "tasks", occDate, { done: true });
        const copy = JSON.parse(JSON.stringify(task));
        copy.id = uid(); copy.date = t; copy.time = task.time || ""; copy.done = false; delete copy.occ; delete copy.repeat;
        copy.title = (task.title || "") + " (moved)";
        state.tasks.push(copy);
      } else {
        task.date = t;
      }
      commit();
      break;
    }
    case "add-subtask": {
      const card = el.closest(".task-card");
      const input = card ? card.querySelector(".subtask-input") : null;
      const text = input ? input.value.trim() : "";
      const task = byId(state.tasks, el.dataset.taskId);
      if (task && text) { task.subtasks = task.subtasks || []; task.subtasks.push({ id: uid(), text, done: false }); commit(); }
      break;
    }
    case "add-task-for-goal": {
      const gid = el.dataset.goalId;
      taskForm(null);
      const sel = document.getElementById("f_goal");
      if (sel) sel.value = gid;
      break;
    }
    case "add-subject": subjectForm(null); break;
    case "edit-subject": subjectForm(byId(state.subjects, el.dataset.subjectId)); break;
    case "delete-subject": {
      const s = byId(state.subjects, el.dataset.subjectId);
      if (s && confirm("Delete subject \"" + s.name + "\"? Its topics and sessions will also be deleted.")) {
        state.subjects = state.subjects.filter((y) => y.id !== s.id);
        state.topics = state.topics.filter((y) => y.subjectId !== s.id);
        state.studySessions = state.studySessions.filter((y) => y.subjectId !== s.id);
        commit();
      }
      break;
    }
    case "add-topic": topicForm(null, null); break;
    case "add-topic-for": topicForm(null, el.dataset.subjectId); break;
    case "edit-topic": topicForm(byId(state.topics, el.dataset.topicId), null); break;
    case "delete-topic": {
      const tp = byId(state.topics, el.dataset.topicId);
      if (tp && confirm("Delete topic \"" + tp.title + "\"?")) {
        state.topics = state.topics.filter((y) => y.id !== tp.id);
        state.studySessions.forEach((s) => { if (s.topicId === tp.id) s.topicId = ""; });
        commit();
      }
      break;
    }
    case "add-session": sessionForm(null, null); break;
    case "add-session-for": sessionForm(null, el.dataset.subjectId); break;
    case "edit-session": sessionForm(byId(state.studySessions, el.dataset.sessionId), null); break;
    case "delete-session": {
      const s = byId(state.studySessions, el.dataset.sessionId);
      const occDate = el.dataset.date || "";
      if (s && s.repeat && s.repeat.type !== "none" && occDate) {
        const choice = confirm("This study session repeats. Remove ONLY " + fmtDayShort(occDate) + "?\n\nOK = only this day   ·   Cancel = delete the whole series");
        if (choice) { setOccField(s.id, "studySessions", occDate, { _skip: true }); commit(); break; }
        if (confirm("Delete the whole repeating study session series?")) { state.studySessions = state.studySessions.filter((y) => y.id !== s.id); commit(); }
      } else if (s && confirm("Delete this study session?")) { state.studySessions = state.studySessions.filter((y) => y.id !== s.id); commit(); }
      break;
    }
    case "add-goal": goalForm(null); break;
    case "edit-goal": goalForm(byId(state.goals, el.dataset.goalId)); break;
    case "delete-goal": {
      const g = byId(state.goals, el.dataset.goalId);
      if (g && confirm("Delete goal \"" + g.title + "\"? Linked tasks will stay, just unlinked.")) {
        state.goals = state.goals.filter((y) => y.id !== g.id);
        state.tasks.forEach((x) => { if (x.goalId === g.id) x.goalId = ""; });
        commit();
      }
      break;
    }
    case "add-habit": habitForm(null); break;
    case "edit-habit": habitForm(byId(state.habits, el.dataset.habitId)); break;
    case "delete-habit": {
      const h = byId(state.habits, el.dataset.habitId);
      if (h && confirm("Delete habit \"" + h.name + "\" and its history?")) { state.habits = state.habits.filter((y) => y.id !== h.id); commit(); }
      break;
    }
    case "toggle-habit": {
      const h = byId(state.habits, el.dataset.habitId);
      const date = el.dataset.date || t;
      if (h) { h.checks = h.checks || {}; if (h.checks[date]) delete h.checks[date]; else h.checks[date] = true; commit(); }
      break;
    }
    case "add-note": noteForm(null); break;
    case "edit-note": noteForm(byId(state.notes, el.dataset.noteId)); break;
    case "pin-note": {
      const n = byId(state.notes, el.dataset.noteId);
      if (n) { n.pinned = !n.pinned; commit(); }
      break;
    }
    case "delete-note": {
      const n = byId(state.notes, el.dataset.noteId);
      if (n && confirm("Delete note \"" + n.title + "\"?")) { state.notes = state.notes.filter((y) => y.id !== n.id); commit(); }
      break;
    }
    case "week-prev": state.ui.weekCursor = addDaysISO(mondayOf(state.ui.weekCursor || t), -7); commit(); break;
    case "week-next": state.ui.weekCursor = addDaysISO(mondayOf(state.ui.weekCursor || t), 7); commit(); break;
    case "week-this": state.ui.weekCursor = mondayOf(t); commit(); break;
    case "week-open-day": state.ui.selectedDate = el.dataset.date; state.ui.view = "planner"; commit(); break;
    case "week-add-task": state.ui.selectedDate = el.dataset.date; taskForm(null); break;
    case "week-add-session": state.ui.selectedDate = el.dataset.date; sessionForm(null, null); break;
    case "planner-prev": state.ui.selectedDate = addDaysISO(state.ui.selectedDate, -1); commit(); break;
    case "planner-next": state.ui.selectedDate = addDaysISO(state.ui.selectedDate, 1); commit(); break;
    case "planner-today": state.ui.selectedDate = t; state.ui.calCursor = t.slice(0, 8) + "01"; commit(); break;
    case "select-date":
      state.ui.selectedDate = el.dataset.date;
      state.ui.calCursor = el.dataset.date.slice(0, 8) + "01";
      commit(); break;
    case "cal-mode": state.ui.calMode = el.dataset.mode; state.ui.calCursor = state.ui.selectedDate; commit(); break;
    case "cal-prev": shiftCalendar(-1); commit(); break;
    case "cal-next": shiftCalendar(1); commit(); break;
    case "cal-today": state.ui.calCursor = t; state.ui.selectedDate = t; commit(); break;
    case "cal-goto-month": state.ui.calCursor = el.dataset.month + "-01"; state.ui.selectedDate = el.dataset.month + "-01"; state.ui.calMode = "month"; commit(); break;
    case "export-data": exportData(); break;
    case "install-app": installApp(); break;
    case "clear-all":
      if (confirm("Delete ALL your planner data in this browser? This cannot be undone. Consider exporting a backup first.") &&
          confirm("Are you sure? Click OK to permanently delete everything.")) {
        state = emptyState(); closeModal(); commit(); alert("All data deleted.");
      }
      break;
  }
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (el) handleAction(el.dataset.action, el);
});
document.addEventListener("change", (e) => {
  const el = e.target.closest("[data-action-change]");
  if (!el) return;
  const act = el.dataset.actionChange;
  if (act === "toggle-task") {
    const task = byId(state.tasks, el.dataset.taskId);
    const occDate = el.dataset.date || "";
    if (el.checked) funConfetti();
    if (task && occDate && task.repeat && task.repeat.type !== "none") { setOccField(task.id, "tasks", occDate, { done: el.checked }); commit(); }
    else if (task) { task.done = el.checked; commit(); }
  } else if (act === "toggle-subtask") {
    const task = byId(state.tasks, el.dataset.taskId);
    const sub = task && task.subtasks.find((s) => s.id === el.dataset.subId);
    if (sub) { sub.done = el.checked; commit(); }
  } else if (act === "toggle-session") {
    const s = byId(state.studySessions, el.dataset.sessionId);
    const occDate = el.dataset.date || "";
    if (s && occDate && s.repeat && s.repeat.type !== "none") { setOccField(s.id, "studySessions", occDate, { status: el.checked ? "done" : "planned" }); commit(); }
    else if (s) { s.status = el.checked ? "done" : "planned"; commit(); }
  } else if (act === "toggle-topic") {
    const tp = byId(state.topics, el.dataset.topicId);
    if (tp) { tp.done = el.checked; tp.completedAt = el.checked ? todayISO() : undefined; commit(); }
  } else if (act === "toggle-milestone") {
    const g = byId(state.goals, el.dataset.goalId);
    const m = g && g.milestones.find((x) => x.id === el.dataset.milestoneId);
    if (m) { if (el.checked) funConfetti(); m.done = el.checked; commit(); }
  }
});
document.getElementById("plannerDateInput").addEventListener("change", (e) => {
  if (e.target.value) { state.ui.selectedDate = e.target.value; commit(); }
});
document.getElementById("taskSearch").addEventListener("input", (e) => { state.ui.taskSearch = e.target.value; save(); renderTasks(); });
document.getElementById("taskFilter").addEventListener("change", (e) => { state.ui.taskFilter = e.target.value; save(); renderTasks(); });
document.getElementById("noteSearch").addEventListener("input", (e) => { state.ui.noteSearch = e.target.value; save(); renderNotes(); });
document.getElementById("quickTaskForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = document.getElementById("quickTaskTitle").value.trim();
  if (!title) return;
  state.tasks.push({
    id: uid(), title, date: state.ui.selectedDate, time: document.getElementById("quickTaskTime").value || "",
    priority: "medium", category: "General", notes: "", done: false, goalId: "", subjectId: "", subtasks: [],
  });
  document.getElementById("quickTaskTitle").value = "";
  document.getElementById("quickTaskTime").value = "";
  commit();
});
document.getElementById("importFile").addEventListener("change", (e) => {
  if (e.target.files && e.target.files[0]) importData(e.target.files[0]);
  e.target.value = "";
});

/* ---------- PWA: install prompt + service worker ---------- */
let deferredInstallPrompt = null;
const installBtn = document.getElementById("installBtn");
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (installBtn) installBtn.classList.remove("hidden");
});
window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  if (installBtn) installBtn.classList.add("hidden");
});
async function installApp() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    try { await deferredInstallPrompt.userChoice; } catch (e) { /* dismissed */ }
    deferredInstallPrompt = null;
    if (installBtn) installBtn.classList.add("hidden");
    return;
  }
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
  if (isStandalone) { alert("Personal Planner is already installed on this device."); return; }
  alert(isIOS
    ? "To add to your home screen on iPhone/iPad:\n\n1. Tap the Share button in Safari\n2. Choose \"Add to Home Screen\"\n3. Tap \"Add\""
    : "To install this app:\n\n• Chrome/Edge: use the Install icon in the address bar or the browser menu → \"Install app\"\n• Firefox: use the menu → \"Add to Home Screen\" (if shown)\n\nYou need to open this page over http://localhost or https (PWAs do not install from file://).");
}
if ("serviceWorker" in navigator) {
  // Auto-update: when a new worker replaces an existing one, reload once so
  // the page is never stuck on a stale cached version. (First visit has no
  // controller yet, so skip the reload then.)
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading || !hadController) return;
    reloading = true;
    location.reload();
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("../sw.js").then((reg) => {
      if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) {
            w.postMessage({ type: "SKIP_WAITING" });
          }
        });
      });
    }).catch((err) => console.warn("Service worker registration failed:", err));
  });
}

/* ---------- init ---------- */
state = loadState();
if (!state) { state = emptyState(); save(); }
// restore filter widgets from saved ui
document.getElementById("taskFilter").value = state.ui.taskFilter || "all";
document.getElementById("taskSearch").value = state.ui.taskSearch || "";
document.getElementById("noteSearch").value = state.ui.noteSearch || "";
renderAll();
