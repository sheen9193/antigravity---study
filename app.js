/* ===================================================
   UniSchedule — app.js
   대학생 과제 및 시험 일정 관리 프로그램
   =================================================== */

'use strict';

// ===================================================
// 1. 상수 & 유틸
// ===================================================

const STORAGE_KEY_SUBJECTS  = 'unischedule_subjects';
const STORAGE_KEY_SCHEDULES = 'unischedule_schedules';

const SUBJECT_COLORS = [
  { bg: 'linear-gradient(135deg,#6366f1,#8b5cf6)', dot: '#6366f1', emoji: '📘' },
  { bg: 'linear-gradient(135deg,#ef4444,#f97316)', dot: '#ef4444', emoji: '📕' },
  { bg: 'linear-gradient(135deg,#10b981,#06b6d4)', dot: '#10b981', emoji: '📗' },
  { bg: 'linear-gradient(135deg,#f59e0b,#eab308)', dot: '#f59e0b', emoji: '📙' },
  { bg: 'linear-gradient(135deg,#3b82f6,#6366f1)', dot: '#3b82f6', emoji: '📓' },
  { bg: 'linear-gradient(135deg,#ec4899,#8b5cf6)', dot: '#ec4899', emoji: '📒' },
  { bg: 'linear-gradient(135deg,#14b8a6,#22d3ee)', dot: '#14b8a6', emoji: '📔' },
  { bg: 'linear-gradient(135deg,#a855f7,#6366f1)', dot: '#a855f7', emoji: '📚' },
];

const TYPE_EMOJI = { '과제':'📝', '시험':'📚', '발표':'🎤', '퀴즈':'❓', '기타':'📌' };
const DAY_SHORT  = { '월요일':'월', '화요일':'화', '수요일':'수', '목요일':'목', '금요일':'금', '토요일':'토', '월·수':'월·수', '화·목':'화·목' };

/** 고유 ID 생성 */
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/** Date → YYYY-MM-DD */
function toISODate(date) {
  return date.toISOString().slice(0, 10);
}

/** YYYY-MM-DD → 'N년 N월 N일' (Excel 자동 날짜 변환 방지용) */
function formatDateKorean(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}


/** 날짜 파싱 */
function parseDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** 마감 상태 계산 */
function getDeadlineStatus(dateStr) {
  if (!dateStr) return null;
  const today   = new Date(); today.setHours(0, 0, 0, 0);
  const target  = parseDate(dateStr);
  const diffMs  = target - today;
  const diffDay = Math.round(diffMs / 86400000);

  if (diffDay < 0)  return { label: '마감 지남', cls: 'deadline-overdue', group: 'overdue', diff: diffDay };
  if (diffDay === 0) return { label: '오늘 마감', cls: 'deadline-today',   group: 'today',   diff: diffDay };
  if (diffDay === 1) return { label: '내일 마감', cls: 'deadline-tomorrow', group: 'tomorrow', diff: diffDay };
  if (diffDay <= 3) return { label: '마감 임박', cls: 'deadline-soon',    group: 'soon',    diff: diffDay };
  return { label: `D-${diffDay}`, cls: 'deadline-ok', group: 'ok', diff: diffDay };
}

/** 날짜 포맷 MM/DD (요일) */
function formatDate(dateStr, timeStr) {
  if (!dateStr) return '';
  const d   = parseDate(dateStr);
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const dow = days[d.getDay()];
  let result = `${m}/${day} (${dow})`;
  if (timeStr) result += ` ${timeStr}`;
  return result;
}

/** 텍스트 하이라이트 */
function highlight(text, keyword) {
  if (!keyword) return escHtml(text);
  const idx = text.toLowerCase().indexOf(keyword.toLowerCase());
  if (idx === -1) return escHtml(text);
  return escHtml(text.slice(0, idx))
    + `<mark class="highlight">${escHtml(text.slice(idx, idx + keyword.length))}</mark>`
    + escHtml(text.slice(idx + keyword.length));
}

