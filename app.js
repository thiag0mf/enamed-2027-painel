/* ENAMED 2027 — Mobile PWA (Read-Only Progress Dashboard) */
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

function localTodayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function fmtDateBR(iso) { if (!iso) return ""; const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; }
function fmtDateShort(iso) { if (!iso) return ""; const [, m, d] = iso.split("-"); return `${d}/${m}`; }
function fmtHours(sec) { return (sec / 3600).toFixed(1).replace(".", ","); }
function fmtDurHM(sec) {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r === 0 ? `${h}h` : `${h}h${String(r).padStart(2, "0")}m`;
}
function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.add("hidden"), 2500);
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
  $("kpiPct").textContent = `${pct.toFixed(1).replace(".", ",")}% concluído`;
  $("kpiHoursDone").textContent = fmtHours(doneSec);
  $("kpiHoursTotal").textContent = fmtHours(totalSec);
  $("kpiHoursRem").textContent = `${fmtHours(remSec)}h restantes`;
  $("kpiDaily").textContent = dailyH.toFixed(2).replace(".", ",");
  $("kpiDaysRem").textContent = `${remDays} dias úteis · ${spd}x`;

  const sk = (state.data.progress && state.data.progress.streak) || { current_streak: 0, best_streak: 0, heatmap: [] };
  $("kpiStreak").textContent = sk.current_streak || 0;
  $("kpiBest").textContent = `Rec: ${sk.best_streak || 0}d`;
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
    $("syncLabel").textContent = `Sincronizado ${fmtDateShort(dPart)} às ${tPart}`;
  } else {
    $("syncLabel").textContent = "Acompanhe seu progresso";
  }
}

function buildLessonRow(lesson, showDate = false, isOverdue = false) {
  const prog = getProg(lesson.id);
  const pct = prog.watched ? Math.max(prog.watched_pct || 100, 90) : (prog.watched_pct || 0);
  const statusIco = prog.watched ? "✅" : pct > 0 ? "⏳" : "⬜";
  const partLabel = lesson.total_partes_pasta > 1 ? ` · Parte ${lesson.parte_ordem}/${lesson.total_partes_pasta}` : "";
  const arTag = lesson.is_fallback_ar ? `<span class="ar-pill">AR</span>` : "";
  const dnaTag = lesson.dna_tier === "top20"
    ? `<span class="dna-pill top20">🔥 Top 20</span>`
    : lesson.dna_tier === "alta"
    ? `<span class="dna-pill alta">⭐ Alta Inc.</span>`
    : "";
  let accTag = "";
  if ((prog.q_total || 0) > 0) {
    const qp = Number(prog.q_pct || 0);
    const qCls = qp >= 85 ? "acc-ok" : qp >= 70 ? "acc-warn" : "acc-bad";
    accTag = `<span class="acc-pill ${qCls}">🎯 ${Math.round(qp)}% (${prog.q_correct}/${prog.q_total})</span>`;
  }
  const dateTag = showDate ? `<span class="dur-pill">📅 ${fmtDateShort(getEffectiveDate(lesson))}</span>` : "";
  const pctTxt = prog.watched ? "Concluída" : pct > 0 ? `${Math.round(pct)}%` : "Pendente";

  const el = document.createElement("div");
  el.className = "lesson-row" + (prog.watched ? " watched" : "") + (isOverdue ? " overdue-item" : "");
  el.innerHTML = `
    <span class="st-ico">${statusIco}</span>
    <div class="lesson-info">
      <div class="lesson-tema">${escapeHtml(lesson.tema)}</div>
      <div class="lesson-sub">${escapeHtml(lesson.titulo)}${partLabel}</div>
      <div class="meta-row">
        <span class="spec-pill">${escapeHtml(lesson.subespecialidade)}</span>
        ${dnaTag}
        ${arTag}
        ${accTag}
        <span class="dur-pill">⏱ ${fmtDurHM(lesson.duration_sec / state.speed)}</span>
        ${dateTag}
        <span class="pct-pill">${pctTxt}</span>
      </div>
      ${pct > 0 ? `<div class="mini-bar"><div class="mini-fill" style="width:${Math.min(100, pct)}%"></div></div>` : ""}
    </div>
  `;
  return el;
}

