(function () {
  'use strict';

  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

  let view = 'week';
  let cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  function fmt(d) {
    return d.toISOString().slice(0, 10);
  }

  function addDays(d, n) {
    const r = new Date(d);
    r.setDate(r.getDate() + n);
    return r;
  }

  function isToday(d) {
    const t = new Date();
    return d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth() && d.getDate() === t.getDate();
  }

  // ---- API ----
  async function fetchEvents(start, end) {
    const r = await fetch(`/api/events?start=${fmt(start)}&end=${fmt(end)}`);
    return r.ok ? r.json() : [];
  }

  async function deleteEvent(id) {
    return fetch(`/api/events/${id}`, { method: 'DELETE' });
  }

  async function createEvent(data) {
    return fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  // ---- Range helpers ----
  function dayRange() {
    return { start: new Date(cursor), end: new Date(cursor) };
  }

  function weekRange() {
    const s = new Date(cursor);
    s.setDate(s.getDate() - s.getDay());
    const e = addDays(s, 6);
    return { start: s, end: e };
  }

  function monthRange() {
    const s = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const e = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
    return { start: s, end: e };
  }

  function getRange() {
    return view === 'day' ? dayRange() : view === 'week' ? weekRange() : monthRange();
  }

  // ---- Render ----
  async function render() {
    const { start, end } = getRange();
    const events = await fetchEvents(start, end);
    const cal = document.getElementById('calendar');

    if (view === 'day') {
      renderDay(cal, start, events);
      document.getElementById('range-label').textContent =
        `${DAYS[start.getDay()]}, ${MONTHS[start.getMonth()]} ${start.getDate()}, ${start.getFullYear()}`;
    } else if (view === 'week') {
      renderWeek(cal, start, end, events);
      document.getElementById('range-label').textContent =
        `${MONTHS[start.getMonth()]} ${start.getDate()} – ${MONTHS[end.getMonth()]} ${end.getDate()}, ${end.getFullYear()}`;
    } else {
      renderMonth(cal, start, end, events);
      document.getElementById('range-label').textContent =
        `${MONTHS[cursor.getMonth()]} ${cursor.getFullYear()}`;
    }
  }

  function eventsByDate(events) {
    const map = {};
    for (const e of events) {
      if (!map[e.date]) map[e.date] = [];
      map[e.date].push(e);
    }
    return map;
  }

  function chip(e) {
    const d = document.createElement('div');
    d.className = 'event-chip';
    d.title = `${e.start_time}–${e.end_time}: ${e.title}`;
    d.textContent = `${e.start_time} ${e.title}`;
    d.addEventListener('click', () => openDetail(e));
    return d;
  }

  function renderDay(cal, date, events) {
    cal.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'day-view';
    const byHour = {};
    for (const e of events) {
      const h = parseInt(e.start_time.split(':')[0], 10);
      if (!byHour[h]) byHour[h] = [];
      byHour[h].push(e);
    }
    for (let h = 0; h < 24; h++) {
      const row = document.createElement('div');
      row.className = 'hour-row';
      const label = document.createElement('div');
      label.className = 'hour-label';
      label.textContent = h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`;
      const evs = document.createElement('div');
      evs.className = 'hour-events';
      for (const e of (byHour[h] || [])) evs.appendChild(chip(e));
      row.appendChild(label);
      row.appendChild(evs);
      wrap.appendChild(row);
    }
    cal.appendChild(wrap);
  }

  function renderWeek(cal, start, end, events) {
    cal.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'week-grid';

    // corner
    const corner = document.createElement('div');
    corner.className = 'cell header';
    grid.appendChild(corner);

    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i);
      days.push(d);
      const h = document.createElement('div');
      h.className = 'cell header';
      h.textContent = `${DAYS[d.getDay()]} ${d.getDate()}`;
      if (isToday(d)) h.style.color = '#3b82f6';
      grid.appendChild(h);
    }

    const map = eventsByDate(events);

    for (let h = 0; h < 24; h++) {
      const label = document.createElement('div');
      label.className = 'cell hour-label';
      label.textContent = h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`;
      grid.appendChild(label);

      for (const d of days) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        const dayEvs = (map[fmt(d)] || []).filter(e => parseInt(e.start_time.split(':')[0], 10) === h);
        for (const e of dayEvs) cell.appendChild(chip(e));
        grid.appendChild(cell);
      }
    }

    cal.appendChild(grid);
  }

  function renderMonth(cal, start, end, events) {
    cal.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'month-grid';

    for (const d of DAYS) {
      const h = document.createElement('div');
      h.className = 'header';
      h.textContent = d;
      grid.appendChild(h);
    }

    const map = eventsByDate(events);

    // leading blanks
    const firstDay = start.getDay();
    for (let i = 0; i < firstDay; i++) {
      const prev = addDays(start, -(firstDay - i));
      const cell = document.createElement('div');
      cell.className = 'day-cell other-month';
      const num = document.createElement('div');
      num.className = 'day-num';
      num.textContent = prev.getDate();
      cell.appendChild(num);
      grid.appendChild(cell);
    }

    let d = new Date(start);
    while (d <= end) {
      const cell = document.createElement('div');
      cell.className = 'day-cell';
      const num = document.createElement('div');
      num.className = isToday(d) ? 'day-num today' : 'day-num';
      num.textContent = d.getDate();
      cell.appendChild(num);
      for (const e of (map[fmt(d)] || [])) cell.appendChild(chip(e));
      grid.appendChild(cell);
      d = addDays(d, 1);
    }

    // trailing blanks
    const lastDay = end.getDay();
    for (let i = lastDay + 1; i < 7; i++) {
      const cell = document.createElement('div');
      cell.className = 'day-cell other-month';
      grid.appendChild(cell);
    }

    cal.appendChild(grid);
  }

  // ---- Modal ----
  let editingId = null;

  function openNew(dateStr) {
    editingId = null;
    document.getElementById('modal-title').textContent = 'New Event';
    document.getElementById('f-title').value = '';
    document.getElementById('f-date').value = dateStr || fmt(cursor);
    document.getElementById('f-start').value = '';
    document.getElementById('f-end').value = '';
    document.getElementById('f-desc').value = '';
    document.getElementById('error-msg').textContent = '';
    document.getElementById('btn-delete').style.display = 'none';
    document.getElementById('modal-overlay').classList.add('open');
  }

  function openDetail(e) {
    editingId = e.id;
    document.getElementById('modal-title').textContent = e.title;
    document.getElementById('f-title').value = e.title;
    document.getElementById('f-date').value = e.date;
    document.getElementById('f-start').value = e.start_time;
    document.getElementById('f-end').value = e.end_time;
    document.getElementById('f-desc').value = e.description || '';
    document.getElementById('error-msg').textContent = '';
    document.getElementById('btn-delete').style.display = '';
    document.getElementById('modal-overlay').classList.add('open');
  }

  function closeModal() {
    document.getElementById('modal-overlay').classList.remove('open');
  }

  // ---- Nav ----
  function navigate(dir) {
    if (view === 'day') cursor = addDays(cursor, dir);
    else if (view === 'week') cursor = addDays(cursor, dir * 7);
    else { cursor.setMonth(cursor.getMonth() + dir); }
    render();
  }

  // ---- Wire up ----
  document.getElementById('btn-prev').addEventListener('click', () => navigate(-1));
  document.getElementById('btn-next').addEventListener('click', () => navigate(1));
  document.getElementById('btn-today').addEventListener('click', () => {
    cursor = new Date(); cursor.setHours(0, 0, 0, 0); render();
  });

  ['day', 'week', 'month'].forEach(v => {
    document.getElementById(`btn-${v}`).addEventListener('click', () => {
      view = v;
      document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
      document.getElementById(`btn-${v}`).classList.add('active');
      render();
    });
  });

  document.getElementById('btn-new').addEventListener('click', () => openNew());
  document.getElementById('btn-cancel').addEventListener('click', closeModal);
  document.getElementById('modal-overlay').addEventListener('click', e => {
    if (e.target === document.getElementById('modal-overlay')) closeModal();
  });

  document.getElementById('btn-delete').addEventListener('click', async () => {
    if (editingId == null) return;
    await deleteEvent(editingId);
    closeModal();
    render();
  });

  document.getElementById('btn-save').addEventListener('click', async () => {
    const data = {
      title: document.getElementById('f-title').value.trim(),
      date: document.getElementById('f-date').value,
      start_time: document.getElementById('f-start').value,
      end_time: document.getElementById('f-end').value,
      description: document.getElementById('f-desc').value.trim(),
    };
    const errEl = document.getElementById('error-msg');
    const r = await createEvent(data);
    if (r.ok) {
      closeModal();
      render();
    } else {
      const body = await r.json().catch(() => ({}));
      errEl.textContent = body.error || 'Failed to save event.';
    }
  });

  render();
})();