function escHtml(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ===================================================
// 2. 데이터 레이어
// ===================================================

let subjects  = [];
let schedules = [];

function loadData() {
  try {
    subjects  = JSON.parse(localStorage.getItem(STORAGE_KEY_SUBJECTS))  || [];
    schedules = JSON.parse(localStorage.getItem(STORAGE_KEY_SCHEDULES)) || [];
  } catch {
    subjects  = [];
    schedules = [];
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY_SUBJECTS,  JSON.stringify(subjects));
  localStorage.setItem(STORAGE_KEY_SCHEDULES, JSON.stringify(schedules));
}

// ===== Subject CRUD =====
function addSubject(data) {
  const colorIdx = subjects.length % SUBJECT_COLORS.length;
  const s = {
    id: genId(),
    name: data.name.trim(),
    prof: (data.prof || '').trim(),
    day:  data.day  || '',
    time: (data.time || '').trim(),
    colorIdx,
    createdAt: Date.now()
  };
  subjects.push(s);
  saveData();
  return s;
}

function updateSubject(id, data) {
  const s = subjects.find(x => x.id === id);
  if (!s) return null;
  s.name = data.name.trim();
  s.prof = (data.prof || '').trim();
  s.day  = data.day  || '';
  s.time = (data.time || '').trim();
  saveData();
  return s;
}

function deleteSubject(id) {
  subjects  = subjects.filter(s => s.id !== id);
  schedules = schedules.filter(s => s.subjectId !== id);
  saveData();
}

function getSubjectById(id) { return subjects.find(s => s.id === id) || null; }
function getSubjectColor(s) { return SUBJECT_COLORS[s.colorIdx % SUBJECT_COLORS.length]; }

// ===== Schedule CRUD =====
function addSchedule(data) {
  const sc = {
    id:        genId(),
    subjectId: data.subjectId,
    type:      data.type,
    title:     data.title.trim(),
    date:      data.date,
    time:      data.time || '',
    priority:  data.priority || '보통',
    memo:      (data.memo || '').trim(),
    done:      false,
    createdAt: Date.now()
  };
  schedules.push(sc);
  saveData();
  return sc;
}

function updateSchedule(id, data) {
  const sc = schedules.find(x => x.id === id);
  if (!sc) return null;
  sc.subjectId = data.subjectId;
  sc.type      = data.type;
  sc.title     = data.title.trim();
  sc.date      = data.date;
  sc.time      = data.time || '';
  sc.priority  = data.priority || '보통';
  sc.memo      = (data.memo || '').trim();
  saveData();
  return sc;
}

function toggleSchedule(id) {
  const sc = schedules.find(x => x.id === id);
  if (!sc) return;
  sc.done = !sc.done;
  saveData();
}

function deleteSchedule(id) {
  schedules = schedules.filter(s => s.id !== id);
  saveData();
}

function getSortedSchedules(list) {
  return [...list].sort((a, b) => {
    // 미완료 → 완료 순
    if (a.done !== b.done) return a.done ? 1 : -1;
    // 날짜 오름차순
    if (a.date < b.date) return -1;
    if (a.date > b.date) return 1;
    // 시간 오름차순
    if ((a.time || '') < (b.time || '')) return -1;
    if ((a.time || '') > (b.time || '')) return 1;
    return 0;
  });
}

// ===================================================
// 3. UI 헬퍼
// ===================================================

/** 토스트 알림 */
function showToast(msg, type = 'success') {
  const icons = {
    success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>',
    danger:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    info:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
  };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `${icons[type] || icons.info}<span>${escHtml(msg)}</span>`;
  document.getElementById('toastContainer').appendChild(toast);
  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}

/** 모달 열기/닫기 */
function openModal(id) {
  document.getElementById('modalOverlay').classList.add('active');
  document.getElementById(id).classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeModal(id) {
  document.getElementById('modalOverlay').classList.remove('active');
  document.getElementById(id).classList.remove('active');
  document.body.style.overflow = '';
}

function closeAllModals() {
  document.querySelectorAll('.modal.active').forEach(m => m.classList.remove('active'));
  document.getElementById('modalOverlay').classList.remove('active');
  document.body.style.overflow = '';
}

/** 과목 선택 드롭다운 갱신 */
function refreshSubjectSelects() {
  const selects = [document.getElementById('schedSubject'), document.getElementById('filterSubject')];
  selects.forEach(sel => {
    if (!sel) return;
    const val = sel.value;
    const isFilter = sel.id === 'filterSubject';
    sel.innerHTML = isFilter
      ? '<option value="">전체 과목</option>'
      : '<option value="">과목 선택</option>';
    subjects.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.name;
      sel.appendChild(opt);
    });
    sel.value = val;
  });
}

