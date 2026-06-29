(() => {
  const STORAGE_KEY = 'fighttrack.sessions.v1';

  const $ = (sel) => document.querySelector(sel);

  const form = $('#sessionForm');
  const formMessage = $('#formMessage');

  const dateEl = $('#date');
  const durationEl = $('#duration');
  const roundsEl = $('#rounds');
  const exercisesEl = $('#exercises');
  const notesEl = $('#notes');

  const sessionsTbody = $('#sessionsTbody');
  const emptyState = $('#emptyState');

  const statTotalSessions = $('#statTotalSessions');
  const statTotalMinutes = $('#statTotalMinutes');
  const statTotalRounds = $('#statTotalRounds');
  const topExercisesList = $('#topExercisesList');

  const searchInput = $('#searchInput');
  const sortBtn = $('#sortBtn');

  const clearAllBtn = $('#clearAllBtn');

  const dialog = $('#sessionDialog');
  const dialogTitle = $('#dialogTitle');
  const dialogBody = $('#dialogBody');

  let sessions = [];
  let sortMode = 'recent'; // recent | oldest

  function formatDate(iso) {
    if (!iso) return '';
    // iso expected: YYYY-MM-DD
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) return iso;
    return `${String(d).padStart(2,'0')}/${String(m).padStart(2,'0')}/${y}`;
  }

  function normalizeExercises(raw) {
    return String(raw || '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function loadSessions() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed;
    } catch {
      return [];
    }
  }

  function saveSessions(next) {
    sessions = next;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '<')
      .replaceAll('>', '>')
      .replaceAll('"', '"')
      .replaceAll("'", '&#039;');
  }

  function showMessage(text, kind = 'ok') {
    formMessage.hidden = false;
    formMessage.textContent = text;
    formMessage.style.borderColor = kind === 'danger' ? 'rgba(255,79,109,.45)' : 'rgba(45,212,191,.25)';
    formMessage.style.background = kind === 'danger' ? 'rgba(255,79,109,.10)' : 'rgba(45,212,191,.08)';
    formMessage.style.color = kind === 'danger' ? 'var(--danger)' : 'var(--ok)';
  }

  function clearMessage() {
    formMessage.hidden = true;
    formMessage.textContent = '';
    formMessage.style.borderColor = '';
    formMessage.style.background = '';
    formMessage.style.color = '';
  }

  function calcStats(list) {
    const totalSessions = list.length;
    const totalMinutes = list.reduce((acc, s) => acc + (Number(s.durationMinutes) || 0), 0);
    const totalRounds = list.reduce((acc, s) => acc + (Number(s.rounds) || 0), 0);

    // Top exercises: count occurrences (approx). If exercise appears in a session multiple times,
    // normalizeExercises removes duplicates only by line; we count each line.
    const counts = new Map();
    for (const s of list) {
      const ex = Array.isArray(s.exercises) ? s.exercises : [];
      for (const e of ex) {
        const key = String(e).trim();
        if (!key) continue;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }

    const top = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));

    return { totalSessions, totalMinutes, totalRounds, topExercises: top };
  }

  function renderStats() {
    const { totalSessions, totalMinutes, totalRounds, topExercises } = calcStats(sessions);

    statTotalSessions.textContent = String(totalSessions);
    statTotalMinutes.textContent = String(totalMinutes);
    statTotalRounds.textContent = String(totalRounds);

    topExercisesList.innerHTML = '';
    if (topExercises.length === 0) {
      topExercisesList.innerHTML = '<li class="empty">Ajoutez une séance pour voir le top exercices.</li>';
      return;
    }

    for (const item of topExercises) {
      const li = document.createElement('li');
      li.innerHTML = `
        <span>${escapeHtml(item.name)}</span>
        <span class="badge">${item.count} fois</span>
      `;
      topExercisesList.appendChild(li);
    }
  }

  function getFilteredAndSortedSessions() {
    const query = String(searchInput.value || '').trim().toLowerCase();

    let list = sessions;
    if (query) {
      list = list.filter((s) => {
        const date = String(s.date || '').toLowerCase();
        const notes = String(s.notes || '').toLowerCase();
        const ex = Array.isArray(s.exercises) ? s.exercises.join(' ').toLowerCase() : '';
        return [date, notes, ex].some((x) => x.includes(query));
      });
    }

    list = [...list].sort((a, b) => {
      const ad = a.date || '';
      const bd = b.date || '';
      if (sortMode === 'recent') return bd.localeCompare(ad);
      return ad.localeCompare(bd);
    });

    return list;
  }

  function renderTable() {
    const list = getFilteredAndSortedSessions();
    sessionsTbody.innerHTML = '';

    emptyState.hidden = list.length !== 0;

    for (const s of list) {
      const tr = document.createElement('tr');

      const exercisesText = Array.isArray(s.exercises) ? s.exercises.slice(0, 3).join(', ') : '';
      const moreCount = Array.isArray(s.exercises) && s.exercises.length > 3 ? s.exercises.length - 3 : 0;

      tr.innerHTML = `
        <td>${escapeHtml(formatDate(s.date))}</td>
        <td>${escapeHtml(String(s.durationMinutes ?? 0))} min</td>
        <td>${escapeHtml(String(s.rounds ?? 0))}</td>
        <td>
          ${escapeHtml(exercisesText)}${moreCount ? ` <span class="badge">+${moreCount}</span>` : ''}
        </td>
        <td style="text-align:right">
          <button class="btn" data-action="details" data-id="${escapeHtml(s.id)}">Détails</button>
        </td>
      `;

      sessionsTbody.appendChild(tr);
    }

    // If no sessions and emptyState hidden=true already correct.
    if (sessions.length === 0) {
      emptyState.hidden = false;
    }
  }

  function openDetails(sessionId) {
    const s = sessions.find((x) => x.id === sessionId);
    if (!s) return;

    const ex = Array.isArray(s.exercises) ? s.exercises : [];
    const notes = s.notes ? String(s.notes) : '';

    dialogTitle.textContent = `Séance du ${formatDate(s.date)}`;

    dialogBody.innerHTML = `
      <div style="display:grid;gap:10px;grid-template-columns:1fr 1fr;">
        <div><strong>Durée</strong><div style="color:var(--muted)">${escapeHtml(String(s.durationMinutes ?? 0))} min</div></div>
        <div><strong>Rounds</strong><div style="color:var(--muted)">${escapeHtml(String(s.rounds ?? 0))}</div></div>
      </div>

      <div>
        <strong>Exercices</strong>
        <div style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap;">
          ${ex.length ? ex.map((e) => `<span class="badge" style="padding:6px 10px;border:1px solid var(--border);border-radius:999px;background:rgba(0,0,0,.10)">${escapeHtml(e)}</span>`).join('') : '<span class="badge">Aucun</span>'}
        </div>
      </div>

      ${notes ? `<div><strong>Notes</strong><div style="color:var(--muted);margin-top:6px;white-space:pre-wrap;">${escapeHtml(notes)}</div></div>` : ''}

      <div style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap;">
        <button class="btn danger" type="button" data-action="delete" data-id="${escapeHtml(s.id)}">Supprimer</button>
        <button class="btn" type="button" data-action="close">Fermer</button>
      </div>
    `;

    // set up dialog event listeners once per open
    const onClick = (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const id = btn.getAttribute('data-id');
      if (action === 'delete') {
        deleteSession(id);
        dialog.close();
      } else if (action === 'close') {
        dialog.close();
      }
    };

    dialogBody.removeEventListener('click', onClick);
    dialogBody.addEventListener('click', onClick);

    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', 'true');
    }
  }

  function deleteSession(id) {
    const next = sessions.filter((s) => s.id !== id);
    saveSessions(next);
    renderStats();
    renderTable();
  }

  function initDefaults() {
    // set date to today
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
    dateEl.value = iso;
  }

  function init() {
    sessions = loadSessions();
    initDefaults();
    renderStats();
    renderTable();
    clearMessage();

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      clearMessage();

      const date = dateEl.value;
      const durationMinutes = Number(durationEl.value);
      const rounds = Number(roundsEl.value);
      const exercises = normalizeExercises(exercisesEl.value);
      const notes = notesEl.value.trim();

      if (!date) return showMessage('Veuillez choisir une date.', 'danger');
      if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) return showMessage('Durée invalide.', 'danger');
      if (!Number.isFinite(rounds) || rounds < 0) return showMessage('Rounds invalides.', 'danger');
      if (exercises.length === 0) return showMessage('Ajoutez au moins un exercice (une ligne).', 'danger');

      const newSession = {
        id: crypto?.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(16).slice(2),
        date,
        durationMinutes,
        rounds,
        exercises,
        notes,
        createdAt: new Date().toISOString()
      };

      const next = [newSession, ...sessions];
      saveSessions(next);

      renderStats();
      renderTable();
      form.reset();
      initDefaults();
      showMessage('Séance enregistrée.', 'ok');
    });

    sessionsTbody.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action="details"]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      openDetails(id);
    });

    searchInput.addEventListener('input', () => {
      renderTable();
    });

    sortBtn.addEventListener('click', () => {
      sortMode = sortMode === 'recent' ? 'oldest' : 'recent';
      sortBtn.textContent = `Trier : ${sortMode === 'recent' ? 'récent' : 'ancien'}`;
      renderTable();
    });

    clearAllBtn.addEventListener('click', () => {
      if (!confirm('Vider tout l’historique ?')) return;
      saveSessions([]);
      renderStats();
      renderTable();
      showMessage('Historique vidé.', 'ok');
    });

    // dialog close by clicking outside handled by native dialog.
  }

  init();
})();

