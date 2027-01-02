/* ENAMED 2027 — Mobile PWA (Editorial design-v2, read-only) */
const state = {
  data: null,
  today: "",
  currentWeekNum: 1,
  selectedWeekNum: 1,
  activeTab: "week",
  searchQuery: "",
  speed: Number(localStorage.getItem("enamed_spd") || "1"),
};

const $ = (id) => document.getElementById(id);
const CHECK_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
const MONTHS_PT = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function localTodayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fmtDateBR(iso) { if (!iso) return ""; const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; }
function fmtDateShort(iso) { if (!iso) return ""; const [, m, d] = iso.split("-"); return `${d}/${m}`; }
function fmtDateLong(iso) {
  if (!iso) return "";
  const [, m, d] = iso.split("-");
  return `${Number(d)} de ${MONTHS_PT[Number(m) - 1]}`;
}
function fmtRangeLong(startIso, endIso) {
  if (!startIso) return "";
  if (startIso === endIso) return `${fmtDateLong(startIso)} de ${startIso.slice(0, 4)}`;
  const [, sm, sd] = startIso.split("-");
  const [ey, em, ed] = endIso.split("-");
  if (sm === em) return `${Number(sd)} a ${Number(ed)} de ${MONTHS_PT[Number(sm) - 1]} de ${ey}`;
  return `${Number(sd)} de ${MONTHS_PT[Number(sm) - 1]} a ${Number(ed)} de ${MONTHS_PT[Number(em) - 1]}`;
}
function fmtHours(sec) { return (sec / 3600).toFixed(1).replace(".", ","); }
function fmtDurHM(sec) {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r === 0 ? `${h}h` : `${h}h ${String(r).padStart(2, "0")}m`;
}
function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.add("hidden"), 2400);
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const isDark = theme === "dark";
  $("themeIconMoon").classList.toggle("hidden", !isDark);
  $("themeIconSun").classList.toggle("hidden", isDark);
  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.content = isDark ? "#0f0f11" : "#fafaf9";
}

function getEffectiveDate(lesson) {
  return (state.data.progress.rescheduled && state.data.progress.rescheduled[lesson.id]) || lesson.data;
}
function getProg(lid) {
  return (state.data.progress.items && state.data.progress.items[lid]) || { watched: false, watched_pct: 0 };
}
function computeCurrentWeekNum() {
  const today = state.today, weeks = state.data.weeks;
  if (today <= weeks[0].start_date) return weeks[0].week;
  if (today >= weeks[weeks.length - 1].end_date) return weeks[weeks.length - 1].week;
  for (const w of weeks) if (today >= w.start_date && today <= w.end_date) return w.week;
  for (const w of weeks) if (w.start_date >= today) return w.week;
  return 1;
}
function remainingStudyDays() {
  let c = 0;
  for (const d of state.data.days) if (d.date >= state.today) c++;
  return Math.max(1, c);
}
function getLessonsForDate(dateIso) {
  const out = [];
  for (const lid in state.data.lessons) {
    const l = state.data.lessons[lid];
    if (getEffectiveDate(l) === dateIso) out.push(l);
  }
  out.sort((a, b) => a.data.localeCompare(b.data) || a.prioridade_pasta - b.prioridade_pasta || a.parte_ordem - b.parte_ordem);
  return out;
}
function getOverdueLessons() {
  const today = state.today, out = [];
  for (const lid in state.data.lessons) {
    const l = state.data.lessons[lid];
    const eff = getEffectiveDate(l);
    if (eff < today && !getProg(lid).watched) out.push({ lesson: l, effDate: eff });
  }
  out.sort((a, b) => a.effDate.localeCompare(b.effDate) || a.lesson.prioridade_pasta - b.lesson.prioridade_pasta);
  return out;
}

