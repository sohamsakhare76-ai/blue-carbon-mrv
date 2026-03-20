// ============================================================
//  Blue Carbon MRV — Admin Dashboard
//  File: frontend/admin/js/pages.js
//  All page render functions
// ============================================================

let ecoChart = null, pipeChart = null, leafMap = null;

// ── DASHBOARD ─────────────────────────────────────────────────
function loadDashboard() {
  const projects  = DB.projects();
  const images    = DB.images();
  const credits   = DB.credits();
  const pending   = projects.filter(p => p.status === 'pending').length;
  const unreviewed= images.filter(i => i.status === 'pending_review').length;
  const totalMint = credits.reduce((s,c) => s + c.amount_tonnes, 0);

  document.getElementById('s-total').textContent   = projects.length;
  document.getElementById('s-pending').textContent = pending;
  document.getElementById('s-uploads').textContent = unreviewed;
  document.getElementById('s-minted').textContent  = totalMint.toLocaleString();
  updateNavBadges();

  // Eco Chart
  const ecoData = { MANGROVE:0, SEAGRASS:0, SALT_MARSH:0 };
  credits.forEach(c => {
    const p = projects.find(x => x.id === c.project_id);
    if (p) ecoData[p.ecosystem_type] = (ecoData[p.ecosystem_type]||0) + c.amount_tonnes;
  });
  if (ecoChart) ecoChart.destroy();
  ecoChart = new Chart(document.getElementById('chart-eco').getContext('2d'), {
    type: 'bar',
    data: {
      labels: ['Mangrove','Seagrass','Salt Marsh'],
      datasets: [{ data: [ecoData.MANGROVE, ecoData.SEAGRASS, ecoData.SALT_MARSH],
        backgroundColor: ['rgba(240,180,41,.65)','rgba(20,184,166,.65)','rgba(59,130,246,.65)'],
        borderRadius: 6, borderSkipped: false }]
    },
    options: { responsive:true, plugins:{legend:{display:false}},
      scales: {
        x:{grid:{color:'rgba(26,47,82,.5)'},ticks:{color:'#5a7aaa',font:{family:'DM Sans',size:11}}},
        y:{grid:{color:'rgba(26,47,82,.5)'},ticks:{color:'#5a7aaa',font:{family:'DM Sans',size:11}}}
      }}
  });

  // Pipeline Chart
  const verified = projects.filter(p => p.status==='verified').length;
  const minted   = projects.filter(p => p.status==='minted').length;
  const rejected = projects.filter(p => p.status==='rejected').length;
  if (pipeChart) pipeChart.destroy();
  pipeChart = new Chart(document.getElementById('chart-pipe').getContext('2d'), {
    type: 'doughnut',
    data: {
      labels: ['Pending','Verified','Minted','Rejected'],
      datasets: [{ data:[pending,verified,minted,rejected],
        backgroundColor:['rgba(245,158,11,.8)','rgba(34,197,94,.8)','rgba(20,184,166,.8)','rgba(244,63,94,.8)'],
        borderWidth:0, hoverOffset:8 }]
    },
    options: { responsive:true, cutout:'66%',
      plugins:{legend:{position:'bottom',labels:{color:'#5a7aaa',font:{size:11},padding:10}}} }
  });

  // Recent uploads
  const recent = images.filter(i => i.status === 'pending_review').slice(-4).reverse();
  const el = document.getElementById('dash-recent-uploads');
  if (!recent.length) {
    el.innerHTML = `<div class="empty"><span class="empty-icon">📸</span><h3>No pending uploads</h3></div>`;
  } else {
    el.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px">
      ${recent.map(i => uploadMiniCard(i)).join('')}
    </div>`;
  }
}

// ── UPLOAD CARD HELPERS ───────────────────────────────────────
function uploadMiniCard(img) {
  const p = DB.projects().find(x => x.id === img.project_id);
  return `<div class="upload-review-card" onclick="showUploadDetail('${img.id}')">
    <div class="urc-photo">${img.imageB64
      ? `<img src="${img.imageB64}" alt="upload" onclick="event.stopPropagation();openLightbox('${img.imageB64}')"/>`
      : `<span style="font-size:48px">${img.image_type==='drone'?'🚁':img.image_type==='field'?'📷':'🛰️'}</span>`}
    </div>
    <div class="urc-body">
      <div class="urc-title">${img.filename||'Image'}</div>
      <div class="urc-meta">${p?.name||'Unknown Project'}<br/>${img.owner_name} · ${img.image_type} · ${new Date(img.created).toLocaleDateString()}</div>
      <div class="urc-ipfs">${img.ipfs_hash||'—'}</div>
      <div class="urc-actions">
        <button class="btn btn-green btn-xs" onclick="event.stopPropagation();approveUpload('${img.id}')">✓ Approve & Verify</button>
        <button class="btn btn-red btn-xs"   onclick="event.stopPropagation();rejectUpload('${img.id}')">✗ Reject</button>
      </div>
    </div>
  </div>`;
}

function uploadFullCard(img) {
  const p        = DB.projects().find(x => x.id === img.project_id);
  const reviewed = img.status !== 'pending_review';
  return `<div class="upload-review-card" id="urc-${img.id}">
    <div class="urc-photo">${img.imageB64
      ? `<img src="${img.imageB64}" alt="upload" onclick="openLightbox('${img.imageB64}')"/>`
      : `<div style="height:200px;display:flex;align-items:center;justify-content:center;font-size:56px;background:var(--surf2)">${img.image_type==='drone'?'🚁':img.image_type==='field'?'📷':'🛰️'}</div>`}
    </div>
    <div class="urc-body">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:6px">
        <div class="urc-title">${img.filename||'Unnamed'}</div>
        <span class="badge ${img.status==='approved'?'b-verified':img.status==='rejected'?'b-rejected':'b-pending'}">
          <div class="badge-dot"></div>${img.status==='pending_review'?'Pending':img.status}
        </span>
      </div>
      <div class="urc-meta">
        <strong>${p?.name||'Unknown Project'}</strong><br/>
        Submitted by: ${img.owner_name}<br/>
        Type: ${img.image_type} · ${new Date(img.created).toLocaleString()}<br/>
        ${img.latitude ? `GPS: ${img.latitude}, ${img.longitude}` : 'GPS: Not recorded'}
      </div>
      <div class="urc-ipfs">${img.ipfs_hash||'No IPFS hash'}</div>
      ${!reviewed
        ? `<div class="urc-actions">
            <button class="btn btn-green btn-xs" onclick="approveUpload('${img.id}')">✓ Approve &amp; Verify Project</button>
            <button class="btn btn-red btn-xs"   onclick="rejectUpload('${img.id}')">✗ Reject</button>
           </div>`
        : `<div style="font-size:12px;color:var(--text2)">Reviewed by admin</div>`}
    </div>
  </div>`;
}

// ── UPLOADS PAGE ──────────────────────────────────────────────
function renderUploads() {
  const filter = document.getElementById('upl-filter')?.value || 'pending_review';
  let imgs = DB.images();
  if (filter) imgs = imgs.filter(i => i.status === filter);
  imgs = imgs.slice().reverse();
  document.getElementById('upload-count').textContent = `${imgs.length} upload${imgs.length!==1?'s':''}`;
  const grid = document.getElementById('uploads-grid');
  if (!imgs.length) {
    grid.innerHTML = `<div class="empty" style="grid-column:1/-1"><span class="empty-icon">📸</span><h3>No uploads in this queue</h3></div>`;
    return;
  }
  grid.innerHTML = imgs.map(i => uploadFullCard(i)).join('');
}

async function approveUpload(imgId) {
  const images = DB.images();
  const img    = images.find(i => String(i.id) === String(imgId));
  if (!img) return;
  img.status = 'approved'; img.reviewed_by = currentUser.id; img.reviewed_at = new Date().toISOString();
  DB.saveImages(images);

  const projects = DB.projects();
  const p = projects.find(x => x.id === img.project_id);
  if (p && p.status === 'pending') {
    p.status = 'verified'; p.verified_by = currentUser.id; p.verified_at = new Date().toISOString();
    DB.saveProjects(projects);
    await mineBlock('ProjectVerified', `Project #${p.id} "${p.name}" verified`, currentUser.wallet, p.owner_id);
    toast(`✅ Upload approved & project "${p.name}" verified`, 'success');
  } else {
    toast('✅ Upload approved', 'success');
  }
  renderUploads(); loadDashboard();
}