// ===================================================
// 4. 렌더링 함수
// ===================================================

// ----- Subject Card -----
function renderSubjectCard(s) {
  const color = getSubjectColor(s);
  const schedCount = schedules.filter(sc => sc.subjectId === s.id).length;
  const doneCount  = schedules.filter(sc => sc.subjectId === s.id && sc.done).length;
  return `
    <div class="subject-card" data-subject-id="${s.id}">
      <div class="subject-card-header">
        <div class="subject-card-color" style="background:${color.bg}">
          ${color.emoji}
        </div>
        <div class="subject-card-actions">
          <button class="btn-icon" onclick="openEditSubject('${s.id}')" title="수정" aria-label="과목 수정">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn-icon danger" onclick="confirmDeleteSubject('${s.id}')" title="삭제" aria-label="과목 삭제">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
          </button>
        </div>
      </div>
      <div class="subject-card-name">${escHtml(s.name)}</div>
      <div class="subject-card-info">
        ${s.prof ? `<div class="subject-info-row"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>${escHtml(s.prof)}</div>` : ''}
        ${s.day  ? `<div class="subject-info-row"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>${escHtml(s.day)}</div>` : ''}
        ${s.time ? `<div class="subject-info-row"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>${escHtml(s.time)}</div>` : ''}
      </div>
      <div class="subject-card-footer">
        <div class="subject-stat"><strong>${schedCount}</strong> 일정</div>
        <div class="subject-stat"><strong>${doneCount}</strong> 완료</div>
      </div>
    </div>`;
}

// ----- Schedule Full Item -----
function renderScheduleItem(sc, keyword = '') {
  const subj    = getSubjectById(sc.subjectId);
  const subjName = subj ? subj.name : '(과목 없음)';
  const color   = subj ? getSubjectColor(subj) : { dot: '#6b7280' };
  const status  = getDeadlineStatus(sc.date);
  const priCls  = { '높음': 'priority-high', '보통': 'priority-mid', '낮음': 'priority-low' }[sc.priority] || 'priority-mid';

  const titleHtml  = keyword ? highlight(sc.title,  keyword) : escHtml(sc.title);
  const subjHtml   = keyword ? highlight(subjName,  keyword) : escHtml(subjName);

  return `
    <div class="schedule-full-item ${sc.done ? 'done' : ''}" data-id="${sc.id}">
      <div class="sf-check ${sc.done ? 'checked' : ''}" onclick="onToggle('${sc.id}')" title="${sc.done ? '미완료로 표시' : '완료로 표시'}" role="checkbox" aria-checked="${sc.done}" tabindex="0">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>
      </div>
      <div class="sf-main">
        <div class="sf-title">${titleHtml}</div>
        <div class="sf-tags">
          <span class="tag tag-${sc.type}">${TYPE_EMOJI[sc.type] || ''} ${escHtml(sc.type)}</span>
          <span style="display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--text-secondary);">
            <span style="width:8px;height:8px;border-radius:50%;background:${color.dot};display:inline-block;"></span>
            ${subjHtml}
          </span>
          <span class="priority-badge ${priCls}">${escHtml(sc.priority)}</span>
          ${sc.memo ? `<span class="sched-memo" title="${escHtml(sc.memo)}">💬 ${escHtml(sc.memo.slice(0, 40))}${sc.memo.length > 40 ? '…' : ''}</span>` : ''}
        </div>
      </div>
      <div class="sf-right">
        <div class="sf-deadline-date">${formatDate(sc.date, sc.time)}</div>
        ${status ? `<span class="deadline-tag ${status.cls}">${status.label}</span>` : ''}
        <div class="sf-actions">
          <button class="btn-icon" onclick="openEditSchedule('${sc.id}')" title="수정" aria-label="일정 수정">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn-icon danger" onclick="confirmDeleteSchedule('${sc.id}')" title="삭제" aria-label="일정 삭제">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
          </button>
        </div>
      </div>
    </div>`;
}

