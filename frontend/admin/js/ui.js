// ============================================================
//  Blue Carbon MRV — Admin Dashboard
//  File: frontend/admin/js/ui.js
//  Navigation, Modals, Toast notifications
// ============================================================

// ── Page Info ─────────────────────────────────────────────────
const PAGE_INFO = {
  dashboard:  { title:'Dashboard',           sub:'Platform overview & analytics' },
  uploads:    { title:'Upload Review Queue', sub:'Photos submitted by field workers' },
  projects:   { title:'All Projects',        sub:'Manage restoration projects' },
  credits:    { title:'Carbon Credits',      sub:'BCT tokens minted on blockchain' },
  blockchain: { title:'Blockchain Explorer', sub:'All on-chain transactions' },
  contract:   { title:'Smart Contract',      sub:'BlueCarbonToken deployment & status' },
  map:        { title:'Map View',            sub:'Geographic distribution of projects' },
  users:      { title:'Users',               sub:'All registered accounts' },
};

// ── Navigation ────────────────────────────────────────────────
function gotoPage(id, navEl) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-'+id).classList.add('active');
  if (navEl) navEl.classList.add('active');

  const info = PAGE_INFO[id] || { title:id, sub:'' };
  document.getElementById('topbar-title').textContent = info.title;
  document.getElementById('topbar-sub').textContent   = info.sub;

  const handlers = {
    dashboard:  loadDashboard,
    uploads:    renderUploads,
    projects:   renderProjects,
    credits:    renderCredits,
    blockchain: renderBlockchain,
    contract:   renderContract,
    map:        renderMap,
    users:      renderUsers,
  };
  if (handlers[id]) handlers[id]();
}

// ── Nav Badges ────────────────────────────────────────────────
function updateNavBadges() {
  const pending   = DB.images().filter(i => i.status === 'pending_review').length;
  const pendProj  = DB.projects().filter(p => p.status === 'pending').length;
  const minted    = DB.credits().length;
  document.getElementById('nb-uploads').textContent = pending;
  document.getElementById('nb-pending').textContent = pendProj;
  document.getElementById('nb-minted').textContent  = minted;
}

// ── Modals ────────────────────────────────────────────────────
function openModal(id)  { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.modal-bg').forEach(b => {
    b.addEventListener('click', e => {
      if (e.target === b) b.classList.remove('open');
    });
  });
});

// ── Toast ─────────────────────────────────────────────────────
function toast(msg, type = 'success') {
  const stack = document.getElementById('toasts');
  const el    = document.createElement('div');
  el.className = `toast ${type}`;
  const icons  = { success:'✅', error:'❌', info:'ℹ️', warn:'⚠️' };
  el.innerHTML = `<span>${icons[type]||'ℹ️'}</span><span>${msg}</span>`;
  stack.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 230);
  }, 3800);
}

// ── Eco Icon ──────────────────────────────────────────────────
function ecoIcon(t) {
  return t === 'MANGROVE' ? '🌳' : t === 'SEAGRASS' ? '🌿' : '🏝️';
}

// ── Lightbox ──────────────────────────────────────────────────
function openLightbox(src) {
  document.getElementById('lb-img').src = src;
  document.getElementById('lightbox').classList.add('open');
}
function closeLightbox() {
  document.getElementById('lightbox').classList.remove('open');
}

// ── Cross-tab Sync ────────────────────────────────────────────
window.addEventListener('storage', e => {
  if (currentUser && e.key?.startsWith(STORE_KEY)) {
    updateNavBadges();
    if (document.getElementById('page-dashboard').classList.contains('active')) loadDashboard();
    if (document.getElementById('page-uploads').classList.contains('active'))   renderUploads();
  }
});
