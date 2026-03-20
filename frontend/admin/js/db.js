// ============================================================
//  Blue Carbon MRV — Admin Dashboard
//  File: frontend/admin/js/db.js
//  Shared database (localStorage) + crypto utilities
// ============================================================

const STORE_KEY = 'bcmrv2_';

// ── Shared Database ─────────────────────────────────────────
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

// ── Crypto Utilities ─────────────────────────────────────────
async function sha256(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
}

function genTxHash() {
  return '0x' + Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map(b => b.toString(16).padStart(2,'0')).join('');
}

function genAddress() {
  return '0x' + Array.from(crypto.getRandomValues(new Uint8Array(20)))
    .map(b => b.toString(16).padStart(2,'0')).join('');
}

function genIPFS() {
  const c = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  return 'Qm' + Array.from({length:44}, () => c[Math.floor(Math.random()*c.length)]).join('');
}

// ── Carbon Calculator (IPCC) ──────────────────────────────────
const RATES  = { MANGROVE:6, SEAGRASS:1.38, SALT_MARSH:2.18 };
const STOCKS = { MANGROVE:100, SEAGRASS:70, SALT_MARSH:50 };
const MATS   = { MANGROVE:20, SEAGRASS:10, SALT_MARSH:15 };

function calcCarbon(area, eco, yrs) {
  const r=RATES[eco]||6, s=STOCKS[eco]||100, m=MATS[eco]||20;
  return Math.round((r*area*yrs + Math.min(yrs/m,1)*s*area*3.67)*0.8*100)/100;
}

// ── Blockchain Mining ─────────────────────────────────────────
async function mineBlock(type, detail, from, ownerId) {
  const txHash = genTxHash();
  const chain  = DB.blockchain();
  chain.blockNumber++;
  chain.txCount++;
  chain.blocks.unshift({
    num: chain.blockNumber,
    hash: genTxHash().slice(0,18),
    txHash, type, detail,
    from: from || genAddress().slice(0,20)+'…',
    ownerId: ownerId || null,
    gas: Math.floor(28000 + Math.random()*40000).toLocaleString(),
    timestamp: new Date().toISOString()
  });
  DB.saveBlockchain(chain);
  document.getElementById('chain-num').textContent   = chain.blockNumber;
  document.getElementById('block-display').textContent = `Block #${chain.blockNumber}`;
  return txHash;
}