function rejectUpload(imgId) {
  const images = DB.images();
  const img    = images.find(i => String(i.id) === String(imgId));
  if (!img) return;
  img.status = 'rejected'; img.reviewed_by = currentUser.id; img.reviewed_at = new Date().toISOString();
  DB.saveImages(images);

  const projects = DB.projects();
  const p = projects.find(x => x.id === img.project_id);
  if (p && p.status === 'pending') { p.status = 'rejected'; DB.saveProjects(projects); }
  toast('Upload rejected', 'warn');
  renderUploads(); loadDashboard();
}

// ── PROJECTS PAGE ─────────────────────────────────────────────
function renderProjects() {
  let projects = DB.projects();
  const search = (document.getElementById('proj-search')?.value||'').toLowerCase();
  const status = document.getElementById('proj-status-filter')?.value||'';
  if (search) projects = projects.filter(p => p.name.toLowerCase().includes(search)||(p.location_text||'').toLowerCase().includes(search));
  if (status) projects = projects.filter(p => p.status === status);

  const el = document.getElementById('proj-tbl');
  if (!projects.length) { el.innerHTML = `<div class="empty"><span class="empty-icon">🌿</span><h3>No projects</h3></div>`; return; }
  el.innerHTML = `<table>
    <thead><tr><th>#</th><th>Name</th><th>Owner</th><th>Location</th><th>Ecosystem</th><th>Area (ha)</th><th>CO₂ (t)</th><th>Status</th><th>Actions</th></tr></thead>
    <tbody>${projects.map(p=>`<tr onclick="showProjectDetail(${p.id})">
      <td class="mono" style="color:var(--text2)">#${p.id}</td>
      <td style="font-weight:600">${p.name}</td>
      <td style="color:var(--text2)">${p.owner_name||'—'}</td>
      <td style="color:var(--text2)">${p.location_text||'—'}</td>
      <td>${ecoIcon(p.ecosystem_type)} ${p.ecosystem_type.replace('_',' ')}</td>
      <td class="mono">${p.area_hectares}</td>
      <td class="mono" style="color:var(--gold)">${p.carbon_tonnes?.toLocaleString()||'—'}</td>
      <td><span class="badge b-${p.status}"><div class="badge-dot"></div>${p.status}</span></td>
      <td onclick="event.stopPropagation()">
        ${p.status==='pending'  ? `<button class="btn btn-green btn-xs" onclick="quickApprove(${p.id})">✓ Approve</button> <button class="btn btn-red btn-xs" onclick="quickReject(${p.id})">✗ Reject</button>` : ''}
        ${p.status==='verified' ? `<button class="btn btn-teal btn-xs" onclick="openMintModal(${p.id})">🪙 Mint</button>` : ''}
      </td>
    </tr>`).join('')}</tbody>
  </table>`;
}

