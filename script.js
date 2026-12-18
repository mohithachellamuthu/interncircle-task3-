'use strict';
const KEY = 'taskflow.tasks.v1', THEME_KEY = 'taskflow.theme';
const $ = (s) => document.querySelector(s);
const state = { tasks: [], filter: 'all', sort: 'newest', search: '', view: 'tasks', editId: null, deleteId: null, deleteAll: false };
const PRI = { high: 0, medium: 1, low: 2 };

/* ---------- helpers ---------- */
function todayStr() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function fmtDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
function dayDiff(s) { const [y, m, d] = s.split('-').map(Number); const n = new Date(); return Math.round((new Date(y, m - 1, d) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5); }
function esc(t) { const d = document.createElement('div'); d.textContent = t; return d.innerHTML; }
function toast(msg, err) { const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; $('#toasts').appendChild(t); setTimeout(() => t.remove(), 2600); }

/* ---------- storage ---------- */
function saveTasks() { try { localStorage.setItem(KEY, JSON.stringify(state.tasks)); } catch (e) { toast('Could not save: storage is unavailable.', true); } }
function loadTasks() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    state.tasks = Array.isArray(raw) ? raw.filter((t) => t && typeof t.title === 'string') : [];
  } catch (e) { state.tasks = []; }
}

/* ---------- task actions ---------- */
function addTask() {
  const title = $('#title').value.trim();
  if (!title) { toast('Enter a task title first.', true); $('#title').focus(); return; }
  state.tasks.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title, done: false, priority: $('#priority').value, category: $('#category').value, due: $('#due').value, created: Date.now() });
  $('#title').value = ''; $('#due').value = '';
  saveTasks(); renderTasks(); toast('Task added successfully.'); $('#title').focus();
}
function toggleTask(id) {
  const t = state.tasks.find((x) => x.id === id); if (!t) return;
  t.done = !t.done; saveTasks();
  const li = document.querySelector('[data-id="' + id + '"]');
  if (li) li.classList.toggle('done', t.done);
  updateStatistics();
  setTimeout(renderTasks, 350);
  toast(t.done ? 'Task completed.' : 'Task moved back to pending.');
}
function deleteTask(id) { state.tasks = state.tasks.filter((x) => x.id !== id); saveTasks(); renderTasks(); toast('Task deleted.'); }
function openEdit(id) {
  const t = state.tasks.find((x) => x.id === id); if (!t) return;
  state.editId = id; $('#eText').value = t.title; $('#ePri').value = t.priority; $('#eCat').value = t.category; $('#eDue').value = t.due || '';
  $('#editDlg').showModal(); $('#eText').focus();
}
function editTask() {
  const title = $('#eText').value.trim();
  if (!title) { toast('Title cannot be empty.', true); return; }
  const t = state.tasks.find((x) => x.id === state.editId); if (!t) return;
  Object.assign(t, { title, priority: $('#ePri').value, category: $('#eCat').value, due: $('#eDue').value });
  saveTasks(); $('#editDlg').close(); renderTasks(); toast('Task updated.');
}
function clearCompleted() {
  const n = state.tasks.filter((t) => t.done).length;
  if (!n) { toast('No completed tasks to clear.', true); return; }
  state.tasks = state.tasks.filter((t) => !t.done); saveTasks(); renderTasks(); toast(n + ' completed task' + (n > 1 ? 's' : '') + ' cleared.');
}
function askDelete(id) {
  const t = state.tasks.find((x) => x.id === id); if (!t) return;
  state.deleteId = id; state.deleteAll = false;
  $('#cTitle').textContent = 'Delete task?'; $('#cText').textContent = '"' + t.title + '" will be removed permanently.'; $('#confirmDlg').showModal();
}

/* ---------- filter / search / sort ---------- */
function filterTasks(list) {
  const today = todayStr();
  switch (state.filter) {
    case 'pending': return list.filter((t) => !t.done);
    case 'completed': return list.filter((t) => t.done);
    case 'high': return list.filter((t) => t.priority === 'high');
    case 'today': return list.filter((t) => t.due === today);
    case 'upcoming': return list.filter((t) => t.due && t.due > today && !t.done);
    default: return list;
  }
}
function searchTasks(list) { const q = state.search.trim().toLowerCase(); return q ? list.filter((t) => t.title.toLowerCase().includes(q)) : list; }
function sortTasks(list) {
  const a = list.slice();
  const by = { newest: (x, y) => y.created - x.created, oldest: (x, y) => x.created - y.created, priority: (x, y) => PRI[x.priority] - PRI[y.priority] || y.created - x.created, due: (x, y) => (x.due || '9999') < (y.due || '9999') ? -1 : (x.due || '9999') > (y.due || '9999') ? 1 : 0 };
  return a.sort(by[state.sort]);
}

