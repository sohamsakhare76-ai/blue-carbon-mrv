// ============================================================
//  Blue Carbon MRV — Admin Dashboard
//  File: frontend/admin/js/auth.js
//  Authentication — Login & Register
// ============================================================

const ADMIN_KEY = 'NCCR2024ADMIN';
let currentUser = null;

// ── Show/Hide Panels ──────────────────────────────────────────
function showRegister() {
  document.getElementById('auth-login-panel').style.display    = 'none';
  document.getElementById('auth-register-panel').style.display = 'block';
}

function showLogin() {
  document.getElementById('auth-register-panel').style.display = 'none';
  document.getElementById('auth-login-panel').style.display    = 'block';
  document.getElementById('auth-error').style.display          = 'none';
}

// ── Login ─────────────────────────────────────────────────────
async function doLogin() {
  const email  = document.getElementById('l-email').value.trim().toLowerCase();
  const pass   = document.getElementById('l-pass').value;
  const errEl  = document.getElementById('auth-error');
  errEl.style.display = 'none';

  if (!email || !pass) {
    errEl.textContent   = 'Enter email and password';
    errEl.style.display = 'block';
    return;
  }

  const hash  = await sha256(pass);
  const users = DB.users();
  const u     = users.find(x => x.email === email && x.passHash === hash);

  if (!u) {
    errEl.textContent   = 'Invalid email or password';
    errEl.style.display = 'block';
    return;
  }

  if (!['admin','verifier'].includes(u.role)) {
    errEl.textContent   = 'This portal is for admin and verifiers only. Use the mobile app.';
    errEl.style.display = 'block';
    return;
  }

  currentUser = u;
  launchApp();
}

// ── Register ──────────────────────────────────────────────────
async function doAdminRegister() {
  const name     = document.getElementById('r-name').value.trim();
  const email    = document.getElementById('r-email').value.trim().toLowerCase();
  const pass     = document.getElementById('r-pass').value;
  const role     = document.getElementById('r-role').value;
  const org      = document.getElementById('r-org').value.trim();
  const adminKey = document.getElementById('r-adminkey').value;
  const errEl    = document.getElementById('reg-error');
  errEl.style.display = 'none';

  if (!name || !email || !pass || !adminKey) {
    errEl.textContent = 'All fields required';
    errEl.style.display = 'block';
    return;
  }
  if (pass.length < 8) {
    errEl.textContent = 'Password must be at least 8 characters';
    errEl.style.display = 'block';
    return;
  }
  if (adminKey !== ADMIN_KEY) {
    errEl.textContent = 'Invalid admin key. Contact NCCR system administrator.';
    errEl.style.display = 'block';
    return;
  }

  const users = DB.users();
  if (users.find(u => u.email === email)) {
    errEl.textContent = 'Email already registered';
    errEl.style.display = 'block';
    return;
  }

  const hash   = await sha256(pass);
  const wallet = genAddress();
  const u = {
    id: Date.now(), name, email, passHash: hash,
    role, organisation: org, wallet, bctBalance: 0,
    created: new Date().toISOString()
  };
  users.push(u);
  DB.saveUsers(users);
  currentUser = u;
  launchApp();
  toast(`Welcome, ${name}! Admin account created.`, 'success');
}

// ── Launch App ────────────────────────────────────────────────
function launchApp() {
  document.getElementById('auth-wrap').style.display = 'none';
  document.getElementById('app').style.display       = 'grid';
  document.getElementById('sb-ava').textContent  = currentUser.name[0].toUpperCase();
  document.getElementById('sb-name').textContent = currentUser.name;
  document.getElementById('sb-role').textContent =
    currentUser.role.charAt(0).toUpperCase() + currentUser.role.slice(1);
  tickClock();
  setInterval(tickClock, 1000);
  setInterval(() => {
    updateNavBadges();
    if (document.getElementById('page-dashboard').classList.contains('active')) loadDashboard();
  }, 5000);
  loadDashboard();
}

// ── Logout ────────────────────────────────────────────────────
function doLogout() {
  currentUser = null;
  document.getElementById('app').style.display       = 'none';
  document.getElementById('auth-wrap').style.display = 'flex';
  document.getElementById('l-email').value = '';
  document.getElementById('l-pass').value  = '';
}

// ── Clock ─────────────────────────────────────────────────────
function tickClock() {
  const now = new Date();
  document.getElementById('chain-time').textContent    = now.toLocaleTimeString();
  const bn = DB.blockchain().blockNumber;
  document.getElementById('chain-num').textContent     = bn;
  document.getElementById('block-display').textContent = `Block #${bn}`;
}

// ── Enter Key ─────────────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' &&
      document.getElementById('auth-login-panel').style.display !== 'none') {
    doLogin();
  }
});