// ----- Dashboard Urgent Mini Item -----
function renderUrgentMiniItem(sc) {
  const subj = getSubjectById(sc.subjectId);
  const subjName = subj ? subj.name : '';
  const status = getDeadlineStatus(sc.date);
  return `
    <div class="sched-item ${sc.done ? 'done' : ''}" onclick="goToScheduleItem('${sc.id}')">
      <div class="sched-check ${sc.done ? 'checked' : ''}" onclick="event.stopPropagation();onToggle('${sc.id}')" role="checkbox" aria-checked="${sc.done}" tabindex="0">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>
      </div>
      <div class="sched-info">
        <div class="sched-title">${escHtml(sc.title)}</div>
        <div class="sched-meta">
          <span class="tag tag-${sc.type}">${TYPE_EMOJI[sc.type] || ''} ${escHtml(sc.type)}</span>
          <span class="sched-subject">${escHtml(subjName)}</span>
          ${status ? `<span class="deadline-tag ${status.cls}">${status.label}</span>` : ''}
        </div>
      </div>
    </div>`;
}

// ===================================================
// 5. 페이지 렌더 함수
// ===================================================

function renderDashboard() {
  const total   = schedules.length;
  const pending = schedules.filter(s => !s.done).length;
  const done    = schedules.filter(s => s.done).length;
  const urgent  = schedules.filter(s => !s.done && getDeadlineStatus(s.date)?.group !== 'ok').length;

  document.getElementById('statTotal').textContent   = total;
  document.getElementById('statPending').textContent = pending;
  document.getElementById('statDone').textContent    = done;
  document.getElementById('statUrgent').textContent  = urgent;

  // Urgent badge in nav
  const badge = document.getElementById('urgentBadge');
  const urgentList = schedules.filter(s => !s.done && ['overdue','today','tomorrow','soon'].includes(getDeadlineStatus(s.date)?.group));
  if (urgentList.length > 0) {
    badge.textContent = urgentList.length;
    badge.style.display = 'inline-block';
  } else {
    badge.style.display = 'none';
  }

  // Dashboard urgent list
  const dashUL = document.getElementById('dashUrgentList');
  document.getElementById('dashUrgentCount').textContent = urgentList.length;
  if (urgentList.length === 0) {
    dashUL.innerHTML = `<div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
      <p>마감 임박 일정이 없습니다</p></div>`;
  } else {
    const sorted = getSortedSchedules(urgentList);
    dashUL.innerHTML = sorted.slice(0, 5).map(renderUrgentMiniItem).join('');
  }

  // Subject mini list
  const dashSL = document.getElementById('dashSubjectList');
  document.getElementById('dashSubjectCount').textContent = subjects.length;
  if (subjects.length === 0) {
    dashSL.innerHTML = `<div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
      <p>등록된 과목이 없습니다</p></div>`;
  } else {
    dashSL.innerHTML = subjects.map(s => {
      const color = getSubjectColor(s);
      const cnt = schedules.filter(sc => sc.subjectId === s.id && !sc.done).length;
      return `<div class="subject-mini-item">
        <span class="subject-color-dot" style="background:${color.dot}"></span>
        <span class="subject-mini-name">${escHtml(s.name)}</span>
        <span class="subject-mini-meta">${s.day ? escHtml(DAY_SHORT[s.day] || s.day) : ''} · 잔여 ${cnt}개</span>
      </div>`;
    }).join('');
  }
}

function renderSubjects() {
  const grid = document.getElementById('subjectGrid');
  if (subjects.length === 0) {
    grid.innerHTML = `<div class="empty-state full">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
      <p>등록된 과목이 없습니다</p>
      <span>위의 '과목 추가' 버튼을 눌러 첫 과목을 등록해보세요</span>
    </div>`;
    return;
  }
  grid.innerHTML = subjects.map(renderSubjectCard).join('');
}