function showProjectDetail(id) {
  const p = DB.projects().find(x => x.id === id);
  if (!p) return;
  const imgs   = DB.images().filter(i => i.project_id === id);
  const credit = DB.credits().find(c => c.project_id === id);

  document.getElementById('det-title').textContent = p.name;
  document.getElementById('det-sub').textContent   = `${p.location_text||''} · Registered ${new Date(p.created).toLocaleDateString()}`;

  let body = `<div class="det-grid">
    <div class="det-item"><div class="det-lbl">Ecosystem</div><div class="det-val">${ecoIcon(p.ecosystem_type)} ${p.ecosystem_type.replace('_',' ')}</div></div>
    <div class="det-item"><div class="det-lbl">Status</div><div class="det-val"><span class="badge b-${p.status}">${p.status}</span></div></div>
    <div class="det-item"><div class="det-lbl">Area</div><div class="det-val">${p.area_hectares} ha</div></div>
    <div class="det-item"><div class="det-lbl">Growth Years</div><div class="det-val">${p.growth_years||'—'}</div></div>
    <div class="det-item"><div class="det-lbl">Carbon (tCO₂e)</div><div class="det-val" style="color:var(--gold)">${p.carbon_tonnes?.toLocaleString()||'—'}</div></div>
    <div class="det-item"><div class="det-lbl">Owner</div><div class="det-val" style="font-size:12px">${p.owner_name||'—'}</div></div>
  </div>`;

  if (imgs.length) {
    body += `<div style="margin-bottom:16px">
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--text2);margin-bottom:10px">Uploaded Images (${imgs.length})</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px">
        ${imgs.map(i => i.imageB64
          ? `<div><img src="${i.imageB64}" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;border:1px solid var(--brd);cursor:pointer" onclick="openLightbox('${i.imageB64}')"/>
             <div style="font-size:10px;color:var(--text2);margin-top:3px;text-align:center">${i.image_type} · <span class="badge b-${i.status==='approved'?'verified':i.status==='rejected'?'rejected':'pending'}" style="font-size:9px">${i.status==='pending_review'?'pending':i.status}</span></div></div>`
          : `<div style="aspect-ratio:1;background:var(--surf2);border-radius:8px;border:1px solid var(--brd);display:flex;align-items:center;justify-content:center;font-size:32px">${i.image_type==='drone'?'🚁':'📷'}</div>`
        ).join('')}
      </div>
    </div>`;
  }

  if (p.ipfs_hash) {
    body += `<div style="margin-bottom:14px"><div style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--text2);margin-bottom:5px">IPFS Hash</div>
    <div style="font-family:var(--mono);font-size:11px;color:var(--teal2);background:var(--surf2);padding:10px;border-radius:8px;word-break:break-all;border:1px solid var(--brd)">${p.ipfs_hash}</div></div>`;
  }

  if (credit && p.tx_hash) {
    body += `<div class="tx-panel">
      <div class="tx-hdr"><div class="tx-icon-box">🪙</div><div><div class="tx-htitle">Carbon Credits Minted</div><div class="tx-hsub">On-chain record</div></div></div>
      <div class="tx-row"><span class="tx-lbl">Tx Hash</span><span class="tx-val" style="color:var(--teal2);font-size:11px">${p.tx_hash.slice(0,30)}…</span></div>
      <div class="tx-row"><span class="tx-lbl">BCT Amount</span><span class="tx-val" style="color:var(--gold)">${credit.amount_tonnes.toLocaleString()} BCT</span></div>
      <div class="tx-row"><span class="tx-lbl">Block</span><span class="tx-val">#${credit.block||'—'}</span></div>
    </div>`;
  }

  const footer = document.getElementById('det-footer');
  footer.innerHTML = '';
  if (p.status === 'pending') {
    footer.innerHTML = `<button class="btn btn-red btn-sm" onclick="quickReject(${p.id});closeModal('modal-detail')">✗ Reject</button>
      <button class="btn btn-green btn-sm" onclick="quickApprove(${p.id});closeModal('modal-detail')">✓ Approve Project</button>`;
  } else if (p.status === 'verified') {
    footer.innerHTML = `<button class="btn btn-teal btn-sm" onclick="closeModal('modal-detail');openMintModal(${p.id})">🪙 Mint Carbon Credits</button>`;
  }
  document.getElementById('det-body').innerHTML = body;
  openModal('modal-detail');
}

