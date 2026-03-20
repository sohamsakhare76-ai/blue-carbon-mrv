// ============================================================
//  Blue Carbon MRV — Mobile Field App
//  File: frontend/mobile/js/app.js
//  All JavaScript: DB, Auth, Pages, Upload, Wallet
// ============================================================

// ── Shared Database ─────────────────────────────────────────
const STORE_KEY = 'bcmrv2_';
const DB = {
  get(k)  { try { return JSON.parse(localStorage.getItem(STORE_KEY+k)) || null; } catch { return null; } },
  set(k,v){ localStorage.setItem(STORE_KEY+k, JSON.stringify(v)); },
  users()      { return this.get('users')      || []; },
  projects()   { return this.get('projects')   || []; },
  images()     { return this.get('images')     || []; },
  credits()    { return this.get('credits')    || []; },
  blockchain() { return this.get('blockchain') || { blocks:[], txCount:0, blockNumber:1, contractAddress:null }; },
  saveUsers(v)     { this.set('users',v); },
  saveProjects(v)  { this.set('projects',v); },
  saveImages(v)    { this.set('images',v); },
  saveCredits(v)   { this.set('credits',v); },
  saveBlockchain(v){ this.set('blockchain',v); },
};

// ── Crypto ──────────────────────────────────────────────────
async function sha256(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
}
function genWallet() {
  return '0x' + Array.from(crypto.getRandomValues(new Uint8Array(20))).map(b => b.toString(16).padStart(2,'0')).join('');
}
function genIPFS() {
  const c = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  return 'Qm' + Array.from({length:44}, () => c[Math.floor(Math.random()*c.length)]).join('');
}

// ── Carbon Calculator ────────────────────────────────────────
const RATES={MANGROVE:6,SEAGRASS:1.38,SALT_MARSH:2.18};
const STOCKS={MANGROVE:100,SEAGRASS:70,SALT_MARSH:50};
const MAT={MANGROVE:20,SEAGRASS:10,SALT_MARSH:15};
function calcCarbon(area,eco,yrs){
  const r=RATES[eco]||6, s=STOCKS[eco]||100, m=MAT[eco]||20;
  return Math.round((r*area*yrs + Math.min(yrs/m,1)*s*area*3.67)*0.8*100)/100;
}

// ── State ────────────────────────────────────────────────────
let currentUser    = null;
let selectedFileB64 = null;
let selectedFileName = '';
let projFilter     = '';

// ── Auth ─────────────────────────────────────────────────────
function switchTab(t) {
  document.getElementById('tab-login').classList.toggle('active', t==='login');
  document.getElementById('tab-reg').classList.toggle('active',   t==='register');
  document.getElementById('form-login').style.display = t==='login'    ? 'block' : 'none';
  document.getElementById('form-reg').style.display   = t==='register' ? 'block' : 'none';
}

async function doLogin() {
  const email = document.getElementById('l-email').value.trim().toLowerCase();
  const pass  = document.getElementById('l-pass').value;
  if (!email || !pass) { toast('Enter email and password','error'); return; }
  const hash  = await sha256(pass);
  const u     = DB.users().find(x => x.email===email && x.passHash===hash);
  if (!u)  { toast('Invalid email or password','error'); return; }
  if (['admin','verifier'].includes(u.role)) { toast('Use the Admin Dashboard to sign in','error'); return; }
  currentUser = u;
  launchApp();
}

async function doRegister() {
  const name = document.getElementById('r-name').value.trim();
  const email= document.getElementById('r-email').value.trim().toLowerCase();
  const pass = document.getElementById('r-pass').value;
  const org  = document.getElementById('r-org').value.trim();
  if (!name||!email||!pass) { toast('All fields required','error'); return; }
  if (pass.length < 6)      { toast('Password must be at least 6 characters','error'); return; }
  const users = DB.users();
  if (users.find(u => u.email===email)) { toast('Email already registered','error'); return; }
  const hash   = await sha256(pass);
  const wallet = genWallet();
  const u = { id:Date.now(), name, email, passHash:hash, role:'ngo_worker', organisation:org, wallet, bctBalance:0, created:new Date().toISOString() };
  users.push(u);
  DB.saveUsers(users);
  currentUser = u;
  launchApp();
  toast('Account created successfully! 🎉','success');
}