function renderWeek() {
  const weeks = state.data.weeks;
  const w = weeks.find((x) => x.week === state.selectedWeekNum) || weeks[0];
  $("weekNavTitle").textContent = `Semana ${w.week} / ${weeks.length}`;
  $("weekNavDates").textContent = `${fmtDateShort(w.start_date)} → ${fmtDateShort(w.end_date)}`;
  $("prevWeekBtn").disabled = w.week <= 1;
  $("nextWeekBtn").disabled = w.week >= weeks.length;

  const box = $("weekDays");
  box.innerHTML = "";
  const dayMap = {};
  for (const d of state.data.days) dayMap[d.date] = d;

  for (const dStr of w.days) {
    const info = dayMap[dStr] || { weekday: dStr, rodizio_titulo: "" };
    const lessons = getLessonsForDate(dStr);
    const totSec = lessons.reduce((acc, l) => acc + l.duration_sec, 0);
    const done = lessons.filter((l) => getProg(l.id).watched).length;
    const isToday = dStr === state.today;
    const isDone = lessons.length > 0 && done === lessons.length;

    const card = document.createElement("article");
    card.className = "day-card" + (isToday ? " today" : "") + (isDone ? " done-day" : "");
    card.innerHTML = `
      <div class="day-hdr">
        <div class="day-title">${escapeHtml(info.weekday)} · ${fmtDateShort(dStr)} ${isToday ? '<span class="today-tag">HOJE</span>' : ""}</div>
        <div class="day-meta">${fmtDurHM(totSec / state.speed)} · ${done}/${lessons.length}</div>
      </div>
      ${info.rodizio_titulo ? `<div class="day-rot">${escapeHtml(info.rodizio_titulo)}</div>` : ""}
      <div class="day-lessons"></div>
    `;
    const list = card.querySelector(".day-lessons");
    if (!lessons.length) {
      list.innerHTML = `<div class="muted" style="font-size:12px;padding:6px 2px">Sem aulas agendadas neste dia.</div>`;
    } else {
      for (const l of lessons) list.appendChild(buildLessonRow(l, false, dStr < state.today && !getProg(l.id).watched));
    }
    box.appendChild(card);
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
    card.className = "week-card" + (isCurrent ? " current" : "") + (isDone ? " completed" : "");
    card.innerHTML = `
      <div class="wc-top">
        <span class="wc-num">Semana ${w.week}</span>
        <span class="wc-badge ${stCls}">${stTxt}</span>
      </div>
      <div class="wc-dates">${fmtDateBR(w.start_date)} → ${fmtDateBR(w.end_date)}</div>
      <div class="wc-rot">${escapeHtml(w.rodizio_label || "")}</div>
      <div class="progress-track"><div class="progress-fill" style="width:${pct.toFixed(0)}%"></div></div>
      <div class="wc-foot">
        <span>${done}/${total} aulas (${pct.toFixed(0)}%)</span>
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
  const sum = $("overdueSummary");
  sum.classList.toggle("has-items", list.length > 0);
  sum.textContent = list.length
    ? `${list.length} aula(s) atrasada(s) · ${fmtHours(totSec / state.speed)}h (${state.speed}x)`
    : "Nenhuma aula atrasada 🎉 Você está em dia!";

  const box = $("overdueList");
  box.innerHTML = "";
  if (!list.length) {
    box.innerHTML = `<div class="empty-card">Tudo em dia com o cronograma!</div>`;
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
    if (showFeedback) showToast("Progresso atualizado!");
  } catch (err) {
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
  document.documentElement.setAttribute("data-theme", savedTheme);
  $("themeBtn").textContent = savedTheme === "dark" ? "🌙" : "☀️";
  $("speedSelect").value = String(state.speed);

  $("themeBtn").addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    $("themeBtn").textContent = next === "dark" ? "🌙" : "☀️";
    localStorage.setItem("enamed_theme", next);
    const tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.content = next === "dark" ? "#0b1120" : "#f1f5f9";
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