async function quickApprove(id) {
  const projects = DB.projects();
  const p = projects.find(x => x.id === id);
  if (!p) return;
  p.status = 'verified'; p.verified_by = currentUser.id; p.verified_at = new Date().toISOString();
  DB.saveProjects(projects);
  await mineBlock('ProjectVerified', `Project #${id} "${p.name}" verified`, currentUser.wallet, p.owner_id);
  toast(`✅ "${p.name}" verified`, 'success');
  renderProjects(); loadDashboard();
}

function quickReject(id) {
  const projects = DB.projects();
  const p = projects.find(x => x.id === id);
  if (!p) return;
  p.status = 'rejected'; DB.saveProjects(projects);
  toast(`"${p.name}" rejected`, 'warn');
  renderProjects(); loadDashboard();
}

// ── MINT MODAL ────────────────────────────────────────────────
function openMintModal(id) {
  const p     = DB.projects().find(x => x.id === id);
  if (!p) return;
  const chain = DB.blockchain();
  const ok    = !!chain.contractAddress;

  document.getElementById('mint-body').innerHTML = `
    <div style="background:var(--surf2);border-radius:var(--r);padding:14px;margin-bottom:14px">
      <div style="font-size:14px;font-weight:700;margin-bottom:3px">${p.name}</div>
      <div style="font-size:12px;color:var(--text2)">${p.location_text} · ${p.ecosystem_type.replace('_',' ')}</div>
    </div>
    <div class="det-grid" style="margin-bottom:14px">
      <div class="det-item"><div class="det-lbl">Area</div><div class="det-val">${p.area_hectares} ha</div></div>
      <div class="det-item"><div class="det-lbl">Growth</div><div class="det-val">${p.growth_years} yrs</div></div>
      <div class="det-item"><div class="det-lbl">To Mint</div><div class="det-val" style="color:var(--gold)">${p.carbon_tonnes?.toLocaleString()} BCT</div></div>
      <div class="det-item"><div class="det-lbl">Recipient</div><div class="det-val" style="font-size:11px">${p.owner_name}</div></div>
    </div>
    ${!ok ? `<div style="background:rgba(244,63,94,.1);border:1px solid rgba(244,63,94,.3);border-radius:8px;padding:12px;font-size:13px;color:var(--red);margin-bottom:14px">
      ⚠️ Smart contract not deployed. <a onclick="closeModal('modal-mint');gotoPage('contract',null)" style="color:var(--gold);cursor:pointer">Deploy it first →</a>
    </div>` : `<div style="background:rgba(240,180,41,.06);border:1px solid rgba(240,180,41,.15);border-radius:8px;padding:12px;font-size:12px;color:var(--text2);margin-bottom:14px">
      Will call <span class="mono" style="color:var(--gold)">mintCarbonCredits(${id})</span> on <span class="mono" style="color:var(--teal2)">${chain.contractAddress.slice(0,16)}…</span>
    </div>`}
    <div id="mint-progress" style="display:none">
      <div class="progress-bar"><div class="progress-fill" id="mint-bar"></div></div>
      <div style="font-size:12px;color:var(--text2);margin-top:6px;display:flex;align-items:center;gap:6px">
        <span id="mint-status-txt">Broadcasting…</span><span class="mining-dots"><span>.</span><span>.</span><span>.</span></span>
      </div>
    </div>
    <div id="mint-success-block" style="display:none"></div>`;

  document.getElementById('mint-footer').innerHTML = `
    <button class="btn btn-ghost btn-sm" id="mint-cancel" onclick="closeModal('modal-mint')">Cancel</button>
    <button class="btn btn-teal btn-sm"  id="mint-confirm" onclick="confirmMint(${id})" ${!ok?'disabled':''}>🪙 Confirm Mint</button>`;
  openModal('modal-mint');
}