function renderSchedules() {
  const subjectFilter = document.getElementById('filterSubject').value;
  const typeFilter    = document.getElementById('filterType').value;
  const statusFilter  = document.getElementById('filterStatus').value;

  let list = [...schedules];
  if (subjectFilter) list = list.filter(s => s.subjectId === subjectFilter);
  if (typeFilter)    list = list.filter(s => s.type === typeFilter);
  if (statusFilter === 'done')    list = list.filter(s => s.done);
  if (statusFilter === 'pending') list = list.filter(s => !s.done);

  list = getSortedSchedules(list);

  const container = document.getElementById('scheduleItems');
  if (list.length === 0) {
    container.innerHTML = `<div class="empty-state full">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
      <p>등록된 일정이 없습니다</p>
      <span>상단의 '일정 추가' 버튼을 눌러 첫 일정을 등록해보세요</span>
    </div>`;
    return;
  }
  container.innerHTML = list.map(sc => renderScheduleItem(sc)).join('');
}

function renderUrgent() {
  const container = document.getElementById('urgentSections');
  const groups = { overdue: [], today: [], tomorrow: [], soon: [] };

  schedules.filter(s => !s.done).forEach(sc => {
    const st = getDeadlineStatus(sc.date);
    if (st && groups[st.group]) groups[st.group].push(sc);
  });

  const groupMeta = [
    { key: 'overdue',  title: '마감 지남',   cls: 'urgent-overdue',  icon: '🚨' },
    { key: 'today',    title: '오늘 마감',   cls: 'urgent-today',    icon: '🔥' },
    { key: 'tomorrow', title: '내일 마감',   cls: 'urgent-tomorrow', icon: '⚡' },
    { key: 'soon',     title: '3일 이내 마감', cls: 'urgent-soon',   icon: '⏳' },
  ];

  const totalUrgent = Object.values(groups).reduce((a, b) => a + b.length, 0);

  if (totalUrgent === 0) {
    container.innerHTML = `<div class="empty-state full">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
      <p>마감 임박 일정이 없습니다</p>
      <span>잘 하고 있어요! 모든 일정이 여유롭습니다 🎉</span>
    </div>`;
    return;
  }

  container.innerHTML = groupMeta
    .filter(gm => groups[gm.key].length > 0)
    .map(gm => {
      const sorted = getSortedSchedules(groups[gm.key]);
      return `<div class="urgent-group ${gm.cls}">
        <div class="urgent-group-title">${gm.icon} ${gm.title} (${sorted.length})</div>
        <div class="schedule-items">${sorted.map(sc => renderScheduleItem(sc)).join('')}</div>
      </div>`;
    }).join('');
}

function renderSearch(keyword) {
  const container = document.getElementById('searchResults');
  if (!keyword.trim()) {
    container.innerHTML = `<div class="empty-state full search-hint">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      <p>검색어를 입력해주세요</p>
    </div>`;
    return;
  }
  const kw = keyword.trim().toLowerCase();
  const results = schedules.filter(sc => {
    const subj = getSubjectById(sc.subjectId);
    const subjName = subj ? subj.name.toLowerCase() : '';
    return sc.title.toLowerCase().includes(kw)
      || subjName.includes(kw)
      || (sc.memo || '').toLowerCase().includes(kw);
  });
  const sorted = getSortedSchedules(results);
  if (sorted.length === 0) {
    container.innerHTML = `<div class="empty-state full">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      <p>검색 결과가 없습니다</p>
      <span>"${escHtml(keyword)}"에 해당하는 일정을 찾을 수 없습니다</span>
    </div>`;
    return;
  }
  container.innerHTML = `<div class="schedule-items">${sorted.map(sc => renderScheduleItem(sc, keyword.trim())).join('')}</div>`;
}

function renderAll() {
  renderDashboard();
  renderSubjects();
  renderSchedules();
  renderUrgent();
  refreshSubjectSelects();
}