function renderKPIs() {
  const all = Object.values(state.data.lessons);
  const spd = state.speed || 1;
  let done = 0, doneSec = 0, totalSec = 0;
  for (const l of all) {
    totalSec += l.duration_sec;
    if (getProg(l.id).watched) { done++; doneSec += l.duration_sec; }
  }
  const pct = all.length ? (done / all.length) * 100 : 0;
  const remSec = Math.max(0, totalSec - doneSec);
  const remDays = remainingStudyDays();
  const dailyH = (remSec / 3600) / remDays / spd;

  $("kpiDone").textContent = done;
  $("kpiTotal").textContent = all.length;
  $("kpiBar").style.width = `${pct.toFixed(1)}%`;
  $("kpiPct").textContent = `${Math.round(pct)}%`;
  $("kpiHoursDone").textContent = fmtHours(doneSec);
  $("kpiHoursTotal").textContent = fmtHours(totalSec);
  $("kpiDaily").textContent = `${dailyH.toFixed(2).replace(".", ",")} h/dia`;
  $("kpiDaysRem").textContent = `(${remDays}d)`;

  const sk = (state.data.progress && state.data.progress.streak) || { current_streak: 0, best_streak: 0, heatmap: [] };
  $("kpiStreak").textContent = sk.current_streak || 0;
  $("kpiBest").textContent = `Rec. ${sk.best_streak || 0}d`;
  const hm = $("streakHeatmap");
  hm.innerHTML = "";
  for (const c of (sk.heatmap || [])) {
    const el = document.createElement("span");
    const lvl = c.count >= 4 ? "lvl3" : c.count >= 2 ? "lvl2" : c.count >= 1 ? "lvl1" : "";
    el.className = `hm-cell ${c.is_sunday ? "sunday" : lvl} ${c.is_today ? "today" : ""}`;
    hm.appendChild(el);
  }

  const upd = state.data.updated_at ? state.data.updated_at.replace("T", " ").slice(0, 16) : "";
  if (upd) {
    const [dPart, tPart] = upd.split(" ");
    $("syncLabel").textContent = `Atualizado ${fmtDateShort(dPart)} às ${tPart}`;
  } else {
    $("syncLabel").textContent = "Acompanhe seu progresso";
  }
}

function buildLessonRow(lesson, showDate = false, isOverdue = false) {
  const prog = getProg(lesson.id);
  const pct = prog.watched ? 100 : (prog.watched_pct || 0);
  const inProg = !prog.watched && pct >= 2;
  const partLabel = lesson.total_partes_pasta > 1 ? ` (Parte ${lesson.parte_ordem}/${lesson.total_partes_pasta})` : "";

  const metaParts = [
    escapeHtml(lesson.titulo + partLabel),
    escapeHtml(lesson.subespecialidade),
    fmtDurHM(lesson.duration_sec / state.speed),
  ];
  if (showDate) metaParts.push(fmtDateShort(getEffectiveDate(lesson)));

  let flagHtml = "";
  if (lesson.dna_tier === "top20") {
    flagHtml = ` · <span class="lesson-flag">Top 20</span>`;
  } else if (lesson.dna_tier === "alta") {
    flagHtml = ` · <span class="lesson-flag high">Alta incidência</span>`;
  }
  if (lesson.is_fallback_ar) {
    flagHtml += ` · <span class="lesson-flag warn">Aula resumo</span>`;
  }

  const slideAlertHtml = lesson.missing_full_slide
    ? `<span class="slide-alert-tag">Sem slide completo</span>`
    : "";

  const el = document.createElement("div");
  el.className = "lesson-row" + (prog.watched ? " watched" : inProg ? " in-progress" : "") + (isOverdue ? " overdue-item" : "");
  el.innerHTML = `
    <span class="status-dot" aria-hidden="true">${prog.watched ? CHECK_SVG : ""}</span>
    <div class="lesson-info">
      <div class="lesson-tema">${escapeHtml(lesson.tema)}${slideAlertHtml}</div>
      <div class="lesson-subline">${metaParts.join(" · ")}${flagHtml}</div>
      ${inProg ? `<div class="mini-bar"><div class="mini-fill" style="width:${Math.min(100, pct)}%"></div></div>` : ""}
    </div>
  `;
  return el;
}

function renderWeek() {
  const weeks = state.data.weeks;
  const w = weeks.find((x) => x.week === state.selectedWeekNum) || weeks[0];
  $("weekNavTitle").textContent = `Semana ${w.week}`;
  $("weekNavDates").textContent = fmtRangeLong(w.start_date, w.end_date);
  $("prevWeekBtn").disabled = w.week <= 1;
  $("nextWeekBtn").disabled = w.week >= weeks.length;

  const box = $("weekDays");
  box.innerHTML = "";
  const dayMap = {};
  for (const d of state.data.days) dayMap[d.date] = d;

  for (const dStr of w.days) {
    const info = dayMap[dStr] || { weekday: dStr };
    const lessons = getLessonsForDate(dStr);
    const totSec = lessons.reduce((acc, l) => acc + l.duration_sec, 0);
    const done = lessons.filter((l) => getProg(l.id).watched).length;
    const isToday = dStr === state.today;

    const section = document.createElement("section");
    section.className = "day-section" + (isToday ? " today" : "");
    section.innerHTML = `
      <div class="day-head">
        <h3 class="day-title">${escapeHtml(info.weekday)}, ${fmtDateLong(dStr)} ${isToday ? '<span class="today-pill">Hoje</span>' : ""}</h3>
        <span class="day-meta">${fmtDurHM(totSec / state.speed)} · ${done}/${lessons.length}</span>
      </div>
      <div class="day-card">
        <div class="lesson-list"></div>
      </div>
    `;
    const list = section.querySelector(".lesson-list");
    if (!lessons.length) {
      list.innerHTML = `<div class="empty-card">Nenhuma aula agendada para este dia.</div>`;
    } else {
      for (const l of lessons) list.appendChild(buildLessonRow(l, false, dStr < state.today && !getProg(l.id).watched));
    }
    box.appendChild(section);
  }
}