async function confirmMint(id) {
  const projects = DB.projects();
  const p = projects.find(x => x.id === id);
  if (!p) return;

  document.getElementById('mint-confirm').disabled = true;
  document.getElementById('mint-cancel').disabled  = true;
  document.getElementById('mint-progress').style.display = 'block';
  const bar = document.getElementById('mint-bar');
  const txt = document.getElementById('mint-status-txt');

  const steps = [[15,'Broadcasting transaction…'],[35,'Waiting for node confirmation…'],[55,'Executing mintCarbonCredits()…'],[75,'Updating contract state…'],[90,'Writing block…']];
  for (const [pct,msg] of steps) {
    await new Promise(r => setTimeout(r, 350+Math.random()*250));
    bar.style.width = pct+'%'; txt.textContent = msg;
  }

  const txHash = await mineBlock('CreditsMinted', `${p.carbon_tonnes} BCT minted → ${p.name}`, currentUser.wallet, p.owner_id);
  bar.style.width = '100%'; txt.textContent = 'Transaction confirmed!';

  p.status = 'minted'; p.tx_hash = txHash; DB.saveProjects(projects);

  const credits = DB.credits();
  const chain   = DB.blockchain();
  credits.push({ id:Date.now(), project_id:id, owner_id:p.owner_id, amount_tonnes:p.carbon_tonnes,
    tx_hash:txHash, minted:new Date().toISOString(), project_name:p.name, owner_name:p.owner_name, block:chain.blockNumber });
  DB.saveCredits(credits);

  const users = DB.users();
  const owner = users.find(u => u.id === p.owner_id);
  if (owner) { owner.bctBalance = (owner.bctBalance||0) + p.carbon_tonnes; DB.saveUsers(users); }

  setTimeout(() => {
    document.getElementById('mint-success-block').style.display = 'block';
    document.getElementById('mint-success-block').innerHTML = `<div class="tx-panel">
      <div class="tx-hdr"><div class="tx-icon-box">✅</div><div><div class="tx-htitle">Transaction Confirmed</div><div class="tx-hsub">Block #${chain.blockNumber}</div></div></div>
      <div class="tx-row"><span class="tx-lbl">Tx Hash</span><span class="tx-val" style="color:var(--teal2);font-size:11px">${txHash.slice(0,24)}…${txHash.slice(-8)}</span></div>
      <div class="tx-row"><span class="tx-lbl">BCT Minted</span><span class="tx-val" style="color:var(--gold)">${p.carbon_tonnes.toLocaleString()} BCT</span></div>
      <div class="tx-row"><span class="tx-lbl">Recipient</span><span class="tx-val">${p.owner_name}</span></div>
    </div>`;
    document.getElementById('mint-footer').innerHTML = `<button class="btn btn-teal btn-sm" onclick="closeModal('modal-mint');gotoPage('blockchain',null)">View in Explorer →</button>`;
  }, 300);

  toast(`🪙 ${p.carbon_tonnes.toLocaleString()} BCT minted for "${p.name}"!`, 'success');
  loadDashboard(); renderProjects(); renderCredits(); updateNavBadges();
}