// ===================================================
// 6. 과목 모달
// ===================================================

function openAddSubject() {
  document.getElementById('modalSubjectTitle').textContent = '과목 추가';
  document.getElementById('subjectEditId').value = '';
  document.getElementById('formSubject').reset();
  clearErrors(['errSubjectName']);
  openModal('modalSubject');
}

function openEditSubject(id) {
  const s = getSubjectById(id);
  if (!s) return;
  document.getElementById('modalSubjectTitle').textContent = '과목 수정';
  document.getElementById('subjectEditId').value = id;
  document.getElementById('subjectName').value = s.name;
  document.getElementById('subjectProf').value = s.prof || '';
  document.getElementById('subjectDay').value  = s.day  || '';
  document.getElementById('subjectTime').value = s.time || '';
  clearErrors(['errSubjectName']);
  openModal('modalSubject');
}

function confirmDeleteSubject(id) {
  const s = getSubjectById(id);
  if (!s) return;
  const cnt = schedules.filter(sc => sc.subjectId === id).length;
  showConfirm(
    '과목 삭제',
    `"${s.name}" 과목을 삭제하시겠습니까?${cnt > 0 ? `\n\n이 과목에 등록된 일정 ${cnt}개도 함께 삭제됩니다.` : ''}`,
    () => {
      deleteSubject(id);
      renderAll();
      showToast(`"${s.name}" 과목이 삭제되었습니다.`, 'danger');
    }
  );
}

document.getElementById('formSubject').addEventListener('submit', function(e) {
  e.preventDefault();
  const name = document.getElementById('subjectName').value.trim();
  if (!name) {
    showError('errSubjectName', '필수 정보를 입력해주세요.');
    document.getElementById('subjectName').focus();
    return;
  }
  clearErrors(['errSubjectName']);
  const editId = document.getElementById('subjectEditId').value;
  const data   = {
    name,
    prof: document.getElementById('subjectProf').value,
    day:  document.getElementById('subjectDay').value,
    time: document.getElementById('subjectTime').value,
  };
  if (editId) {
    updateSubject(editId, data);
    showToast('과목이 수정되었습니다.', 'info');
  } else {
    addSubject(data);
    showToast('과목이 등록되었습니다.', 'success');
  }
  closeModal('modalSubject');
  renderAll();
});

// ===================================================
// 7. 일정 모달
// ===================================================

function openAddSchedule() {
  if (subjects.length === 0) {
    showToast('먼저 과목을 등록해주세요.', 'warning');
    navigateTo('subjects');
    return;
  }
  document.getElementById('modalScheduleTitle').textContent = '일정 추가';
  document.getElementById('scheduleEditId').value = '';
  document.getElementById('formSchedule').reset();
  document.getElementById('priMid').checked = true;
  // Default date = today
  document.getElementById('schedDate').value = toISODate(new Date());
  clearErrors(['errSchedSubject', 'errSchedType', 'errSchedTitle', 'errSchedDate']);
  refreshSubjectSelects();
  openModal('modalSchedule');
}

function openEditSchedule(id) {
  const sc = schedules.find(s => s.id === id);
  if (!sc) return;
  document.getElementById('modalScheduleTitle').textContent = '일정 수정';
  document.getElementById('scheduleEditId').value = id;
  refreshSubjectSelects();
  document.getElementById('schedSubject').value = sc.subjectId;
  document.getElementById('schedType').value    = sc.type;
  document.getElementById('schedTitle').value   = sc.title;
  document.getElementById('schedDate').value    = sc.date;
  document.getElementById('schedTime').value    = sc.time || '';
  document.getElementById('schedMemo').value    = sc.memo || '';
  const priInputs = document.querySelectorAll('input[name="priority"]');
  priInputs.forEach(inp => { inp.checked = inp.value === sc.priority; });
  clearErrors(['errSchedSubject', 'errSchedType', 'errSchedTitle', 'errSchedDate']);
  openModal('modalSchedule');
}

