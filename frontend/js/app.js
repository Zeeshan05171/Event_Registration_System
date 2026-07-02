/* ══════════════════════════════════════════════════════
   EVENTHUB PAKISTAN — Frontend Application
   Talks to Django REST API at /api/
   ══════════════════════════════════════════════════════ */

'use strict';

/* ── Config ────────────────────────────────────────────── */
const API = '/api';

/* ── State ─────────────────────────────────────────────── */
const state = {
  view       : 'home',
  user       : null,
  token      : null,
  events     : [],
  categories : [],
  registrations: [],
  filters    : { search: '', category: '', status: '', is_free: false, is_online: false, ordering: 'start_datetime' },
};

/* ── Persist auth across page reloads ─────────────────── */
function saveAuth()    { localStorage.setItem('eh_token', state.token || ''); localStorage.setItem('eh_user', JSON.stringify(state.user || null)); }
function clearAuth()   { localStorage.removeItem('eh_token'); localStorage.removeItem('eh_user'); }
function loadAuth() {
  state.token = localStorage.getItem('eh_token') || null;
  try { state.user = JSON.parse(localStorage.getItem('eh_user')) || null; } catch { state.user = null; }
}

/* ══════════════════════════════════════════════════════
   API HELPERS
══════════════════════════════════════════════════════ */
async function request(method, path, body = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (state.token) headers['Authorization'] = `Token ${state.token}`;
  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${API}${path}`, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = extractError(data);
    throw new Error(msg);
  }
  return data;
}
const get  = (p)    => request('GET',    p);
const post = (p, b) => request('POST',   p, b);
const patch= (p, b) => request('PATCH',  p, b);

function extractError(data) {
  if (typeof data === 'string') return data;
  if (data.detail) return data.detail;
  if (data.error)  return data.error;
  const vals = Object.values(data);
  if (vals.length) {
    const first = vals[0];
    return Array.isArray(first) ? first[0] : String(first);
  }
  return 'Something went wrong. Please try again.';
}

/* ══════════════════════════════════════════════════════
   UTILITIES
══════════════════════════════════════════════════════ */
function esc(str) {
  const d = document.createElement('div');
  d.textContent = str ?? '';
  return d.innerHTML;
}
function $(id) { return document.getElementById(id); }
function fmt(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-PK', { weekday:'short', year:'numeric', month:'short', day:'numeric' });
}
function fmtTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-PK', { hour:'2-digit', minute:'2-digit' });
}
function fmtFull(iso) { return iso ? `${fmt(iso)} · ${fmtTime(iso)}` : '—'; }
function daysUntil(iso) {
  const d = Math.ceil((new Date(iso) - Date.now()) / 86400000);
  if (d < 0)  return 'Past';
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  return `In ${d} days`;
}
function capColor(pct) {
  return pct >= 90 ? '#EF4444' : pct >= 70 ? '#F59E0B' : '#10B981';
}
function initials(user) {
  if (!user) return '?';
  const n = `${user.first_name || ''} ${user.last_name || ''}`.trim();
  if (n) return n.split(' ').map(p => p[0]).join('').toUpperCase().slice(0,2);
  return (user.username || '?')[0].toUpperCase();
}

/* ══════════════════════════════════════════════════════
   VIEWS
══════════════════════════════════════════════════════ */
const VIEWS = ['viewHome', 'viewEvents', 'viewTickets'];

function switchView(name) {
  state.view = name;
  const map = { home: 'viewHome', events: 'viewEvents', tickets: 'viewTickets' };
  const id = map[name] || name;
  VIEWS.forEach(v => $(v)?.classList.toggle('hidden', v !== id));

  // Nav active state
  document.querySelectorAll('.nav-link').forEach(b => {
    b.classList.toggle('active', b.dataset.view === name);
  });

  // Scroll to top
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Load data for view
  if (name === 'home')   loadHomeData();
  if (name === 'events') loadEvents();
  if (name === 'tickets') {
    if (!state.user) { openAuth('login'); return; }
    loadMyTickets();
  }
}

/* ══════════════════════════════════════════════════════
   HOME
══════════════════════════════════════════════════════ */
async function loadHomeData() {
  loadStats();
  loadCategories();
  loadFeaturedEvents();
  populateHeroTicket();
}

async function loadStats() {
  try {
    const data = await get('/stats/');
    $('hs-events').textContent = data.total_events;
    $('hs-open').textContent   = data.upcoming_events;
    $('hs-users').textContent  = data.total_users;
    $('hs-regs').textContent   = data.total_registrations;
  } catch {}
}

async function loadCategories() {
  try {
    state.categories = await get('/categories/');
    renderCatsGrid();
    renderCategoryChips();
  } catch {}
}

function renderCatsGrid() {
  const grid = $('catsGrid');
  if (!grid) return;
  const icons = { cpu: cpuIcon, briefcase: briefcaseIcon, heart: heartIcon, feather: featherIcon, book: bookIcon, zap: zapIcon };
  grid.innerHTML = state.categories.map(c => `
    <div class="cat-card" data-cat="${esc(c.slug)}" role="button" tabindex="0" aria-label="${esc(c.name)}">
      <div class="cat-icon" style="background:${esc(c.color)}18; color:${esc(c.color)};">
        ${icons[c.icon] || gridIcon}
      </div>
      <div class="cat-name">${esc(c.name)}</div>
      <div class="cat-count">${c.event_count} upcoming</div>
    </div>
  `).join('');
  grid.querySelectorAll('.cat-card').forEach(card => {
    card.addEventListener('click', () => {
      state.filters.category = card.dataset.cat;
      switchView('events');
    });
    card.addEventListener('keydown', e => { if (e.key === 'Enter') card.click(); });
  });
}

async function loadFeaturedEvents() {
  try {
    const data = await get('/events/?featured=true&status=upcoming&ordering=start_datetime');
    const events = (data.results || data).slice(0, 3);
    const grid = $('featuredGrid');
    if (!grid) return;
    grid.innerHTML = events.length
      ? events.map(ev => eventCardHtml(ev)).join('')
      : '<p style="color:var(--ink-3);font-size:14px;">No featured events right now.</p>';
    attachCardListeners(grid);
  } catch {}
}

async function populateHeroTicket() {
  try {
    const data = await get('/events/?status=upcoming&ordering=start_datetime');
    const ev = (data.results || data)[0];
    if (!ev) return;
    $('tpEvent').textContent = ev.title.length > 30 ? ev.title.slice(0, 29) + '…' : ev.title;
    $('tpDate').textContent  = fmt(ev.start_datetime);
    $('tpVenue').textContent = ev.venue.length > 28 ? ev.venue.slice(0,27)+'…' : ev.venue;
    $('tpSeats').textContent = `${ev.available_slots} of ${ev.capacity}`;
    $('tpNo').textContent    = `EH-${String(ev.id).padStart(7,'0')}`;
    generateBarcode();
  } catch {}
}

function generateBarcode() {
  const bars = $('bcBars');
  if (!bars) return;
  const heights = [16,28,20,36,14,30,24,18,32,22,28,16,34,20,26,14,30,18,28,22];
  bars.innerHTML = heights.map(h =>
    `<div style="width:3px;height:${h}px;background:var(--ink);border-radius:1px;"></div>`
  ).join('');
}

/* ══════════════════════════════════════════════════════
   EVENTS
══════════════════════════════════════════════════════ */
async function loadEvents() {
  const spinner = $('eventsSpinner');
  const grid    = $('eventsGrid');
  const empty   = $('eventsEmpty');
  const countEl = $('resultsCount');

  spinner?.classList.remove('hidden');
  grid.innerHTML = '';
  empty?.classList.add('hidden');

  const p = new URLSearchParams();
  if (state.filters.search)   p.set('search',   state.filters.search);
  if (state.filters.category) p.set('category', state.filters.category);
  if (state.filters.status)   p.set('status',   state.filters.status);
  if (state.filters.is_free)  p.set('is_free',  'true');
  if (state.filters.is_online)p.set('is_online','true');
  if (state.filters.ordering) p.set('ordering', state.filters.ordering);

  try {
    const data = await get(`/events/?${p.toString()}`);
    state.events = data.results || data;
    spinner?.classList.add('hidden');

    const count = data.count ?? state.events.length;
    if (countEl) countEl.textContent = `${count} event${count !== 1 ? 's' : ''}`;

    if (!state.events.length) {
      empty?.classList.remove('hidden');
    } else {
      grid.innerHTML = state.events.map(ev => eventCardHtml(ev)).join('');
      attachCardListeners(grid);
    }
  } catch (e) {
    spinner?.classList.add('hidden');
    grid.innerHTML = `<p class="form-error" style="display:block">${esc(e.message)}</p>`;
  }
}

/* ── Category chips ──────────────────────────────────── */
function renderCategoryChips() {
  const wrap = $('categoryChips');
  if (!wrap) return;
  wrap.innerHTML = `<button class="chip ${!state.filters.category ? 'chip-active' : ''}" data-cat="">All</button>` +
    state.categories.map(c =>
      `<button class="chip ${state.filters.category === c.slug ? 'chip-active' : ''}" data-cat="${esc(c.slug)}">${esc(c.name)}</button>`
    ).join('');
  wrap.querySelectorAll('.chip').forEach(btn => {
    btn.addEventListener('click', () => {
      state.filters.category = btn.dataset.cat;
      wrap.querySelectorAll('.chip').forEach(b => b.classList.remove('chip-active'));
      btn.classList.add('chip-active');
      loadEvents();
    });
  });
}

/* ── Event card ──────────────────────────────────────── */
function statusBadge(status) {
  const map = {
    upcoming:  ['badge-green',  'Upcoming'],
    ongoing:   ['badge-amber',  'Live'],
    completed: ['badge-gray',   'Completed'],
    cancelled: ['badge-red',    'Cancelled'],
  };
  const [cls, label] = map[status] || ['badge-gray', status];
  return `<span class="badge ${cls}">${label}</span>`;
}

function eventCardHtml(ev) {
  const pct      = ev.fill_percent ?? 0;
  const barClr   = capColor(pct);
  const isReg    = state.registrations.some(r => r.event?.id === ev.id && r.status === 'confirmed');

  let actionBtn;
  if (isReg) {
    actionBtn = `<button class="btn btn-sm" style="background:var(--green-bg);color:#059669;border:1.5px solid #A7F3D0;cursor:default;" disabled>✓ Registered</button>`;
  } else if (ev.is_registration_open) {
    actionBtn = `<button class="btn btn-primary btn-sm ev-reg-btn" data-id="${ev.id}">Register</button>`;
  } else {
    actionBtn = `<button class="btn btn-ghost btn-sm" disabled>Closed</button>`;
  }

  return `
  <article class="event-card" data-slug="${esc(ev.slug)}" data-id="${ev.id}" role="button" tabindex="0" aria-label="${esc(ev.title)}">
    <div class="card-accent-bar" style="background:${esc(ev.cover_color || ev.category?.color || '#6366F1')};"></div>
    <div class="card-body">
      <div class="card-meta-row">
        <div class="card-badges">
          <span class="badge" style="background:${esc(ev.category?.color || '#6366F1')}18;color:${esc(ev.category?.color || '#6366F1')};border:1px solid ${esc(ev.category?.color || '#6366F1')}33;">
            ${esc(ev.category?.name || 'Uncategorized')}
          </span>
          ${ev.is_free   ? '<span class="badge badge-free">Free</span>' : ''}
          ${ev.is_online ? '<span class="badge badge-online">Online</span>' : ''}
        </div>
        ${statusBadge(ev.status)}
      </div>

      <h3 class="card-title">${esc(ev.title)}</h3>
      <p class="card-desc">${esc(ev.description)}</p>

      <div class="card-info">
        <div class="card-info-row">
          ${calIcon}
          <strong>${fmt(ev.start_datetime)}</strong>
          <span>· ${daysUntil(ev.start_datetime)}</span>
        </div>
        <div class="card-info-row">
          ${ev.is_online ? wifiIcon : pinIcon}
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(ev.venue)}${ev.city && !ev.is_online ? ` · ${esc(ev.city)}` : ''}</span>
        </div>
      </div>

      <div class="cap-wrap">
        <div class="cap-labels">
          <span>${ev.registered_count} registered</span>
          <span style="color:${barClr};font-weight:700;">${ev.available_slots} left</span>
        </div>
        <div class="cap-track">
          <div class="cap-fill" style="width:${pct}%;background:${barClr};"></div>
        </div>
      </div>

      <div class="card-footer">
        <span class="card-price ${ev.is_free ? 'free' : ''}">
          ${ev.is_free ? 'Free' : `PKR ${parseInt(ev.ticket_price).toLocaleString()}`}
        </span>
        <div class="card-actions">
          <button class="btn btn-ghost btn-sm ev-detail-btn" data-slug="${esc(ev.slug)}">Details</button>
          ${actionBtn}
        </div>
      </div>
    </div>
  </article>`;
}

function attachCardListeners(container) {
  container.querySelectorAll('.ev-detail-btn').forEach(btn => {
    btn.addEventListener('click', e => { e.stopPropagation(); openEventDetail(btn.dataset.slug); });
  });
  container.querySelectorAll('.ev-reg-btn').forEach(btn => {
    btn.addEventListener('click', e => { e.stopPropagation(); handleRegister(parseInt(btn.dataset.id)); });
  });
  container.querySelectorAll('.event-card').forEach(card => {
    card.addEventListener('click', () => openEventDetail(card.dataset.slug));
    card.addEventListener('keydown', e => { if (e.key === 'Enter') openEventDetail(card.dataset.slug); });
  });
}

/* ══════════════════════════════════════════════════════
   EVENT DETAIL MODAL
══════════════════════════════════════════════════════ */
async function openEventDetail(slug) {
  const overlay = $('detailOverlay');
  const content = $('detailContent');
  content.innerHTML = `<div class="spinner-wrap"><div class="spinner"></div><span>Loading…</span></div>`;
  overlay.classList.remove('hidden');

  try {
    const ev  = await get(`/events/${slug}/`);
    const pct = ev.fill_percent ?? 0;
    const barClr = capColor(pct);

    let regBanner = '';
    let reg = null;
    if (state.user) {
      try {
        const r = await get(`/events/${slug}/check_registration/`);
        if (r && r.ticket_number) {
          reg = r;
          regBanner = `
          <div class="confirmed-banner">
            <div class="confirmed-banner-title">✓ You're registered for this event</div>
            <div class="confirmed-banner-ticket">Ticket: <code>${esc(r.ticket_number)}</code></div>
            <div class="confirmed-banner-date">Registered on ${fmtFull(r.registered_at)}</div>
          </div>`;
        }
      } catch {}
    }

    const isReg = !!reg;
    let mainBtn;
    if (isReg) {
      mainBtn = `<button class="btn btn-danger-ghost" id="detailCancelBtn" data-reg-id="${reg.id}">Cancel Registration</button>`;
    } else if (ev.is_registration_open) {
      mainBtn = `<button class="btn btn-primary" id="detailRegBtn" data-id="${ev.id}">Register Now</button>`;
    } else {
      mainBtn = `<button class="btn btn-ghost" disabled>Registration Closed</button>`;
    }

    content.innerHTML = `
      <div class="detail-cover" style="background:${esc(ev.cover_color || '#1a1a2e')};">
        <div class="detail-cover-overlay"></div>
        <div class="detail-cover-content">
          <div class="detail-cover-badges">
            <span class="badge" style="background:rgba(255,255,255,.15);color:#fff;border:1px solid rgba(255,255,255,.25);">${esc(ev.category?.name || '')}</span>
            ${statusBadge(ev.status)}
            ${ev.is_free   ? '<span class="badge badge-free">Free</span>' : ''}
            ${ev.is_online ? '<span class="badge badge-online">Online</span>' : ''}
          </div>
          <h2 class="detail-cover-title">${esc(ev.title)}</h2>
        </div>
      </div>

      <div class="detail-body">
        ${regBanner}

        <div class="detail-section">
          <div class="detail-section-label">About this event</div>
          <p class="detail-desc">${esc(ev.description)}</p>
        </div>

        <div class="detail-section">
          <div class="detail-section-label">Event details</div>
          <div class="detail-grid">
            <div class="detail-info-box">
              <div class="dib-label">${calIcon} Date & Time</div>
              <div class="dib-val">${fmt(ev.start_datetime)}</div>
              <div style="font-size:13px;color:var(--ink-3);margin-top:3px;">${fmtTime(ev.start_datetime)} — ${fmtTime(ev.end_datetime)}</div>
            </div>
            <div class="detail-info-box">
              <div class="dib-label">${pinIcon} Location</div>
              <div class="dib-val">${esc(ev.venue)}</div>
              <div style="font-size:13px;color:var(--ink-3);margin-top:3px;">${esc(ev.city)}</div>
            </div>
            <div class="detail-info-box">
              <div class="dib-label">${usersIcon} Capacity</div>
              <div class="dib-val">${ev.registered_count} / ${ev.capacity} registered</div>
              <div class="cap-track" style="margin-top:8px;height:5px;">
                <div class="cap-fill" style="width:${pct}%;background:${barClr};"></div>
              </div>
            </div>
            <div class="detail-info-box">
              <div class="dib-label">${tagIcon} Price</div>
              <div class="dib-val ${ev.is_free ? 'free' : ''}" style="${ev.is_free ? 'color:var(--green)' : ''}">
                ${ev.is_free ? 'Free' : `PKR ${parseInt(ev.ticket_price).toLocaleString()}`}
              </div>
            </div>
            <div class="detail-info-box">
              <div class="dib-label">${clockIcon} Registration closes</div>
              <div class="dib-val">${fmt(ev.registration_deadline)}</div>
            </div>
            <div class="detail-info-box">
              <div class="dib-label">${userIcon} Organizer</div>
              <div class="dib-val">${esc(ev.organizer?.full_name || ev.organizer?.username || '—')}</div>
            </div>
          </div>
        </div>

        ${ev.tags ? `
        <div class="detail-section">
          <div class="detail-section-label">Topics</div>
          <div class="tags-wrap">
            ${ev.tags.split(',').map(t => `<span class="tag">${esc(t.trim())}</span>`).join('')}
          </div>
        </div>` : ''}

        ${ev.is_online && ev.online_link ? `
        <div class="detail-section">
          <div class="detail-section-label">Online access</div>
          <a href="${esc(ev.online_link)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="display:inline-flex;">
            ${wifiIcon} Join Online Link
          </a>
        </div>` : ''}

        <div class="detail-actions">
          <button class="btn btn-ghost" data-close="detailOverlay">Close</button>
          ${mainBtn}
        </div>
      </div>
    `;

    // Wire up buttons
    const regBtn = $('detailRegBtn');
    if (regBtn) regBtn.addEventListener('click', async () => {
      await handleRegister(parseInt(regBtn.dataset.id));
      openEventDetail(slug);
    });

    const cancelBtn = $('detailCancelBtn');
    if (cancelBtn) cancelBtn.addEventListener('click', async () => {
      await handleCancelRegistration(parseInt(cancelBtn.dataset.regId));
      openEventDetail(slug);
    });

  } catch (e) {
    content.innerHTML = `<div class="detail-body"><p class="form-error" style="display:block">${esc(e.message)}</p></div>`;
  }
}

/* ══════════════════════════════════════════════════════
   REGISTRATION ACTIONS
══════════════════════════════════════════════════════ */
async function handleRegister(eventId) {
  if (!state.user) { openAuth('login'); return; }
  try {
    const reg = await post('/registrations/', { event_id: eventId });
    state.registrations.push(reg);
    toast('Registered!', `Ticket: ${reg.ticket_number}`, 'success');
    await loadEvents();
    return reg;
  } catch (e) {
    toast('Registration failed', e.message, 'error');
    throw e;
  }
}

async function handleCancelRegistration(regId) {
  try {
    const res = await post(`/registrations/${regId}/cancel/`);
    state.registrations = state.registrations.map(r =>
      r.id === regId ? { ...r, status: 'cancelled' } : r
    );
    toast('Registration cancelled', res.ticket ? `Ticket ${res.ticket} has been cancelled.` : '', 'info');
    await loadEvents();
    if (state.view === 'tickets') loadMyTickets();
  } catch (e) {
    toast('Error', e.message, 'error');
  }
}

/* ══════════════════════════════════════════════════════
   MY TICKETS
══════════════════════════════════════════════════════ */
async function loadMyTickets() {
  const list = $('ticketsList');
  list.innerHTML = `<div class="spinner-wrap"><div class="spinner"></div><span>Loading tickets…</span></div>`;

  try {
    const data = await get('/auth/profile/');
    const u    = data.user;
    const regs = data.registrations;
    state.registrations = regs;

    // Update profile card
    $('profileAvatar').textContent = initials(u);
    $('profileName').textContent   = u.full_name || u.username;
    $('profileEmail').textContent  = u.email;
    const active = regs.filter(r => r.status === 'confirmed').length;
    $('psConfirmed').textContent   = active;
    $('psTotal').textContent       = regs.length;

    if (!regs.length) {
      list.innerHTML = `
        <div class="empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M8 3v4M16 3v4"/></svg>
          <h3>No tickets yet</h3>
          <p>Browse events and register for something that interests you.</p>
        </div>`;
      return;
    }

    list.innerHTML = regs.map(r => ticketCardHtml(r)).join('');

    list.querySelectorAll('.cancel-reg-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Cancel this registration?')) return;
        await handleCancelRegistration(parseInt(btn.dataset.id));
      });
    });
    list.querySelectorAll('.view-event-btn').forEach(btn => {
      btn.addEventListener('click', () => openEventDetail(btn.dataset.slug));
    });
  } catch (e) {
    list.innerHTML = `<div class="empty-state"><h3>Error</h3><p>${esc(e.message)}</p></div>`;
  }
}

function ticketCardHtml(reg) {
  const ev       = reg.event;
  const canCancel= reg.status === 'confirmed' && ev && new Date(ev.start_datetime) > new Date();
  return `
  <div class="ticket-card">
    <div class="ticket-card-head">
      <div>
        <div class="ticket-event-title">${esc(ev?.title || '—')}</div>
        <div class="ticket-event-meta">
          ${ev ? `${fmt(ev.start_datetime)} · ${esc(ev.is_online ? 'Online' : ev.city || ev.venue)}` : ''}
        </div>
      </div>
      <span class="ticket-status ${reg.status}">${reg.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}</span>
    </div>
    <div class="ticket-card-foot">
      <span class="ticket-number">${esc(reg.ticket_number)}</span>
      <div style="display:flex;gap:8px;align-items:center;">
        ${ev ? `<button class="btn btn-ghost btn-sm view-event-btn" data-slug="${esc(ev.slug)}">View event</button>` : ''}
        ${canCancel ? `<button class="btn btn-danger-ghost btn-sm cancel-reg-btn" data-id="${reg.id}">Cancel</button>` : ''}
      </div>
    </div>
  </div>`;
}

/* ══════════════════════════════════════════════════════
   AUTH
══════════════════════════════════════════════════════ */
let authMode = 'login';

function openAuth(mode = 'login') {
  authMode = mode;
  setAuthTab(mode);
  $('loginError').classList.add('hidden');
  $('registerError').classList.add('hidden');
  $('authOverlay').classList.remove('hidden');
}

function setAuthTab(mode) {
  authMode = mode;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === mode));
  $('loginForm').classList.toggle('hidden', mode !== 'login');
  $('registerForm').classList.toggle('hidden', mode !== 'register');
}

async function handleLogin(e) {
  e.preventDefault();
  const btn = $('loginBtn');
  const errEl = $('loginError');
  errEl.classList.add('hidden');
  btn.disabled = true; btn.textContent = 'Signing in…';
  try {
    const data = await post('/auth/login/', {
      username: $('loginUsername').value.trim(),
      password: $('loginPassword').value,
    });
    state.user  = data.user;
    state.token = data.token;
    saveAuth();
    $('authOverlay').classList.add('hidden');
    renderHeader();
    updateNavVisibility();
    await loadMyRegistrations();
    toast('Welcome back!', `Signed in as ${data.user.full_name || data.user.username}.`, 'success');
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
  btn.disabled = false; btn.textContent = 'Sign in';
}

async function handleAccountRegister(e) {
  e.preventDefault();
  const btn   = $('registerBtn');
  const errEl = $('registerError');
  errEl.classList.add('hidden');

  const username  = $('regUsername').value.trim();
  const email     = $('regEmail').value.trim();
  const password  = $('regPassword').value;
  const password2 = $('regPassword2').value;

  if (!username || !email || !password) {
    errEl.textContent = 'Username, email and password are required.';
    errEl.classList.remove('hidden'); return;
  }
  if (password !== password2) {
    errEl.textContent = 'Passwords do not match.';
    errEl.classList.remove('hidden'); return;
  }

  btn.disabled = true; btn.textContent = 'Creating account…';
  try {
    const data = await post('/auth/register/', {
      username,
      email,
      first_name: $('regFirstName').value.trim(),
      last_name:  $('regLastName').value.trim(),
      password,
      password2,
    });
    state.user  = data.user;
    state.token = data.token;
    saveAuth();
    $('authOverlay').classList.add('hidden');
    renderHeader();
    updateNavVisibility();
    toast('Account created!', `Welcome, ${data.user.full_name || data.user.username}!`, 'success');
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
  btn.disabled = false; btn.textContent = 'Create account';
}

async function handleLogout() {
  try { await post('/auth/logout/'); } catch {}
  state.user  = null;
  state.token = null;
  state.registrations = [];
  clearAuth();
  renderHeader();
  updateNavVisibility();
  if (state.view === 'tickets') switchView('home');
  toast('Signed out', 'See you next time.', 'info');
}

async function loadMyRegistrations() {
  if (!state.user || !state.token) return;
  try {
    const data = await get('/registrations/');
    state.registrations = Array.isArray(data) ? data : (data.results || []);
  } catch {}
}

/* ══════════════════════════════════════════════════════
   CREATE EVENT
══════════════════════════════════════════════════════ */
function openCreateEvent() {
  if (!state.user) { openAuth('login'); return; }
  // Populate category select
  const sel = $('ceCategory');
  sel.innerHTML = state.categories.map(c =>
    `<option value="${c.id}">${esc(c.name)}</option>`
  ).join('');
  $('createOverlay').classList.remove('hidden');
}

async function handleCreateEvent(e) {
  e.preventDefault();
  const btn   = $('createBtn');
  const errEl = $('createError');
  errEl.classList.add('hidden');

  const title    = $('ceTitle').value.trim();
  const desc     = $('ceDesc').value.trim();
  const venue    = $('ceVenue').value.trim();
  const start    = $('ceStart').value;
  const deadline = $('ceDeadline').value;

  if (!title || !desc || !venue || !start || !deadline) {
    errEl.textContent = 'Please fill in all required fields.';
    errEl.classList.remove('hidden'); return;
  }

  const payload = {
    title,
    description: desc,
    category:    parseInt($('ceCategory').value),
    venue,
    city:        $('ceCity').value.trim() || 'Islamabad',
    start_datetime:        start,
    end_datetime:          $('ceEnd').value || start,
    registration_deadline: deadline,
    capacity:     parseInt($('ceCapacity').value) || 100,
    ticket_price: parseFloat($('cePrice').value) || 0,
    tags:         $('ceTags').value.trim(),
    is_online:    $('ceOnline').checked,
  };

  btn.disabled = true; btn.textContent = 'Publishing…';
  try {
    const ev = await post('/events/', payload);
    $('createOverlay').classList.add('hidden');
    $('createForm').reset();
    toast('Event published!', `"${ev.title}" is now live.`, 'success');
    if (state.view === 'events') loadEvents();
    if (state.view === 'home')   loadFeaturedEvents();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
  btn.disabled = false; btn.textContent = 'List event';
}

/* ══════════════════════════════════════════════════════
   HEADER
══════════════════════════════════════════════════════ */
function renderHeader() {
  const actions = $('hdrActions');
  if (state.user) {
    actions.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="createEventBtn">+ List Event</button>
      <div class="user-menu">
        <div class="user-avatar">${initials(state.user)}</div>
        <div class="user-info">
          <div class="user-name-hdr">${esc(state.user.full_name || state.user.username)}</div>
          <div class="user-role">Member</div>
        </div>
      </div>
      <button class="btn btn-ghost btn-sm" id="logoutBtn">Sign out</button>
    `;
    $('createEventBtn').addEventListener('click', openCreateEvent);
    $('logoutBtn').addEventListener('click', handleLogout);
  } else {
    actions.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="hdrSignIn">Sign in</button>
      <button class="btn btn-primary btn-sm" id="hdrSignUp">Get started</button>
    `;
    $('hdrSignIn').addEventListener('click', () => openAuth('login'));
    $('hdrSignUp').addEventListener('click', () => openAuth('register'));
  }
}

function updateNavVisibility() {
  document.querySelectorAll('.nav-link--auth-only').forEach(el => {
    el.classList.toggle('hidden', !state.user);
  });
}

/* ══════════════════════════════════════════════════════
   TOAST
══════════════════════════════════════════════════════ */
let toastTimer;
function toast(title, msg, type = 'success') {
  const el = $('toast');
  const icons = { success: '✓', error: '✕', info: 'i' };
  $('toastIcon').textContent  = icons[type];
  $('toastIcon').className    = `toast-icon ${type}`;
  $('toastTitle').textContent = title;
  $('toastMsg').textContent   = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 4000);
}

/* ══════════════════════════════════════════════════════
   MODAL CLOSE HELPERS
══════════════════════════════════════════════════════ */
function setupModalClose() {
  // Close buttons
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => $(`${btn.dataset.close}`)?.classList.add('hidden'));
  });
  // Click outside modal
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) overlay.classList.add('hidden');
    });
  });
  // Escape key
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden'));
    }
  });
  // Toast close
  $('toastClose').addEventListener('click', () => $('toast').classList.add('hidden'));
}

/* ══════════════════════════════════════════════════════
   FILTER WIRING
══════════════════════════════════════════════════════ */
function setupFilters() {
  let searchTimer;
  $('searchInput')?.addEventListener('input', e => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.filters.search = e.target.value.trim();
      if (state.view === 'events') loadEvents();
    }, 320);
  });
  $('statusFilter')?.addEventListener('change', e => {
    state.filters.status = e.target.value;
    loadEvents();
  });
  $('freeFilter')?.addEventListener('change', e => {
    state.filters.is_free = e.target.checked;
    loadEvents();
  });
  $('onlineFilter')?.addEventListener('change', e => {
    state.filters.is_online = e.target.checked;
    loadEvents();
  });
  $('sortFilter')?.addEventListener('change', e => {
    state.filters.ordering = e.target.value;
    loadEvents();
  });

  function clearFilters() {
    state.filters = { search:'', category:'', status:'', is_free:false, is_online:false, ordering:'start_datetime' };
    if ($('searchInput'))  $('searchInput').value = '';
    if ($('statusFilter')) $('statusFilter').value = '';
    if ($('freeFilter'))   $('freeFilter').checked = false;
    if ($('onlineFilter')) $('onlineFilter').checked = false;
    if ($('sortFilter'))   $('sortFilter').value = 'start_datetime';
    renderCategoryChips();
    loadEvents();
  }
  $('clearAllFilters')?.addEventListener('click', clearFilters);
  $('clearFiltersInline')?.addEventListener('click', clearFilters);

  // Mobile filter toggle
  $('mobileFilterBtn')?.addEventListener('click', () => {
    $('filtersSidebar')?.classList.toggle('open');
  });
}

/* ══════════════════════════════════════════════════════
   SVG ICONS (inline — no external dependency)
══════════════════════════════════════════════════════ */
const calIcon   = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>`;
const pinIcon   = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-7.2-7-12a7 7 0 0 1 14 0c0 4.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>`;
const wifiIcon  = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"/></svg>`;
const usersIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;
const tagIcon   = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>`;
const clockIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>`;
const userIcon  = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;
const gridIcon  = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>`;
const cpuIcon   = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v2M15 2v2M9 20v2M15 20v2M2 9h2M2 15h2M20 9h2M20 15h2"/></svg>`;
const briefcaseIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M12 12v4M10 14h4"/></svg>`;
const heartIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
const featherIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"/><line x1="16" y1="8" x2="2" y2="22"/><line x1="17.5" y1="15" x2="9" y2="15"/></svg>`;
const bookIcon  = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`;
const zapIcon   = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;

/* ══════════════════════════════════════════════════════
   PASSWORD TOGGLE
══════════════════════════════════════════════════════ */
function setupPasswordToggles() {
  document.querySelectorAll('.pw-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const inp = $(btn.dataset.target);
      if (!inp) return;
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });
  });
}

/* ══════════════════════════════════════════════════════
   NAV / VIEW WIRING
══════════════════════════════════════════════════════ */
function setupNav() {
  document.querySelectorAll('[data-view]').forEach(el => {
    el.addEventListener('click', () => switchView(el.dataset.view));
  });
}

/* ══════════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════════ */
async function init() {
  loadAuth();
  setupNav();
  setupModalClose();
  setupFilters();
  setupPasswordToggles();

  // Auth forms
  $('loginForm').addEventListener('submit', handleLogin);
  $('registerForm').addEventListener('submit', handleAccountRegister);
  $('createForm').addEventListener('submit', handleCreateEvent);

  // Auth tab switching
  document.querySelectorAll('.tab').forEach(t => {
    t.addEventListener('click', () => setAuthTab(t.dataset.tab));
  });

  // Hero sign-up button
  $('heroSignUpBtn')?.addEventListener('click', () => {
    if (state.user) switchView('events');
    else openAuth('register');
  });

  renderHeader();
  updateNavVisibility();

  // Load registrations if logged in (for card badge states)
  if (state.user && state.token) {
    await loadMyRegistrations();
  }

  // Show home view
  switchView('home');
}

document.addEventListener('DOMContentLoaded', init);