// ── CREDITS PAGE ──────────────────────────────────────────────
function renderCredits() {
  const credits = DB.credits();
  const total   = credits.reduce((s,c) => s+c.amount_tonnes, 0);
  document.getElementById('c-total').textContent = total.toLocaleString();
  document.getElementById('c-count').textContent = credits.length;
  document.getElementById('c-txns').textContent  = DB.blockchain().txCount;

  const el = document.getElementById('credits-tbl');
  if (!credits.length) { el.innerHTML = `<div class="empty"><span class="empty-icon">🪙</span><h3>No credits minted yet</h3></div>`; return; }
  el.innerHTML = `<table>
    <thead><tr><th>#</th><th>Project</th><th>Owner</th><th>BCT (t)</th><th>Block</th><th>Tx Hash</th><th>Minted</th></tr></thead>
    <tbody>${credits.map(c=>`<tr onclick="gotoPage('blockchain',null)">
      <td class="mono" style="color:var(--text2)">#${c.id}</td>
      <td style="font-weight:600">${c.project_name}</td>
      <td style="color:var(--text2)">${c.owner_name||'—'}</td>
      <td class="mono" style="color:var(--gold)">${c.amount_tonnes.toLocaleString()}</td>
      <td class="mono" style="color:var(--teal2)">#${c.block||'—'}</td>
      <td class="mono" style="font-size:10px;color:var(--teal2)" title="${c.tx_hash}">${c.tx_hash?.slice(0,24)||'—'}…</td>
      <td style="color:var(--text2)">${new Date(c.minted).toLocaleDateString()}</td>
    </tr>`).join('')}</tbody>
  </table>`;
}

// ── BLOCKCHAIN PAGE ───────────────────────────────────────────
function renderBlockchain() {
  const chain   = DB.blockchain();
  const credits = DB.credits();
  const supply  = credits.reduce((s,c) => s+c.amount_tonnes, 0);

  document.getElementById('chain-info-rows').innerHTML = `
    <div class="tx-row"><span class="tx-lbl">Network</span><span class="tx-val">Blue Carbon Testnet</span></div>
    <div class="tx-row"><span class="tx-lbl">Chain ID</span><span class="tx-val mono">31337</span></div>
    <div class="tx-row"><span class="tx-lbl">Latest Block</span><span class="tx-val mono" style="color:var(--gold)">#${chain.blockNumber}</span></div>
    <div class="tx-row"><span class="tx-lbl">Total Txns</span><span class="tx-val mono">${chain.txCount}</span></div>
    <div class="tx-row" style="border-bottom:none"><span class="tx-lbl">Status</span><span class="tx-val" style="color:var(--green)">● Live</span></div>`;

  document.getElementById('contract-stats-rows').innerHTML = `
    <div class="tx-row"><span class="tx-lbl">Contract</span><span class="tx-val">BlueCarbonToken</span></div>
    <div class="tx-row"><span class="tx-lbl">Address</span><span class="tx-val mono" style="color:var(--teal2);font-size:11px">${chain.contractAddress ? chain.contractAddress.slice(0,22)+'…' : 'Not deployed'}</span></div>
    <div class="tx-row"><span class="tx-lbl">Symbol</span><span class="tx-val mono" style="color:var(--gold)">BCT</span></div>
    <div class="tx-row"><span class="tx-lbl">Total Supply</span><span class="tx-val mono">${supply.toLocaleString()} BCT</span></div>
    <div class="tx-row" style="border-bottom:none"><span class="tx-lbl">Holders</span><span class="tx-val mono">${new Set(credits.map(c=>c.owner_id)).size}</span></div>`;

  const typeColors = { ProjectRegistered:'rgba(34,197,94,.08)', ProjectVerified:'rgba(20,184,166,.08)', CreditsMinted:'rgba(240,180,41,.08)', ProjectRejected:'rgba(244,63,94,.08)' };
  const typeIcons  = { ProjectRegistered:'🌿', ProjectVerified:'✅', CreditsMinted:'🪙', ProjectRejected:'❌' };
  const feed = document.getElementById('tx-feed');
  if (!chain.blocks.length) { feed.innerHTML = `<div class="empty"><span class="empty-icon">⛓️</span><h3>No transactions yet</h3></div>`; return; }
  feed.innerHTML = chain.blocks.map(b=>`
    <div class="block-card" style="background:${typeColors[b.type]||'var(--surf2)'}">
      <div class="block-num">#${b.num}</div>
      <div class="block-info">
        <div class="block-type">${typeIcons[b.type]||'📋'} ${b.type}</div>
        <div class="block-hash">${b.txHash?.slice(0,46)||b.hash}…</div>
        <div class="block-meta">${b.detail} · from ${b.from?.slice(0,20)}… · gas: ${b.gas}</div>
      </div>
      <div class="block-time">${new Date(b.timestamp).toLocaleString()}</div>
    </div>`).join('');
}