function renderWeeksList() {
  const rotVal = $("filterRotation").value;
  const stVal = $("filterStatus").value;
  const box = $("weeksList");
  box.innerHTML = "";

  for (const w of state.data.weeks) {
    if (rotVal && !(w.months || []).includes(Number(rotVal))) continue;
    const wLessons = [];
    for (const dStr of w.days) for (const l of getLessonsForDate(dStr)) wLessons.push(l);
    const total = wLessons.length;
    const done = wLessons.filter((l) => getProg(l.id).watched).length;
    const pct = total ? (done / total) * 100 : 0;
    const isCurrent = w.week === state.currentWeekNum;
    const isDone = total > 0 && done === total;
    const isPast = w.end_date < state.today;

    if (stVal === "current" && !isCurrent) continue;
    if (stVal === "past" && !isPast) continue;
    if (stVal === "future" && (isPast || isCurrent)) continue;
    if (stVal === "done" && !isDone) continue;
    if (stVal === "pending" && isDone) continue;

    const stCls = isDone ? "done" : isCurrent ? "current" : isPast ? "past" : "future";
    const stTxt = isDone ? "Concluída" : isCurrent ? "Atual" : isPast ? "Passada" : "Futura";
    const totSec = wLessons.reduce((a, l) => a + l.duration_sec, 0);

    const card = document.createElement("div");
    card.className = "week-card" + (isCurrent ? " current" : "");
    card.innerHTML = `
      <div class="wc-top">
        <span class="wc-num">Semana ${w.week}</span>
        <span class="wc-badge ${stCls}">${stTxt}</span>
      </div>
      <div class="wc-dates">${fmtDateBR(w.start_date)} – ${fmtDateBR(w.end_date)}</div>
      <div class="wc-rot">${escapeHtml(w.rodizio_label || "")}</div>
      <div class="progress-track"><div class="progress-fill" style="width:${pct.toFixed(0)}%"></div></div>
      <div class="wc-foot">
        <span>${done}/${total} aulas (${Math.round(pct)}%)</span>
        <span>${fmtDurHM(totSec / state.speed)}</span>
      </div>
    `;
    card.addEventListener("click", () => {
      state.selectedWeekNum = w.week;
      switchTab("week");
      renderWeek();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    box.appendChild(card);
  }
}

function renderOverdue() {
  const list = getOverdueLessons();
  const badge = $("overdueBadge");
  badge.textContent = list.length > 99 ? "99+" : String(list.length);
  badge.classList.toggle("hidden", list.length === 0);

  const totSec = list.reduce((a, x) => a + x.lesson.duration_sec, 0);
  $("overdueSummary").textContent = list.length
    ? `${list.length} ${list.length === 1 ? "aula atrasada" : "aulas atrasadas"} · ${fmtHours(totSec / state.speed)} h em ${state.speed}x`
    : "Nenhuma aula atrasada.";

  const box = $("overdueList");
  box.innerHTML = "";
  if (!list.length) {
    box.innerHTML = `<div class="empty-card">Você está em dia com o cronograma.</div>`;
    return;
  }
  for (const { lesson } of list) box.appendChild(buildLessonRow(lesson, true, true));
}

function renderSearch() {
  const q = state.searchQuery.trim().toLowerCase();
  const box = $("searchResults");
  box.innerHTML = "";
  if (!q) return;
  const hits = Object.values(state.data.lessons).filter((l) =>
    `${l.tema} ${l.titulo} ${l.especialidade} ${l.subespecialidade} ${l.rodizio_nome}`.toLowerCase().includes(q)
  );
  $("searchCount").textContent = `${hits.length} resultado(s) para "${state.searchQuery}"`;
  if (!hits.length) {
    box.innerHTML = `<div class="empty-card">Nenhuma aula encontrada.</div>`;
    return;
  }
  for (const l of hits.slice(0, 100)) {
    box.appendChild(buildLessonRow(l, true, getEffectiveDate(l) < state.today && !getProg(l.id).watched));
  }
}

function switchTab(name) {
  state.activeTab = name;
  document.querySelectorAll(".bnav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  const searching = state.searchQuery.trim().length > 0;
  $("view-search").classList.toggle("hidden", !searching);
  $("view-week").classList.toggle("hidden", searching || name !== "week");
  $("view-weeks").classList.toggle("hidden", searching || name !== "weeks");
  $("view-overdue").classList.toggle("hidden", searching || name !== "overdue");
}

function populateFilters() {
  const sel = $("filterRotation");
  sel.innerHTML = `<option value="">Todos os rodízios</option>`;
  const rots = (state.data.meta && state.data.meta.rodizios) || {};
  for (const m of Object.keys(rots).sort((a, b) => Number(a) - Number(b))) {
    const o = document.createElement("option");
    o.value = m;
    o.textContent = `${rots[m].mes} — ${rots[m].curto}`;
    sel.appendChild(o);
  }
}

function renderAll() {
  renderKPIs();
  renderWeek();
  renderWeeksList();
  renderOverdue();
  if (state.searchQuery.trim()) renderSearch();
  switchTab(state.activeTab);
}

async function fetchData(showFeedback = false) {
  const rbtn = $("refreshBtn");
  rbtn.classList.add("spinning");
  try {
    const res = await fetch(`./data.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    state.data = json;
    localStorage.setItem("enamed_cached_data", JSON.stringify(json));
    if (!localStorage.getItem("enamed_spd") && json.meta && json.meta.playback_rate) {
      state.speed = Number(json.meta.playback_rate);
      $("speedSelect").value = String(state.speed);
    }
    $("offlineBanner").classList.add("hidden");
    state.today = localTodayIso();
    state.currentWeekNum = computeCurrentWeekNum();
    if (!state._initialized) {
      state.selectedWeekNum = state.currentWeekNum;
      populateFilters();
      state._initialized = true;
    }
    renderAll();
    if (showFeedback) showToast("Progresso atualizado");
  } catch {
    const cached = localStorage.getItem("enamed_cached_data");
    if (cached && !state.data) {
      state.data = JSON.parse(cached);
      state.today = localTodayIso();
      state.currentWeekNum = computeCurrentWeekNum();
      state.selectedWeekNum = state.currentWeekNum;
      populateFilters();
      state._initialized = true;
      renderAll();
    }
    $("offlineBanner").classList.remove("hidden");
    if (showFeedback) showToast("Sem conexão — dados locais exibidos");
  } finally {
    setTimeout(() => rbtn.classList.remove("spinning"), 300);
  }
}

function bindEvents() {
  const savedTheme = localStorage.getItem("enamed_theme") || "dark";
  applyTheme(savedTheme);
  $("speedSelect").value = String(state.speed);

  $("themeBtn").addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    localStorage.setItem("enamed_theme", next);
  });

  $("refreshBtn").addEventListener("click", () => fetchData(true));
  $("searchToggleBtn").addEventListener("click", () => {
    const bar = $("searchBar");
    const open = bar.classList.toggle("hidden") === false;
    if (open) $("searchInput").focus();
    else { state.searchQuery = ""; $("searchInput").value = ""; switchTab(state.activeTab); }
  });
  $("searchInput").addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    if (state.searchQuery.trim()) renderSearch();
    switchTab(state.activeTab);
  });
  $("clearSearchBtn").addEventListener("click", () => {
    state.searchQuery = "";
    $("searchInput").value = "";
    $("searchBar").classList.add("hidden");
    switchTab(state.activeTab);
  });

  $("speedSelect").addEventListener("change", (e) => {
    state.speed = Number(e.target.value);
    localStorage.setItem("enamed_spd", String(state.speed));
    if (state.data) renderAll();
  });

  $("prevWeekBtn").addEventListener("click", () => {
    if (state.data && state.selectedWeekNum > 1) { state.selectedWeekNum--; renderWeek(); }
  });
  $("nextWeekBtn").addEventListener("click", () => {
    if (state.data && state.selectedWeekNum < state.data.weeks.length) { state.selectedWeekNum++; renderWeek(); }
  });
  $("todayBtn").addEventListener("click", () => {
    if (state.data) { state.selectedWeekNum = state.currentWeekNum; renderWeek(); }
  });

  $("filterRotation").addEventListener("change", () => state.data && renderWeeksList());
  $("filterStatus").addEventListener("change", () => state.data && renderWeeksList());

  document.querySelectorAll(".bnav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.searchQuery = "";
      $("searchInput").value = "";
      $("searchBar").classList.add("hidden");
      switchTab(btn.dataset.tab);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

bindEvents();
fetchData(false);