/* ---------- render ---------- */
function dueTag(t) {
  if (!t.due) return '';
  const d = dayDiff(t.due);
  if (!t.done && d < 0) return '<span class="tag overdue">Overdue · ' + fmtDate(t.due) + '</span>';
  if (!t.done && d === 0) return '<span class="tag soon">Due today</span>';
  if (!t.done && d <= 2) return '<span class="tag soon">Due ' + fmtDate(t.due) + '</span>';
  return '<span class="tag">Due ' + fmtDate(t.due) + '</span>';
}
function renderTasks() {
  const items = sortTasks(searchTasks(filterTasks(state.tasks)));
  const list = $('#list');
  list.innerHTML = items.map((t) =>
    '<li class="card task ' + t.priority + (t.done ? ' done' : '') + '" data-id="' + t.id + '">' +
    '<input class="check" type="checkbox" aria-label="Mark ' + esc(t.title) + ' as completed"' + (t.done ? ' checked' : '') + '>' +
    '<div class="body"><span class="name">' + esc(t.title) + '</span><div class="meta"><span class="tag p-' + t.priority + '">' + t.priority[0].toUpperCase() + t.priority.slice(1) + '</span><span class="tag">' + esc(t.category) + '</span>' + dueTag(t) + '</div></div>' +
    '<div class="acts"><button class="edit-btn" aria-label="Edit task">Edit</button><button class="del" aria-label="Delete task">Delete</button></div></li>').join('');
  const empty = $('#empty');
  empty.hidden = items.length > 0;
  if (!items.length) {
    const none = !state.tasks.length;
    $('#emptyTitle').textContent = none ? 'No tasks yet' : 'Nothing matches';
    $('#emptyText').textContent = none ? 'Add your first task above to get started.' : 'Try another filter or search term.';
  }
  updateStatistics();
}
function updateStatistics() {
  const total = state.tasks.length, done = state.tasks.filter((t) => t.done).length, rate = total ? Math.round((done / total) * 100) : 0;
  $('#sTotal').textContent = total; $('#sDone').textContent = done; $('#sPend').textContent = total - done; $('#sRate').textContent = rate + '%';
  $('#barFill').style.width = rate + '%'; $('#bar').setAttribute('aria-valuenow', rate);
  const c = { all: total, pending: total - done, completed: done, high: state.tasks.filter((t) => t.priority === 'high').length };
  document.querySelectorAll('[data-count]').forEach((el) => { el.textContent = c[el.dataset.count]; });
}
function syncNav() {
  document.querySelectorAll('.chip[data-filter]').forEach((c) => c.classList.toggle('active', c.dataset.filter === state.filter));
  document.querySelectorAll('.nav-item').forEach((n) => {
    const on = state.view === 'settings' ? n.dataset.view === 'settings' : n.dataset.view === 'tasks' && n.dataset.filter === state.filter;
    n.classList.toggle('active', on || (n.dataset.view === 'dashboard' && state.view === 'dashboard'));
  });
  $('#viewTasks').hidden = state.view === 'settings'; $('#viewSettings').hidden = state.view !== 'settings';
}
function setTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem(THEME_KEY, t); } catch (e) {} }

/* ---------- events ---------- */
function bind() {
  $('#addForm').addEventListener('submit', (e) => { e.preventDefault(); addTask(); });
  $('#openAdd').addEventListener('click', () => { state.view = 'tasks'; syncNav(); $('#title').scrollIntoView({ behavior: 'smooth', block: 'center' }); $('#title').focus(); });
  $('#search').addEventListener('input', (e) => { state.search = e.target.value; renderTasks(); });
  $('#sort').addEventListener('change', (e) => { state.sort = e.target.value; renderTasks(); });
  $('#chips').addEventListener('click', (e) => { const c = e.target.closest('.chip[data-filter]'); if (!c) return; state.filter = c.dataset.filter; state.view = 'tasks'; syncNav(); renderTasks(); });
  $('#clearDone').addEventListener('click', clearCompleted);
  $('#clearDone2').addEventListener('click', clearCompleted);
  $('#list').addEventListener('change', (e) => { if (e.target.classList.contains('check')) toggleTask(e.target.closest('.task').dataset.id); });
  $('#list').addEventListener('click', (e) => {
    const li = e.target.closest('.task'); if (!li) return;
    if (e.target.closest('.del')) askDelete(li.dataset.id);
    else if (e.target.closest('.edit-btn')) openEdit(li.dataset.id);
  });
  document.querySelectorAll('.nav-item').forEach((n) => n.addEventListener('click', () => {
    state.view = n.dataset.view; if (n.dataset.filter) state.filter = n.dataset.filter;
    syncNav(); renderTasks(); closeMenu();
  }));
  $('#cYes').addEventListener('click', () => { if (state.deleteAll) { state.tasks = []; saveTasks(); renderTasks(); toast('All tasks deleted.'); } else if (state.deleteId) deleteTask(state.deleteId); state.deleteId = null; state.deleteAll = false; $('#confirmDlg').close(); });
  $('#cNo').addEventListener('click', () => $('#confirmDlg').close());
  $('#clearAll').addEventListener('click', () => { if (!state.tasks.length) { toast('There are no tasks to delete.', true); return; } state.deleteAll = true; $('#cTitle').textContent = 'Delete all tasks?'; $('#cText').textContent = 'All ' + state.tasks.length + ' tasks will be removed permanently.'; $('#confirmDlg').showModal(); });
  $('#editForm').addEventListener('submit', (e) => { e.preventDefault(); editTask(); });
  $('#eCancel').addEventListener('click', () => $('#editDlg').close());
  $('#themeBtn').addEventListener('click', () => { setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); toast('Theme changed.'); });
  $('#menuBtn').addEventListener('click', () => { $('#sidebar').classList.add('open'); $('#scrim').classList.add('show'); });
  $('#scrim').addEventListener('click', closeMenu);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
}
function closeMenu() { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('show'); }

/* ---------- init ---------- */
function init() {
  let theme = 'dark'; try { theme = localStorage.getItem(THEME_KEY) || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'); } catch (e) {}
  setTheme(theme);
  $('#today').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  loadTasks(); bind(); syncNav(); renderTasks();
}
init();