// ── CONTRACT PAGE ─────────────────────────────────────────────
async function renderContract() {
  const chain = DB.blockchain();
  if (chain.contractAddress) {
    document.getElementById('deploy-status-icon').textContent = '✅';
    document.getElementById('deploy-status-text').textContent = 'Contract Deployed';
    document.getElementById('deploy-addr-display').innerHTML  = `<div style="font-size:11px;color:var(--text2);margin-top:8px">Contract Address:</div><div class="deploy-addr">${chain.contractAddress}</div>`;
    document.getElementById('deploy-actions').innerHTML       = `<button class="btn btn-red btn-sm" onclick="undeployContract()">⚠️ Reset Contract (Dev Only)</button>`;
  } else {
    document.getElementById('deploy-status-icon').textContent = '⚙️';
    document.getElementById('deploy-status-text').textContent = 'Contract Not Deployed';
    document.getElementById('deploy-addr-display').innerHTML  = `<div style="color:var(--text2);font-size:13px;margin-top:8px">Deploy the BlueCarbonToken contract to enable minting.</div>`;
    document.getElementById('deploy-actions').innerHTML       = `
      <div id="deploy-mining" style="display:none;margin-bottom:10px">
        <div style="font-size:13px;display:flex;align-items:center;gap:8px">⚙️ Deploying<span class="mining-dots"><span>.</span><span>.</span><span>.</span></span></div>
        <div class="progress-bar"><div class="progress-fill" id="deploy-bar"></div></div>
      </div>
      <button class="btn btn-gold btn-sm" id="deploy-btn" onclick="deployContract()">🚀 Deploy BlueCarbonToken Contract</button>`;
  }

  document.getElementById('contract-functions').innerHTML = `<div style="font-size:12px;line-height:2;color:var(--text2)">
    ${[['registerProject()','NGO/Community','Register a restoration site'],['verifyProject(id)','Verifier/Admin','Approve a project'],
       ['rejectProject(id,reason)','Verifier/Admin','Reject with reason'],['mintCarbonCredits(id)','Verifier/Admin','Mint BCT tokens'],
       ['transferCredits(to,amount)','Token Holder','Transfer BCT'],['totalSupply()','Public View','Get total BCT supply'],
       ['balanceOf(addr)','Public View','Get wallet balance']]
    .map(([fn,role,desc])=>`<div style="padding:8px 0;border-bottom:1px solid var(--brd)">
      <div style="font-family:var(--mono);font-size:12px;color:var(--teal2)">${fn}</div>
      <div style="font-size:11px;color:var(--text2)">Role: ${role} — ${desc}</div>
    </div>`).join('')}
  </div>`;

  document.getElementById('abi-summary').innerHTML = `<div style="font-size:12px;line-height:1.8;color:var(--text2)">
    <div class="tx-row"><span class="tx-lbl">Name</span><span class="tx-val">BlueCarbonToken</span></div>
    <div class="tx-row"><span class="tx-lbl">Symbol</span><span class="tx-val mono" style="color:var(--gold)">BCT</span></div>
    <div class="tx-row"><span class="tx-lbl">Standard</span><span class="tx-val">ERC-20 compatible</span></div>
    <div class="tx-row"><span class="tx-lbl">Decimals</span><span class="tx-val mono">0</span></div>
    <div class="tx-row"><span class="tx-lbl">Compiler</span><span class="tx-val mono">Solidity ^0.8.20</span></div>
    <div class="tx-row" style="border-bottom:none"><span class="tx-lbl">License</span><span class="tx-val">MIT</span></div>
  </div>`;
}