function launchApp() {
  document.getElementById('screen-auth').classList.remove('active');
  document.getElementById('screen-app').classList.add('active');
  document.getElementById('hdr-avatar').textContent = currentUser.name[0].toUpperCase();
  document.getElementById('greet-name').textContent  = currentUser.name.split(' ')[0];
  document.getElementById('hdr-sub').textContent     = currentUser.organisation || 'Field Worker';
  populateProjectDropdown();
  refreshHome();
}

function doLogout() {
  currentUser = null; selectedFileB64 = null;
  document.getElementById('screen-app').classList.remove('active');
  document.getElementById('screen-auth').classList.add('active');
  document.getElementById('l-email').value = '';
  document.getElementById('l-pass').value  = '';
}

// ── Navigation ────────────────────────────────────────────────
function gotoPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-'+id).classList.add('active');
  ['home','upload','projects','wallet','profile'].forEach(n => {
    document.getElementById('nb-'+n)?.classList.toggle('active', n===id);
  });
  const handlers = {
    home:refreshHome, upload:refreshUpload, projects:()=>renderProjects(projFilter),
    wallet:renderWallet, profile:renderProfile
  };
  if (handlers[id]) handlers[id]();
}

// ── Toast ─────────────────────────────────────────────────────
function toast(msg, type='success') {
  const wrap = document.getElementById('toast-wrap');
  const el   = document.createElement('div');
  el.className = `toast ${type}`;
  const icons = {success:'✅',error:'❌',info:'ℹ️',warn:'⚠️'};
  el.innerHTML = `<span>${icons[type]||'ℹ️'}</span><span>${msg}</span>`;
  wrap.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 280); }, 3500);
}

function ecoIcon(t) { return t==='MANGROVE'?'🌳':t==='SEAGRASS'?'🌿':'🏝️'; }

// ── HOME ──────────────────────────────────────────────────────
function refreshHome() {
  const myProjects = DB.projects().filter(p => p.owner_id === currentUser.id);
  const pending    = myProjects.filter(p => p.status === 'pending');
  const pendSec    = document.getElementById('pending-uploads-section');
  const pendList   = document.getElementById('pending-uploads-list');

  if (pending.length) {
    pendSec.style.display = 'block';
    pendList.innerHTML = pending.map(p => `
      <div class="project-card" onclick="showProjectDetail(${p.id})">
        <div class="pc-top"><div class="pc-name">${p.name}</div><div class="pc-eco">${ecoIcon(p.ecosystem_type)}</div></div>
        <div style="display:flex;align-items:center;justify-content:space-between">
          <div class="status-pill pending"><div class="dot"></div>Awaiting Admin Review</div>
          <div style="font-size:11px;color:var(--text2)">${p.carbon_tonnes?.toLocaleString()||'?'} tCO₂e</div>
        </div>
      </div>`).join('');
  } else {
    pendSec.style.display = 'none';
  }

  const hp = document.getElementById('home-projects');
  if (!myProjects.length) {
    hp.innerHTML = `<div class="empty"><div class="empty-icon">🌿</div><h3>No projects yet</h3><p>Register your first restoration site</p></div>`;
  } else {
    hp.innerHTML = myProjects.slice(0,3).map(p => projectCardHTML(p)).join('');
  }

  const nb = document.getElementById('notif-badge');
  nb.style.display = pending.length ? 'flex' : 'none';
  nb.textContent   = pending.length;
  document.getElementById('greet-sub').textContent = `${myProjects.length} project${myProjects.length!==1?'s':''} registered`;
}