function confirmDeleteSchedule(id) {
  const sc = schedules.find(s => s.id === id);
  if (!sc) return;
  showConfirm(
    '일정 삭제',
    `"${sc.title}" 일정을 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다.`,
    () => {
      deleteSchedule(id);
      renderAll();
      const kw = document.getElementById('searchInput')?.value;
      if (kw) renderSearch(kw);
      showToast('일정이 삭제되었습니다.', 'danger');
    }
  );
}

document.getElementById('formSchedule').addEventListener('submit', function(e) {
  e.preventDefault();
  const subjectId = document.getElementById('schedSubject').value;
  const type      = document.getElementById('schedType').value;
  const title     = document.getElementById('schedTitle').value.trim();
  const date      = document.getElementById('schedDate').value;

  let valid = true;
  clearErrors(['errSchedSubject', 'errSchedType', 'errSchedTitle', 'errSchedDate']);

  if (!subjectId) { showError('errSchedSubject', '과목을 선택해주세요.'); valid = false; }
  if (!type)      { showError('errSchedType',    '일정 종류를 선택해주세요.'); valid = false; }
  if (!title)     { showError('errSchedTitle',   '필수 정보를 입력해주세요.'); valid = false; }
  if (!date)      { showError('errSchedDate',    '마감 날짜를 입력해주세요.'); valid = false; }

  if (!valid) return;

  const priority = document.querySelector('input[name="priority"]:checked')?.value || '보통';
  const data = {
    subjectId,
    type,
    title,
    date,
    time:     document.getElementById('schedTime').value,
    priority,
    memo:     document.getElementById('schedMemo').value,
  };

  const editId = document.getElementById('scheduleEditId').value;
  if (editId) {
    updateSchedule(editId, data);
    showToast('일정이 수정되었습니다.', 'info');
  } else {
    addSchedule(data);
    showToast('일정이 등록되었습니다.', 'success');
  }
  closeModal('modalSchedule');
  renderAll();
  const kw = document.getElementById('searchInput')?.value;
  if (kw) renderSearch(kw);
});

// ===================================================
// 8. 완료 토글
// ===================================================

function onToggle(id) {
  toggleSchedule(id);
  const sc = schedules.find(s => s.id === id);
  showToast(sc?.done ? '완료로 표시했습니다.' : '미완료로 표시했습니다.', sc?.done ? 'success' : 'info');
  renderAll();
  const kw = document.getElementById('searchInput')?.value;
  if (kw) renderSearch(kw);
}

// ===================================================
// 9. 확인 모달
// ===================================================

let _confirmCallback = null;

function showConfirm(title, msg, onYes) {
  document.getElementById('confirmTitle').textContent   = title;
  document.getElementById('confirmMessage').textContent = msg;
  _confirmCallback = onYes;
  openModal('modalConfirm');
}

document.getElementById('confirmYes').addEventListener('click', () => {
  if (_confirmCallback) _confirmCallback();
  _confirmCallback = null;
  closeModal('modalConfirm');
});

document.getElementById('confirmNo').addEventListener('click', () => {
  _confirmCallback = null;
  closeModal('modalConfirm');
});

// ===================================================
// 10. 에러 헬퍼
// ===================================================

function showError(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.classList.add('visible');
}

function clearErrors(ids) {
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = '';
    el.classList.remove('visible');
  });
}

// ===================================================
// 11. 네비게이션
// ===================================================

let currentPage = 'dashboard';

function navigateTo(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const pageEl = document.getElementById(`page-${page}`);
  if (pageEl) pageEl.classList.add('active');
  const navEl  = document.getElementById(`nav-${page}`);
  if (navEl) navEl.classList.add('active');

  currentPage = page;

  // 페이지별 렌더
  if (page === 'dashboard') renderDashboard();
  if (page === 'subjects')  renderSubjects();
  if (page === 'schedules') { refreshSubjectSelects(); renderSchedules(); }
  if (page === 'urgent')    renderUrgent();
  if (page === 'search')    { setTimeout(() => document.getElementById('searchInput')?.focus(), 100); }

  // 모바일 사이드바 닫기
  document.getElementById('sidebar').classList.remove('open');
}