async function deployContract() {
  document.getElementById('deploy-btn').disabled = true;
  document.getElementById('deploy-mining').style.display = 'block';
  const bar = document.getElementById('deploy-bar');
  for (const p of [20,45,65,82,95]) { await new Promise(r=>setTimeout(r,400+Math.random()*300)); bar.style.width = p+'%'; }
  const addr  = genAddress();
  const chain = DB.blockchain();
  chain.contractAddress = addr; chain.blockNumber++; chain.txCount++;
  chain.blocks.unshift({ num:chain.blockNumber, hash:genTxHash().slice(0,18), txHash:genTxHash(),
    type:'ContractDeployed', detail:`BlueCarbonToken deployed to ${addr.slice(0,16)}…`,
    from:currentUser.wallet, gas:'847,234', timestamp:new Date().toISOString() });
  DB.saveBlockchain(chain);
  bar.style.width = '100%';
  await new Promise(r=>setTimeout(r,400));
  toast(`✅ Contract deployed at ${addr.slice(0,20)}…`, 'success');
  renderContract(); loadDashboard();
}

function undeployContract() {
  if (!confirm('Reset contract address? Dev only.')) return;
  const chain = DB.blockchain(); chain.contractAddress = null; DB.saveBlockchain(chain);
  renderContract(); toast('Contract address reset','warn');
}

// ── MAP PAGE ──────────────────────────────────────────────────
function renderMap() {
  const projects = DB.projects();
  document.getElementById('map-sub').textContent = `${projects.length} projects`;
  setTimeout(() => {
    if (!leafMap) {
      leafMap = L.map('proj-map').setView([20.5937,78.9629],5);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap',maxZoom:18}).addTo(leafMap);
    } else {
      leafMap.eachLayer(l => { if (l instanceof L.CircleMarker) leafMap.removeLayer(l); });
    }
    const colors = { pending:'#f59e0b', verified:'#22c55e', minted:'#14b8a6', rejected:'#f43f5e' };
    projects.forEach(p => {
      if (!p.latitude||!p.longitude) return;
      L.circleMarker([+p.latitude,+p.longitude],{ radius:11, fillColor:colors[p.status]||'#22c55e', color:'rgba(0,0,0,.4)', weight:2, fillOpacity:.9 })
        .addTo(leafMap)
        .bindPopup(`<b>${p.name}</b><br/>${p.ecosystem_type} · ${p.area_hectares} ha<br/>CO₂: <b>${p.carbon_tonnes?.toLocaleString()||'?'} t</b><br/>Status: <b>${p.status}</b>`);
    });
  }, 100);
}

// ── USERS PAGE ────────────────────────────────────────────────
function renderUsers() {
  const users   = DB.users();
  const credits = DB.credits();
  document.getElementById('users-tbl').innerHTML = `<table>
    <thead><tr><th>#</th><th>Name</th><th>Email</th><th>Role</th><th>Organisation</th><th>Wallet</th><th>BCT</th><th>Joined</th></tr></thead>
    <tbody>${users.map(u => {
      const bct = credits.filter(c=>c.owner_id===u.id).reduce((s,c)=>s+c.amount_tonnes,0);
      return `<tr>
        <td class="mono" style="color:var(--text2)">#${u.id}</td>
        <td style="font-weight:600">${u.name}</td>
        <td style="color:var(--text2)">${u.email}</td>
        <td><span class="badge ${u.role==='admin'||u.role==='verifier'?'b-admin':'b-verified'}">${u.role.replace('_',' ')}</span></td>
        <td style="color:var(--text2)">${u.organisation||'—'}</td>
        <td class="mono" style="font-size:10px;color:var(--teal2)">${u.wallet?.slice(0,18)||'—'}…</td>
        <td class="mono" style="color:var(--gold)">${bct.toLocaleString()}</td>
        <td style="color:var(--text2)">${new Date(u.created).toLocaleDateString()}</td>
      </tr>`;
    }).join('')}</tbody>
  </table>`;
}