function projectCardHTML(p) {
  const imgs = DB.images().filter(i => i.project_id === p.id);
  return `<div class="project-card" onclick="showProjectDetail(${p.id})">
    <div class="pc-top"><div class="pc-name">${p.name}</div><div class="pc-eco">${ecoIcon(p.ecosystem_type)}</div></div>
    <div class="pc-meta">
      <span>📍 ${p.location_text||'—'}</span>
      <span>📐 ${p.area_hectares} ha</span>
      <span>📸 ${imgs.length} image${imgs.length!==1?'s':''}</span>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px">
      <div class="status-pill ${p.status}"><div class="dot"></div>${p.status}</div>
      <div style="font-size:12px;color:var(--text2);font-family:var(--mono)">${p.carbon_tonnes?.toLocaleString()||'?'} tCO₂e</div>
    </div>
  </div>`;
}

// ── PROJECTS ──────────────────────────────────────────────────
function filterProjects(el) {
  document.querySelectorAll('#proj-filter-chips .fchip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  projFilter = el.dataset.val || '';
  renderProjects(projFilter);
}

function renderProjects(filter='') {
  let projects = DB.projects().filter(p => p.owner_id === currentUser.id);
  if (filter) projects = projects.filter(p => p.status === filter);
  const el = document.getElementById('projects-list');
  if (!projects.length) {
    el.innerHTML = `<div class="empty"><div class="empty-icon">🌿</div><h3>${filter?`No ${filter} projects`:'No projects yet'}</h3></div>`;
  } else {
    el.innerHTML = projects.map(p => projectCardHTML(p)).join('');
  }
}

// ── PROJECT DETAIL SHEET ──────────────────────────────────────
function showProjectDetail(id) {
  const p      = DB.projects().find(x => x.id === id);
  if (!p) return;
  const imgs   = DB.images().filter(i => i.project_id === id);
  const credit = DB.credits().find(c => c.project_id === id);

  let html = `
    <div class="sheet-title">${p.name}</div>
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:16px">
      <span class="status-pill ${p.status}"><div class="dot"></div>${p.status}</span>
      <span style="font-size:12px;color:var(--text2)">${p.ecosystem_type.replace('_',' ')} · ${p.area_hectares} ha</span>
    </div>
    <div style="background:var(--card2);border-radius:var(--r);padding:14px;margin-bottom:14px">
      <div class="info-row"><span class="info-lbl">Location</span><span class="info-val">${p.location_text||'—'}</span></div>
      <div class="info-row"><span class="info-lbl">Growth Years</span><span class="info-val">${p.growth_years||'—'}</span></div>
      <div class="info-row" style="border-bottom:none"><span class="info-lbl">Est. CO₂e</span><span class="info-val" style="color:var(--green)">${p.carbon_tonnes?.toLocaleString()||'?'} t</span></div>
    </div>`;

  if (p.ipfs_hash) {
    html += `<div style="margin-bottom:14px">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--text2);margin-bottom:6px">IPFS Hash</div>
      <div style="font-family:var(--mono);font-size:11px;color:var(--cyan);background:var(--card2);padding:10px;border-radius:8px;word-break:break-all">${p.ipfs_hash}</div>
    </div>`;
  }

  if (credit && p.tx_hash) {
    html += `<div style="background:rgba(34,211,238,.08);border:1px solid rgba(34,211,238,.2);border-radius:var(--r);padding:14px;margin-bottom:14px">
      <div style="font-size:13px;font-weight:700;color:var(--cyan);margin-bottom:8px">🪙 Carbon Credits Minted</div>
      <div class="info-row"><span class="info-lbl">BCT Amount</span><span class="info-val" style="color:var(--green)">${credit.amount_tonnes.toLocaleString()} BCT</span></div>
      <div class="info-row" style="border-bottom:none"><span class="info-lbl">Tx Hash</span><span style="font-family:var(--mono);font-size:10px;color:var(--cyan)">${p.tx_hash.slice(0,26)}…</span></div>
    </div>`;
  }

  if (imgs.length) {
    html += `<div style="margin-bottom:14px">
      <div style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;margin-bottom:8px">Uploaded Images (${imgs.length})</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
        ${imgs.map(i => i.imageB64
          ? `<img src="${i.imageB64}" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;border:1px solid var(--border)"/>`
          : `<div style="aspect-ratio:1;background:var(--card2);border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:24px">${i.image_type==='drone'?'🚁':'📷'}</div>`
        ).join('')}
      </div>
    </div>`;
  }

  document.getElementById('detail-sheet-content').innerHTML = html;
  document.getElementById('detail-sheet-bg').classList.add('open');
}

// ── UPLOAD ────────────────────────────────────────────────────
function refreshUpload() {
  populateProjectDropdown();
  checkUploadBtn();
}

function populateProjectDropdown() {
  const sel      = document.getElementById('up-project');
  const projects = DB.projects().filter(p => p.owner_id === currentUser.id);
  sel.innerHTML  = '<option value="">Choose a project…</option>' +
    projects.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
  sel.onchange   = checkUploadBtn;
}

function triggerCamera() { document.getElementById('file-inp').click(); }

function onFileSelect(inp) {
  const file = inp.files[0];
  if (!file) return;
  if (file.size > 20*1024*1024) { toast('File too large (max 20MB)','error'); return; }
  selectedFileName = file.name;
  const reader = new FileReader();
  reader.onload = e => {
    selectedFileB64 = e.target.result;
    const img = document.getElementById('preview-img');
    img.src = selectedFileB64; img.style.display = 'block';
    document.getElementById('photo-zone-inner').style.display = 'none';
    document.getElementById('photo-zone').classList.add('has-photo');
    checkUploadBtn();
    toast('Photo selected ✓','success');
  };
  reader.readAsDataURL(file);
}

function handleDrop(e) {
  e.preventDefault();
  document.getElementById('photo-zone').classList.remove('drag');
  const file = e.dataTransfer.files[0];
  if (!file) return;
  selectedFileName = file.name;
  const reader = new FileReader();
  reader.onload = ev => {
    selectedFileB64 = ev.target.result;
    const img = document.getElementById('preview-img');
    img.src = selectedFileB64; img.style.display = 'block';
    document.getElementById('photo-zone-inner').style.display = 'none';
    document.getElementById('photo-zone').classList.add('has-photo');
    checkUploadBtn();
    toast(`File "${file.name}" ready`,'info');
  };
  reader.readAsDataURL(file);
}

function checkUploadBtn() {
  const projId = document.getElementById('up-project').value;
  document.getElementById('btn-submit-upload').disabled = !(selectedFileB64 && projId);
}

function getGPS() {
  const gpsEl = document.getElementById('gps-status');
  const txt   = document.getElementById('gps-text');
  gpsEl.style.display = 'flex'; txt.textContent = 'Acquiring GPS…';
  if (!navigator.geolocation) { toast('GPS not available','error'); return; }
  navigator.geolocation.getCurrentPosition(pos => {
    document.getElementById('up-lat').value = pos.coords.latitude.toFixed(6);
    document.getElementById('up-lon').value = pos.coords.longitude.toFixed(6);
    txt.textContent = `GPS: ${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`;
    toast('GPS coordinates captured!','success');
  }, () => { gpsEl.style.display = 'none'; toast('GPS unavailable, enter manually','warn'); }, { enableHighAccuracy:true, timeout:10000 });
}

function selectChip(el, groupId) {
  document.querySelectorAll(`#${groupId} .chip`).forEach(c => c.classList.remove('active'));
  el.classList.add('active');
}

async function submitUpload() {
  const projId  = parseInt(document.getElementById('up-project').value);
  const imgType = document.querySelector('#img-type-chips .chip.active')?.dataset.val || 'drone';
  const lat     = document.getElementById('up-lat').value || null;
  const lon     = document.getElementById('up-lon').value || null;
  if (!selectedFileB64 || !projId) { toast('Select a project and photo','error'); return; }

  const btn = document.getElementById('btn-submit-upload');
  btn.disabled = true;
  document.getElementById('upload-mining').style.display = 'block';
  const bar = document.getElementById('upload-progress-bar');
  const sub = document.getElementById('mining-sub-text');

  const steps = [[20,'Compressing image…'],[45,'Computing SHA-256 hash…'],[65,'Simulating IPFS upload…'],[85,'Generating IPFS CID…'],[100,'Upload complete!']];
  for (const [pct,msg] of steps) { await new Promise(r=>setTimeout(r,400+Math.random()*300)); bar.style.width=pct+'%'; sub.textContent=msg; }

  const ipfsHash = genIPFS();
  const projects = DB.projects();
  const p        = projects.find(x => x.id === projId);
  if (p) { p.ipfs_hash = ipfsHash; DB.saveProjects(projects); }

  const images = DB.images();
  images.push({
    id: Date.now(), project_id:projId, project_name:p?.name||'',
    owner_id:currentUser.id, owner_name:currentUser.name,
    filename:selectedFileName, ipfs_hash:ipfsHash,
    imageB64:selectedFileB64, image_type:imgType,
    latitude:lat, longitude:lon,
    status:'pending_review', created:new Date().toISOString()
  });
  DB.saveImages(images);

  await new Promise(r => setTimeout(r, 400));
  document.getElementById('upload-mining').style.display = 'none';
  bar.style.width = '0%'; btn.disabled = false;
  selectedFileB64 = null;
  document.getElementById('file-inp').value = '';
  document.getElementById('preview-img').style.display = 'none';
  document.getElementById('photo-zone-inner').style.display = 'flex';
  document.getElementById('photo-zone').classList.remove('has-photo');
  document.getElementById('up-lat').value = '';
  document.getElementById('up-lon').value = '';
  toast(`📸 Uploaded! IPFS: ${ipfsHash.slice(0,14)}… — awaiting admin review`,'success');
  refreshHome();
}

// ── WALLET ────────────────────────────────────────────────────
function renderWallet() {
  const credits = DB.credits().filter(c => c.owner_id === currentUser.id);
  const total   = credits.reduce((s,c) => s+c.amount_tonnes, 0);
  document.getElementById('wallet-balance').textContent = total.toLocaleString();
  document.getElementById('wallet-addr').textContent    = currentUser.wallet || 'No wallet';

  const chain = DB.blockchain();
  const cel   = document.getElementById('contract-display');
  cel.innerHTML = chain.contractAddress
    ? `<div class="contract-card"><div class="contract-label">BlueCarbonToken (BCT) — Deployed</div><div class="contract-addr">${chain.contractAddress}</div></div>
       <div class="contract-card"><div class="contract-label">Network</div><div style="font-size:13px;color:var(--text)">Blue Carbon Testnet · Chain ID 31337</div></div>`
    : `<div class="contract-card"><div class="contract-label">Smart Contract</div><div class="not-deployed">⚠️ Not deployed yet. Admin must deploy first.</div></div>`;

  const txEl = document.getElementById('tx-history');
  if (!credits.length) {
    txEl.innerHTML = `<div class="empty"><div class="empty-icon">⛓️</div><h3>No transactions yet</h3><p>Transactions appear when your projects are minted</p></div>`;
    return;
  }
  txEl.innerHTML = credits.map(c => `
    <div class="tx-card">
      <div class="tx-top">
        <div class="tx-icon-circle" style="background:rgba(16,185,129,.15)">🪙</div>
        <div style="flex:1"><div class="tx-type">Carbon Credits Minted</div><div class="tx-time">${new Date(c.minted).toLocaleString()}</div></div>
        <div style="font-family:var(--mono);font-size:13px;font-weight:600;color:var(--green)">+${c.amount_tonnes.toLocaleString()} BCT</div>
      </div>
      <div style="font-size:12px;color:var(--text2);margin-bottom:4px">${c.project_name}</div>
      <div class="tx-hash">${c.tx_hash}</div>
    </div>`).join('');
}

function copyWallet() {
  const addr = currentUser.wallet;
  if (navigator.clipboard) navigator.clipboard.writeText(addr).then(() => toast('Copied!','success'));
  else toast('Wallet: '+addr,'info');
}

// ── PROFILE ───────────────────────────────────────────────────
function renderProfile() {
  const u          = currentUser;
  const myProjects = DB.projects().filter(p => p.owner_id === u.id);
  document.getElementById('profile-content').innerHTML = `
    <div style="display:flex;align-items:center;gap:14px;background:var(--card);border-radius:var(--r2);padding:18px;margin-bottom:14px;border:1px solid var(--border)">
      <div style="width:52px;height:52px;border-radius:50%;background:linear-gradient(135deg,var(--blue),var(--cyan));display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800;color:#fff">${u.name[0].toUpperCase()}</div>
      <div><div style="font-size:17px;font-weight:800">${u.name}</div><div style="font-size:12px;color:var(--text2)">${u.organisation||'Independent'}</div></div>
    </div>
    <div style="background:var(--card);border-radius:var(--r2);padding:16px;border:1px solid var(--border)">
      <div class="info-row"><span class="info-lbl">Email</span><span class="info-val">${u.email}</span></div>
      <div class="info-row"><span class="info-lbl">Role</span><span class="info-val" style="text-transform:capitalize">${u.role.replace('_',' ')}</span></div>
      <div class="info-row"><span class="info-lbl">Projects</span><span class="info-val">${myProjects.length}</span></div>
      <div class="info-row" style="border-bottom:none"><span class="info-lbl">Member Since</span><span class="info-val">${new Date(u.created).toLocaleDateString()}</span></div>
    </div>`;
}

// ── REGISTER PROJECT SHEET ────────────────────────────────────
function openRegisterProjectSheet() { document.getElementById('reg-sheet-bg').classList.add('open'); }
function closeSheet(id) { document.getElementById(id).classList.remove('open'); }

function submitNewProject() {
  const name  = document.getElementById('np-name').value.trim();
  const loc   = document.getElementById('np-loc').value.trim();
  const area  = parseFloat(document.getElementById('np-area').value);
  const eco   = document.querySelector('#eco-chips .chip.active')?.dataset.val || 'MANGROVE';
  const years = parseInt(document.getElementById('np-years').value) || 1;
  const lat   = parseFloat(document.getElementById('np-lat').value) || null;
  const lon   = parseFloat(document.getElementById('np-lon').value) || null;
  if (!name||!loc||!area) { toast('Name, location and area required','error'); return; }

  const projects = DB.projects();
  const carbon   = calcCarbon(area, eco, years);
  projects.push({
    id:Date.now(), owner_id:currentUser.id, owner_name:currentUser.name,
    name, description:'', location_text:loc, latitude:lat, longitude:lon,
    area_hectares:area, ecosystem_type:eco, growth_years:years,
    carbon_tonnes:carbon, status:'pending',
    ipfs_hash:null, tx_hash:null, created:new Date().toISOString()
  });
  DB.saveProjects(projects);
  toast(`✅ Project registered! ~${carbon.toLocaleString()} tCO₂e estimated`,'success');
  closeSheet('reg-sheet-bg');
  ['np-name','np-loc','np-area','np-years'].forEach(id => { const el=document.getElementById(id); if(el) el.value=''; });
  populateProjectDropdown();
  refreshHome();
}

// ── CROSS-TAB SYNC ────────────────────────────────────────────
window.addEventListener('storage', e => {
  if (currentUser && e.key?.startsWith(STORE_KEY)) {
    refreshHome();
    if (document.getElementById('page-projects').classList.contains('active')) renderProjects(projFilter);
    if (document.getElementById('page-wallet').classList.contains('active'))   renderWallet();
  }
});

// ── ENTER KEY ─────────────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && document.getElementById('form-login').style.display !== 'none') doLogin();
});