document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => navigateTo(btn.dataset.page));
});

// 일정 목록에서 특정 항목으로 이동
function goToScheduleItem(id) {
  navigateTo('schedules');
}

// ===================================================
// 12. 탑바 & 사이드바
// ===================================================

function updateTopbarDate() {
  const now  = new Date();
  const days = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const dw = days[now.getDay()];
  document.getElementById('topbarDate').textContent = `${y}년 ${m}월 ${d}일 ${dw}`;
}

document.getElementById('hamburger').addEventListener('click', () => {
  const sidebar = document.getElementById('sidebar');
  sidebar.classList.toggle('open');
  sidebar.classList.toggle('collapsed');
  document.querySelector('.main-wrapper').classList.toggle('full');
});

document.getElementById('sidebarToggle').addEventListener('click', () => {
  const sidebar = document.getElementById('sidebar');
  sidebar.classList.toggle('open');
  sidebar.classList.toggle('collapsed');
  document.querySelector('.main-wrapper').classList.toggle('full');
});

document.getElementById('topbarAddBtn').addEventListener('click', openAddSchedule);
document.getElementById('btnAddSubject').addEventListener('click', openAddSubject);

// Modal close buttons
document.getElementById('closeModalSubject').addEventListener('click', () => closeModal('modalSubject'));
document.getElementById('cancelModalSubject').addEventListener('click', () => closeModal('modalSubject'));
document.getElementById('closeModalSchedule').addEventListener('click', () => closeModal('modalSchedule'));
document.getElementById('cancelModalSchedule').addEventListener('click', () => closeModal('modalSchedule'));

document.getElementById('modalOverlay').addEventListener('click', closeAllModals);

// ===================================================
// 13. 필터
// ===================================================

['filterSubject', 'filterType', 'filterStatus'].forEach(id => {
  document.getElementById(id)?.addEventListener('change', renderSchedules);
});

// ===================================================
// 14. 검색
// ===================================================

let _searchDebounce = null;
const searchInput = document.getElementById('searchInput');
const searchClear = document.getElementById('searchClear');

searchInput.addEventListener('input', () => {
  const kw = searchInput.value;
  searchClear.style.display = kw ? 'flex' : 'none';
  clearTimeout(_searchDebounce);
  _searchDebounce = setTimeout(() => renderSearch(kw), 180);
});

searchClear.addEventListener('click', () => {
  searchInput.value = '';
  searchClear.style.display = 'none';
  renderSearch('');
  searchInput.focus();
});

// ===================================================
// 15. CSV 내보내기
// ===================================================

document.getElementById('btnExport').addEventListener('click', () => {
  if (schedules.length === 0) {
    showToast('내보낼 일정이 없습니다.', 'warning');
    return;
  }

  const header = ['일정번호', '과목명', '일정종류', '제목', '마감날짜', '마감시간', '중요도', '메모', '완료여부'];
  const rows = getSortedSchedules(schedules).map((sc, i) => {
    const subj = getSubjectById(sc.subjectId);
    return [
      i + 1,
      subj ? subj.name : '',
      sc.type,
      sc.title,
      formatDateKorean(sc.date),
      sc.time || '',
      sc.priority,
      sc.memo || '',
      sc.done ? '완료' : '미완료'
    ].map(v => `"${String(v).replace(/"/g, '""')}"`);
  });

  const csv = '\uFEFF' + [header, ...rows].map(r => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `일정_${toISODate(new Date())}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('CSV 파일이 다운로드되었습니다.', 'success');
});

// ===================================================
// 16. 키보드 단축키
// ===================================================

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeAllModals();
  // Ctrl+K → 검색
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault();
    navigateTo('search');
  }
  // Enter on checkbox
  if (e.key === 'Enter' && e.target.matches('[role="checkbox"]')) {
    e.target.click();
  }
});

// ===================================================
// 17. 초기화
// ===================================================

loadData();
updateTopbarDate();
renderAll();

// 1분마다 날짜 갱신 (자정 넘어갈 때 대비)
setInterval(updateTopbarDate, 60000);
