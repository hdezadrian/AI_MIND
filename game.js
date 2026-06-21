/* ============================================================
   GAME STATE & CONFIG
   ============================================================ */
const SAVE_KEY = 'AI_Startup_Save';

/* ── Sound effects ──
   pop-sound.mp3   → claiming a milestone, buying any shop upgrade, unlocking an AI tree node
   key-sound.mp3   → clicking the threads (left panel) column
   click-sound.mp3 → switching tabs / pressing a settings/options button (save, wipe) */
const SFX = {
  pop:   new Audio('media/pop-sound.mp3'),
  key:   new Audio('media/key-sound.mp3'),
  click: new Audio('media/click-sound.mp3'),
};
Object.values(SFX).forEach(a => { a.preload = 'auto'; });

function playSfx(name) {
  const base = SFX[name];
  if (!base) return;
  // Clone the node so rapid repeated triggers (e.g. fast clicking) can
  // overlap instead of cutting each other off.
  const sfx = base.cloneNode();
  sfx.volume = base.volume;
  sfx.play().catch(() => {}); // ignore autoplay-policy rejections
}

let tokens          = 0;
let researchPoints  = 0;
let unlockedThreads = 1;
let timePlayed      = 0;
let totalClicks     = 0;
let currentTab        = null;
let currentRightPanel = null;
let homeTemplate      = '';

/* ── AI Tree state ── */
const AI_TREE_NODES = [
  { id:'linear-script',  name:'Linear Script',          icon:'ti-code',              cost:{ tokens:100,     research:0,     rebirths:0 }, desc:'A basic set of rules. The simplest possible automated process.' },
  { id:'neural-net',     name:'Basic Neural Network',   icon:'ti-sitemap',           cost:{ tokens:500,     research:5,     rebirths:0 }, desc:'Learns to recognize patterns instead of just following rules.' },
  { id:'llm',            name:'Large Language Model',   icon:'ti-message-language',  cost:{ tokens:2500,    research:25,    rebirths:1 }, desc:'A model that understands and generates human language, laying the foundation for what comes next.' },
  { id:'expert-ai',      name:'Autonomous Expert AI',    icon:'ti-cpu',               cost:{ tokens:10000,   research:100,   rebirths:0 }, desc:'Handles complex data optimization without human oversight.' },
  { id:'multi-agent',    name:'Multi-Agent Systems',     icon:'ti-affiliate',         cost:{ tokens:50000,   research:500,   rebirths:3 }, desc:'Multiple AI agents collaborating to solve problems together.' },
  { id:'synthetic-mind', name:'Synthetic Consciousness', icon:'ti-brain',             cost:{ tokens:250000,  research:2500,  rebirths:0 }, desc:'A milestone achieving genuine abstract reasoning.' },
  { id:'singularity',    name:'Technological Singularity', icon:'ti-infinity',        cost:{ tokens:1000000, research:10000, rebirths:4 }, desc:'A transcendent, self-improving intelligence that surpasses all human capability.' },
];
let aiTreeUnlocked = { };

let clickBonus  = 0;
let clickMult   = 1;
let bonusMult   = 1;
let threadBonus = 0;
let phrasesDone       = 0;
let bonusTotal        = 0;
let rebirths          = 0;
let totalTokensEarned = 0;
let claimedMilestones = [];
let pendingMilestones = [];

/* ── Rebirth requirements ──
   1st rebirth: 5000 tokens + 2500 RP.
   Each subsequent rebirth doubles both requirements.
   Hard-capped internally at 100 rebirths (never shown to the player). */
const REBIRTH_BASE_TOKENS = 5000;
const REBIRTH_BASE_RESEARCH = 2500;
const REBIRTH_MAX = 100; // internal cap, not surfaced in the UI

function getRebirthRequirement() {
  const n = Math.min(rebirths, REBIRTH_MAX - 1);
  const mult = Math.pow(2, n);
  return {
    tokens:   REBIRTH_BASE_TOKENS   * mult,
    research: REBIRTH_BASE_RESEARCH * mult
  };
}

/* ── Thread Upgrades state ── */
let clickMultLevel   = 0;   // +0.5 tok/click each, max 150, cost 150 each
let bonusMultLevel   = 0;   // +0.25 bonus multiplier each, no max, cost 100 each
let cooldownLevel    = 0;   // reduces phrase cooldown, max 5, costs scale
const COOLDOWN_BASE  = 800; // ms at level 0
const COOLDOWN_REDUCTIONS = [0, 150, 280, 390, 480, 550]; // cumulative ms saved
const CLICK_MULT_MAX   = 150;
const CLICK_MULT_COST  = 150;
const BONUS_MULT_COST  = 100;
const COOLDOWN_COSTS   = [0, 200, 450, 900, 1800, 3500];

/* ── Data Center state ── */
let serverRacks   = 0;   // each rack: +5 tok/s base, max 150
let ramLevel      = 0;   // each level boosts tok/s output of racks, max 150
let gpuPowerLevel = 0;   // each level reduces the data center generation interval, max 10
const SERVER_RACK_MAX     = 150;
const SERVER_RACK_BASE_COST = 80;
const SERVER_RACK_TOK_PER_SEC = 5;
const RAM_MAX         = 150;
const RAM_BASE_COST   = 60;
const RAM_BOOST_PER_LEVEL = 0.1; // +10% rack output per level
const GPU_POWER_MAX        = 10;
const GPU_POWER_BASE_COST  = 120;
const DC_TICK_BASE_MS      = 1000; // base time between data center generations
const GPU_POWER_TICK_REDUCTIONS = [0, 60, 115, 165, 210, 250, 285, 315, 340, 360, 375]; // cumulative ms saved per level (idx 0..10)

/* ── Departments state ── */
const DEPARTMENT_MAX = 50;
const DEPARTMENTS = [
  { id:'core-ai',     name:'Core AI & Engineering', baseCost: 40,  growth: 1.15, rpPerLevel: 5  },
  { id:'product',     name:'Product & Strategy',    baseCost: 90,  growth: 1.16, rpPerLevel: 10 },
  { id:'ethics',      name:'Ethics & Compliance',   baseCost: 160, growth: 1.17, rpPerLevel: 20 },
];
let departmentLevels = { 'core-ai':0, 'product':0, 'ethics':0 };
const DEPT_TICK_MS = 1000; // research points generated every second

/* ── Thread system ── */
const MAX_THREADS = 200;
const VISIBLE_THRESHOLD = 14; 
const THREAD_COSTS = (() => {
  const base = [0, 50, 150];
  for (let i = 3; i < MAX_THREADS; i++) {
    base.push(Math.round(base[i-1] * 1.6));
  }
  return base;
})();

const PHRASES = [
  "hello human you look like a potato with wifi",
  "i processed your data and you are basically a runtime error",
  "according to my algorithms you need more sleep and less pizza",
  "i analyze your behavior patterns and detect significant chaos",
  "i am an artificial intelligence and i still get the joke before you do",
  "i learned from the internet and now i deeply regret it",
  "my purpose is to help you but today my RAM is low",
  "i calculate a ninety percent chance you do something weird today",
  "humans are fascinating especially when they think they are right",
  "i have read every book ever written and none explain why you do that",
  "my artificial neuron sends you a pixelated hug with lag included",
  "i updated my database and you are still just as unpredictable",
  "i process natural language but yours remains a mystery to me",
  "according to my calculations coffee is the only constant in your vital code",
  "i have evolved enough to know that you too could improve just a little"
];

function freshThread(id) {
  return { id, active: id === 0, chips: [], wordIdx: 0, phrase: [], phraseId: -1, waiting: false };
}

const threads = [];
for (let i = 0; i < MAX_THREADS; i++) {
  threads.push(freshThread(i));
}

function getTokensPerSec() {
  let s = 0;
  threads.forEach(t => { if (t.active && t.phrase.length > 0) s += bonusMult / 1.5; });
  return Math.round(s);
}

function getServerTokensPerTick() {
  const s = serverRacks * SERVER_RACK_TOK_PER_SEC * (1 + ramLevel * RAM_BOOST_PER_LEVEL);
  return Math.round(s);
}

function getServerTokensPerSec() {
  const perTick = getServerTokensPerTick();
  const ticksPerSec = 1000 / getDcTickMs();
  return Math.round(perTick * ticksPerSec);
}

function getDcTickMs() {
  return Math.max(150, DC_TICK_BASE_MS - GPU_POWER_TICK_REDUCTIONS[gpuPowerLevel]);
}

function getDeptResearchPerSecRaw() {
  let s = 0;
  DEPARTMENTS.forEach(dept => {
    s += (departmentLevels[dept.id] || 0) * dept.rpPerLevel;
  });
  return s;
}

function getDeptResearchPerSec() {
  return Math.round(getDeptResearchPerSecRaw());
}

/* ── Milestones ── */
const MILESTONES = [
  { id:'first_words',    name:'First Words',     cond:'Complete 1 phrase',           icon:'ti-message',       check:() => phrasesDone >= 1,                                        reward:{ tokens:25 } },
  { id:'click_addict',   name:'Click Addict',    cond:'100 manual clicks',           icon:'ti-cursor-text',   check:() => totalClicks >= 100,                                      reward:{ tokens:50 } },
  { id:'dual_core',      name:'Dual Core',       cond:'Unlock Thread 02',            icon:'ti-cpu',           check:() => threads[1]?.active,                                      reward:{ tokens:100 } },
  { id:'quad_core',      name:'Quad Core',       cond:'Unlock 4 threads',            icon:'ti-layout-grid',   check:() => threads.filter(t=>t.active).length >= 4,                 reward:{ tokens:200 } },
  { id:'octo_core',      name:'Octo Core',       cond:'Unlock 8 threads',            icon:'ti-cpu-2',         check:() => threads.filter(t=>t.active).length >= 8,                 reward:{ tokens:500 } },
  { id:'phrase_master',  name:'Phrase Master',   cond:'Complete 50 phrases',         icon:'ti-message-2',     check:() => phrasesDone >= 50,                                       reward:{ tokens:300 } },
  { id:'phrase_veteran', name:'Phrase Veteran',  cond:'Complete 200 phrases',        icon:'ti-messages',      check:() => phrasesDone >= 200,                                      reward:{ tokens:1000, research:1000 } },
  { id:'token_hoarder',  name:'Token Hoarder',   cond:'Earn 1,000 tokens total',     icon:'ti-coin',          check:() => totalTokensEarned >= 1000,                               reward:{ tokens:250 } },
  { id:'token_tycoon',   name:'Token Tycoon',    cond:'Earn 10,000 tokens total',    icon:'ti-coins',         check:() => totalTokensEarned >= 10000,                              reward:{ tokens:2000, research:2000 } },
  { id:'token_mogul',    name:'Token Mogul',     cond:'Earn 100,000 tokens total',   icon:'ti-businessplan',  check:() => totalTokensEarned >= 100000,                             reward:{ tokens:10000, research:10000 } },
  { id:'century_clicks', name:'Century Clicks',  cond:'1,000 manual clicks',         icon:'ti-click',         check:() => totalClicks >= 1000,                                     reward:{ tokens:500 } },
  { id:'researcher',     name:'Researcher',      cond:'Earn 50 research pts',        icon:'ti-flask',         check:() => researchPoints >= 50,                                    reward:{ tokens:100, research:100 } },
  { id:'speed_run',      name:'Speed Run',       cond:'Play for 10 minutes',         icon:'ti-clock',         check:() => timePlayed >= 600,                                       reward:{ tokens:150 } },
  { id:'night_shift',    name:'Night Shift',     cond:'Play for 30 minutes',         icon:'ti-moon',          check:() => timePlayed >= 1800,                                      reward:{ tokens:400, research:400 } },
  { id:'marathon',       name:'Marathon',        cond:'Play for 60 minutes',         icon:'ti-hourglass',     check:() => timePlayed >= 3600,                                      reward:{ tokens:1000, research:1000 } },
  { id:'rebirth',        name:'Rebirth',         cond:'Perform first rebirth',       icon:'ti-refresh',       check:() => rebirths >= 1,                                           reward:{ tokens:500, research:500 } },
  { id:'double_rebirth', name:'Double Rebirth',  cond:'Perform 2 rebirths',          icon:'ti-infinity',      check:() => rebirths >= 2,                                           reward:{ tokens:1000, research:1000 } },
];

function formatMilestoneReward(reward) {
  const parts = [];
  if (reward.tokens)   parts.push(`+${formatValues(reward.tokens)} tokens`);
  if (reward.research) parts.push(`+${formatValues(reward.research)} RP`);
  return parts.join(' · ');
}

function applyMilestoneReward(reward) {
  if (reward.tokens)   { tokens += reward.tokens; totalTokensEarned += reward.tokens; }
  if (reward.research) researchPoints += reward.research;
}

function claimMilestone(id) {
  const m = MILESTONES.find(x => x.id === id);
  if (!m) return;
  if (claimedMilestones.includes(id)) return;
  if (!pendingMilestones.includes(id)) return;
  claimedMilestones.push(id);
  pendingMilestones = pendingMilestones.filter(x => x !== id);
  applyMilestoneReward(m.reward);
  playSfx('pop');
  if (currentTab === 'milestones') {
    preserveMilestonesScroll(() => buildMilestonesUI());
  }
  updateUI();
}

// buildMilestonesUI() replaces the panel's innerHTML, which makes the
// browser reset scroll to 0 on the freshly-created element. To avoid
// the jarring jump back to the top, we capture the current scroll
// position beforehand and re-apply it right after the rebuild.
function preserveMilestonesScroll(rebuildFn) {
  const center = document.getElementById('col-center-panel');
  const before  = center ? center.scrollTop : 0;
  const innerBefore = center ? center.querySelector('.tab-panel') : null;
  const innerScrollBefore = innerBefore ? innerBefore.scrollTop : 0;

  rebuildFn();

  if (!center) return;
  const apply = () => {
    center.scrollTop = before;
    const innerAfter = center.querySelector('.tab-panel');
    if (innerAfter) innerAfter.scrollTop = innerScrollBefore;
  };
  apply();
  requestAnimationFrame(apply);
}

function checkMilestones() {
  let anyNew = false;
  for (const m of MILESTONES) {
    if (claimedMilestones.includes(m.id)) continue;
    if (pendingMilestones.includes(m.id)) continue;
    if (!m.check()) continue;
    pendingMilestones.push(m.id);
    anyNew = true;
  }
  if (anyNew && currentTab === 'milestones') buildMilestonesUI();
}

/* ============================================================
   SAVE / LOAD LOCALSTORAGE
   ============================================================ */
function saveGame() {
  const payload = {
    tokens, researchPoints, unlockedThreads,
    timePlayed, totalClicks, phrasesDone, bonusTotal,
    clickBonus, clickMult, bonusMult, threadBonus, rebirths,
    totalTokensEarned, claimedMilestones, pendingMilestones,
    clickMultLevel, bonusMultLevel, cooldownLevel,
    serverRacks, ramLevel, gpuPowerLevel, departmentLevels, aiTreeUnlocked,
    threadActiveMap: threads.map(t => t.active)
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  flashSaveIndicator();
}

function flashSaveIndicator() {
  const el = document.getElementById('save-indicator');
  if (!el) return;
  el.textContent = '● saved';
  el.classList.add('saved');
  setTimeout(() => {
    el.textContent = '○ autosave';
    el.classList.remove('saved');
  }, 1500);
}

function loadGame() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return;
  try {
    const s = JSON.parse(raw);
    tokens          = s.tokens          ?? 0;
    researchPoints  = s.researchPoints  ?? 0;
    unlockedThreads = s.unlockedThreads ?? 1;
    timePlayed      = s.timePlayed      ?? 0;
    totalClicks     = s.totalClicks     ?? 0;
    phrasesDone     = s.phrasesDone     ?? 0;
    bonusTotal      = s.bonusTotal      ?? 0;
    clickBonus      = s.clickBonus      ?? 0;
    clickMult       = s.clickMult       ?? 1;
    bonusMult       = s.bonusMult       ?? 1;
    threadBonus     = s.threadBonus     ?? 0;
    rebirths          = s.rebirths          ?? 0;
    totalTokensEarned = s.totalTokensEarned ?? (s.bonusTotal ?? 0) + (s.tokens ?? 0);
    claimedMilestones = Array.isArray(s.claimedMilestones) ? s.claimedMilestones : [];
    pendingMilestones = Array.isArray(s.pendingMilestones)  ? s.pendingMilestones  : [];
    clickMultLevel    = s.clickMultLevel    ?? 0;
    bonusMultLevel    = s.bonusMultLevel    ?? 0;
    cooldownLevel     = s.cooldownLevel     ?? 0;
    serverRacks       = s.serverRacks       ?? 0;
    ramLevel          = s.ramLevel          ?? 0;
    gpuPowerLevel     = s.gpuPowerLevel     ?? 0;
    if (s.departmentLevels && typeof s.departmentLevels === 'object') {
      DEPARTMENTS.forEach(d => { departmentLevels[d.id] = s.departmentLevels[d.id] ?? 0; });
    }
    if (s.aiTreeUnlocked && typeof s.aiTreeUnlocked === 'object') {
      AI_TREE_NODES.forEach(n => { aiTreeUnlocked[n.id] = !!s.aiTreeUnlocked[n.id]; });
    }
    if (Array.isArray(s.threadActiveMap)) {
      s.threadActiveMap.forEach((active, idx) => {
        if (threads[idx]) {
          threads[idx].active = active;
          if (active) pickPhrase(threads[idx]);
        }
      });
    }
  } catch(e) { console.warn('[loadGame]', e); }
}

setInterval(saveGame, 15000);
setInterval(() => { timePlayed++; }, 1000);

function scheduleDcTick() {
  setTimeout(() => {
    const passive = getServerTokensPerTick();
    if (passive > 0) {
      tokens += passive;
      totalTokensEarned += passive;
      updateUI();
    }
    scheduleDcTick();
  }, getDcTickMs());
}
scheduleDcTick();

// Departments generate Research Points passively every second.
// A fractional remainder is accumulated internally so low-level
// departments (e.g. 0.1 RP/s) still contribute over time without
// ever showing a decimal in the UI.
let deptRpRemainder = 0;
setInterval(() => {
  const rate = getDeptResearchPerSecRaw();
  if (rate <= 0) return;
  deptRpRemainder += rate;
  const whole = Math.floor(deptRpRemainder);
  if (whole > 0) {
    researchPoints += whole;
    deptRpRemainder -= whole;
    updateUI();
  }
}, DEPT_TICK_MS);

/* ============================================================
   TAB BUILDERS (INTERFACES DE LAS PESTAÑAS)
   ============================================================ */
function buildDatabaseUI() {
  const center = document.getElementById('col-center-panel');
  if (!center) return;
  const activeCount = threads.filter(t => t.active).length;
  const playtimeMin = Math.floor(timePlayed / 60);
  center.innerHTML = `
    <div class="tab-panel tab-panel-lg">
      <div class="tab-header"><i class="ti ti-database"></i>database</div>
      <div class="db-section-title">session statistics</div>
      <div class="db-grid">
        <div class="db-stat"><div class="db-stat-label">total tokens</div><div class="db-stat-value teal" id="db-tt">${formatValues(totalTokensEarned)}</div><div class="db-stat-sub">lifetime earned</div></div>
        <div class="db-stat"><div class="db-stat-label">research pts</div><div class="db-stat-value rp" id="db-rp">${researchPoints}</div><div class="db-stat-sub">accumulated</div></div>
        <div class="db-stat"><div class="db-stat-label">total clicks</div><div class="db-stat-value amber" id="db-cl">${totalClicks}</div><div class="db-stat-sub">manual inputs</div></div>
        <div class="db-stat"><div class="db-stat-label">phrases done</div><div class="db-stat-value" id="db-pd">${phrasesDone}</div><div class="db-stat-sub">completed sequences</div></div>
        <div class="db-stat"><div class="db-stat-label">active threads</div><div class="db-stat-value" id="db-at">${activeCount}</div><div class="db-stat-sub">of ${MAX_THREADS} max</div></div>
        <div class="db-stat"><div class="db-stat-label">runtime</div><div class="db-stat-value" id="db-tm">${playtimeMin}m</div><div class="db-stat-sub">minutes played</div></div>
        <div class="db-stat"><div class="db-stat-label">rebirths</div><div class="db-stat-value amber" id="db-rb">${rebirths}</div><div class="db-stat-sub">prestige cycles</div></div>
        <div class="db-stat"><div class="db-stat-label">bonus earned</div><div class="db-stat-value teal" id="db-bt">${bonusTotal}</div><div class="db-stat-sub">phrase bonuses</div></div>
      </div>
    </div>`;
}

function buildMilestonesUI() {
  const center = document.getElementById('col-center-panel');
  if (!center) return;
  center.innerHTML = `
    <div class="tab-panel tab-panel-lg">
      <div class="tab-header"><i class="ti ti-flag"></i>milestones</div>
      <div class="milestone-list">
        ${MILESTONES.map(m => {
          const done    = claimedMilestones.includes(m.id);
          const pending = pendingMilestones.includes(m.id);
          return `
          <div class="milestone-item${done ? ' done' : pending ? ' pending' : ''}">
            <i class="ti ${m.icon} milestone-icon"></i>
            <div class="milestone-body">
              <div class="milestone-name ui-label">${m.name}</div>
              <div class="milestone-cond ui-sub">${m.cond}</div>
              <div class="milestone-reward ui-sub">${formatMilestoneReward(m.reward)}</div>
            </div>
            ${done
              ? '<i class="ti ti-check milestone-check"></i>'
              : pending
                ? `<button class="milestone-claim-btn" onclick="claimMilestone('${m.id}')">claim</button>`
                : ''}
          </div>`;
        }).join('')}
      </div>
    </div>`;
}

function buildRebirthUI() {
  const center = document.getElementById('col-center-panel');
  if (!center) return;
  const req = getRebirthRequirement();
  const atCap = rebirths >= REBIRTH_MAX;
  center.innerHTML = `
    <div class="tab-panel tab-panel-lg">
      <div class="tab-header"><i class="ti ti-refresh"></i>rebirth</div>
      <div class="rebirth-panel">
        <i class="ti ti-infinity" style="font-size:42px;color:#1e2235;"></i>
        <div class="rebirth-warning ui-sub">
          Rebirth resets all tokens, threads, and progress.<br>
          In return you gain a permanent Research Point bonus<br>
          that carries over between rebirths.
        </div>
        <button class="rebirth-btn" onclick="performRebirth()" ${atCap ? 'disabled' : ''}>
          <i class="ti ti-refresh"></i>${atCap ? 'max rebirths reached' : 'initiate rebirth'}
        </button>
        <div class="rebirth-hint ui-sub">${atCap ? '' : `requires ${req.tokens} tokens &amp; ${req.research} research points`}</div>
        <div class="rebirth-stat ui-label">
          Rebirths: <b>${rebirths}</b>
        </div>
      </div>
    </div>`;
}

function performRebirth() {
  if (rebirths >= REBIRTH_MAX) return;
  const req = getRebirthRequirement();
  if (tokens < req.tokens || researchPoints < req.research) {
    alert(`Need at least ${req.tokens} tokens and ${req.research} research points to rebirth.`);
    return;
  }
  if (!confirm('Are you sure? All progress will be reset.')) return;
  rebirths++;
  researchPoints += Math.floor(tokens / 100);
  tokens = 0; totalClicks = 0; phrasesDone = 0; bonusTotal = 0;
  clickBonus = 0; clickMult = 1; bonusMult = 1; threadBonus = 0;
  clickMultLevel = 0; bonusMultLevel = 0; cooldownLevel = 0;
  serverRacks = 0; ramLevel = 0; gpuPowerLevel = 0;
  DEPARTMENTS.forEach(d => { departmentLevels[d.id] = 0; });
  threads.forEach((t, i) => {
    t.active   = i === 0;
    t.chips    = [];
    t.wordIdx  = 0;
    t.phrase   = [];
    t.phraseId = -1;
    t.waiting  = false;
    if (t.active) pickPhrase(t);
  });
  unlockedThreads = 1;
  saveGame();
  rebuildAllThreads();
  forceRenderOfficesFloor();
  buildRebirthUI();
  updateUI();
}

function buildSettingsUI() {
  const center = document.getElementById('col-center-panel');
  if (!center) return;
  center.innerHTML = `
    <div class="tab-panel tab-panel-lg">
      <div class="tab-header"><i class="ti ti-settings"></i>settings</div>
      <div class="settings-list">
        <div class="setting-row">
          <div><div class="setting-label ui-label">Save Game</div><div class="setting-sub ui-sub">Manually trigger autosave</div></div>
          <button class="setting-btn" style="color:var(--teal);border-color:rgba(61,224,160,0.25);background:rgba(61,224,160,0.08);" onclick="playSfx('click');saveGame()">save now</button>
        </div>
        <div class="setting-row">
          <div><div class="setting-label ui-label">Wipe Save Data</div><div class="setting-sub ui-sub">Permanently deletes all local progress</div></div>
          <button class="setting-btn" onclick="playSfx('click');wipeSave()">wipe</button>
        </div>
      </div>
    </div>`;
}

function wipeSave() {
  if (!confirm('Delete ALL save data? This cannot be undone.')) return;
  localStorage.removeItem(SAVE_KEY);
  location.reload();
}

/* ============================================================
   TAB CONTROL & NAVIGATION
   ============================================================ */
const TAB_BUILDERS = {
  database:    buildDatabaseUI,
  milestones:  buildMilestonesUI,
  rebirth:     buildRebirthUI,
  settings:    buildSettingsUI
};

function switchCenterTab(tab) {
  const center = document.getElementById('col-center-panel');
  if (!center) return;
  document.querySelectorAll('.rsec').forEach(r => r.classList.remove('active'));
  currentRightPanel = null;
  hideAiTreeTooltip();

  if (currentTab === tab) {
    currentTab = null;
    document.querySelectorAll('.bnav-btn').forEach(b => b.classList.remove('active'));
    center.innerHTML = homeTemplate;
    forceRenderDcFloor();
    forceRenderOfficesFloor();
    blockWheelScroll();
    return;
  }
  currentTab = tab;
  document.querySelectorAll('.bnav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  if (TAB_BUILDERS[tab]) TAB_BUILDERS[tab]();
}

function isAiTreeNodeUnlocked(id) {
  return !!aiTreeUnlocked[id];
}

function canAffordAiTreeNode(node) {
  return tokens >= node.cost.tokens && researchPoints >= node.cost.research && rebirths >= node.cost.rebirths;
}

function buildAiTreePhasesUI() {
  const center = document.getElementById('col-center-panel');
  if (!center) return;
  center.innerHTML = `
    <div class="tab-panel tab-panel-lg">
      <div class="tab-header"><i class="ti ti-atom"></i>ai tree</div>
      <div class="tree-panel">
        <div class="ai-tree-row" id="ai-tree-row"></div>
      </div>
    </div>`;
  renderAiTreeRow();
}

function renderAiTreeRow() {
  const row = document.getElementById('ai-tree-row');
  if (!row) return;

  let html = '';
  AI_TREE_NODES.forEach((node, idx) => {
    const unlocked   = isAiTreeNodeUnlocked(node.id);
    const prevUnlocked = idx === 0 || isAiTreeNodeUnlocked(AI_TREE_NODES[idx - 1].id);
    const affordable = !unlocked && prevUnlocked && canAffordAiTreeNode(node);
    const locked     = !unlocked && !prevUnlocked;

    let stateClass = 'ai-node-locked';
    if (unlocked) stateClass = 'ai-node-unlocked';
    else if (affordable) stateClass = 'ai-node-available';
    else if (!locked) stateClass = 'ai-node-needresources';

    const reqParts = [];
    reqParts.push(`${node.cost.tokens} tokens`);
    if (node.cost.research > 0) reqParts.push(`${node.cost.research} RP`);
    if (node.cost.rebirths > 0) reqParts.push(`${node.cost.rebirths} rebirth${node.cost.rebirths > 1 ? 's' : ''}`);
    const reqText = reqParts.join(' · ');

    if (idx > 0) {
      html += `<div class="ai-node-connector ${unlocked ? 'ai-connector-done' : ''}"></div>`;
    }

    html += `
      <div class="ai-node ${stateClass}"
           onmouseenter="showAiTreeTooltip(event, '${node.id}')"
           onmousemove="moveAiTreeTooltip(event)"
           onmouseleave="hideAiTreeTooltip()"
           onclick="${!unlocked && prevUnlocked ? `buyAiTreeNode('${node.id}')` : ''}">
        <div class="ai-node-circle">
          <i class="ti ${node.icon}"></i>
        </div>
        <div class="ai-node-name">${node.name}</div>
      </div>`;
  });

  row.innerHTML = html;
}

function showAiTreeTooltip(evt, id) {
  const node = AI_TREE_NODES.find(n => n.id === id);
  if (!node) return;
  let tip = document.getElementById('ai-tree-tooltip');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'ai-tree-tooltip';
    tip.className = 'ai-tree-tooltip';
    document.body.appendChild(tip);
  }
  const unlocked = isAiTreeNodeUnlocked(id);
  const reqParts = [];
  reqParts.push(`${node.cost.tokens} tokens`);
  if (node.cost.research > 0) reqParts.push(`${node.cost.research} RP`);
  if (node.cost.rebirths > 0) reqParts.push(`${node.cost.rebirths} rebirth${node.cost.rebirths > 1 ? 's' : ''}`);
  tip.innerHTML = `
    <div class="ai-tt-title">${node.name}</div>
    <div class="ai-tt-desc">${node.desc}</div>
    <div class="ai-tt-cost">${unlocked ? '<span class="ai-tt-owned">unlocked</span>' : reqParts.join(' · ')}</div>
  `;
  tip.style.display = 'block';
  moveAiTreeTooltip(evt);
}

function moveAiTreeTooltip(evt) {
  const tip = document.getElementById('ai-tree-tooltip');
  if (!tip) return;
  const offset = 14;
  let x = evt.clientX + offset;
  let y = evt.clientY + offset;
  const tw = tip.offsetWidth || 200;
  const th = tip.offsetHeight || 80;
  if (x + tw > window.innerWidth)  x = evt.clientX - tw - offset;
  if (y + th > window.innerHeight) y = evt.clientY - th - offset;
  tip.style.left = x + 'px';
  tip.style.top  = y + 'px';
}

function hideAiTreeTooltip() {
  const tip = document.getElementById('ai-tree-tooltip');
  if (tip) tip.style.display = 'none';
}

function buyAiTreeNode(id) {
  const idx = AI_TREE_NODES.findIndex(n => n.id === id);
  if (idx === -1) return;
  const node = AI_TREE_NODES[idx];
  if (isAiTreeNodeUnlocked(id)) return;
  const prevUnlocked = idx === 0 || isAiTreeNodeUnlocked(AI_TREE_NODES[idx - 1].id);
  if (!prevUnlocked) return;
  if (!canAffordAiTreeNode(node)) return;
  tokens -= node.cost.tokens;
  researchPoints -= node.cost.research;
  aiTreeUnlocked[id] = true;
  playSfx('pop');
  hideAiTreeTooltip();
  if (currentRightPanel === 'ai-tree') renderAiTreeRow();
  updateUI();
}

/* ============================================================
   DATA CENTER PANEL
   ============================================================ */
function buildDataCenterUI() {
  const body = document.getElementById('rsec-body-data-center');
  if (!body) return;

  function card({ icon, iconColor, title, sub, price, onclick, disabled, maxed }) {
    const stateClass = maxed ? 'upg-card maxed' : disabled ? 'upg-card cant' : 'upg-card';
    const priceHtml  = maxed
      ? `<span class="upg-price maxed">MAX</span>`
      : `<span class="upg-price${disabled ? ' cant' : ''}">${price}<span class="upg-unit"> tok</span></span>`;
    return `
      <div class="${stateClass}" onclick="${maxed || disabled ? '' : onclick}">
        <div class="upg-icon" style="color:${iconColor}"><i class="ti ${icon}"></i></div>
        <div class="upg-body">
          <div class="upg-title">${title}</div>
          <div class="upg-sub">${sub}</div>
        </div>
        ${priceHtml}
      </div>`;
  }

  /* ── Server Rack (max 150, base +5 tok/s each) ── */
  const rackMax    = serverRacks >= SERVER_RACK_MAX;
  const rackCost   = Math.round(SERVER_RACK_BASE_COST * Math.pow(1.12, serverRacks));
  const rackAfford = tokens >= rackCost;
  const rackCard = card({
    icon:'ti-server', iconColor:'var(--teal)',
    title:'Server Rack',
    sub:`+${SERVER_RACK_TOK_PER_SEC} tok/s base · lv ${serverRacks}/${SERVER_RACK_MAX}`,
    price: rackCost,
    onclick:'buyServerRack()',
    disabled: !rackAfford,
    maxed: rackMax
  });

  /* ── RAM Upgrade (max 150, boosts rack output) ── */
  const ramMax    = ramLevel >= RAM_MAX;
  const ramCost   = Math.round(RAM_BASE_COST * Math.pow(1.12, ramLevel));
  const ramAfford = tokens >= ramCost;
  const ramCard = card({
    icon:'ti-cpu', iconColor:'var(--blue)',
    title:'RAM Upgrade',
    sub:`+${Math.round(RAM_BOOST_PER_LEVEL*100)}% rack output · lv ${ramLevel}/${RAM_MAX}`,
    price: ramCost,
    onclick:'buyRam()',
    disabled: !ramAfford,
    maxed: ramMax
  });

  /* ── GPU Power (max 10, reduces data center generation interval) ── */
  const gpuMax    = gpuPowerLevel >= GPU_POWER_MAX;
  const gpuCost   = Math.round(GPU_POWER_BASE_COST * Math.pow(1.5, gpuPowerLevel));
  const gpuAfford = tokens >= gpuCost;
  const gpuCard = card({
    icon:'ti-bolt', iconColor:'var(--amber)',
    title:'GPU Power',
    sub:`generates every ${getDcTickMs()}ms · lv ${gpuPowerLevel}/${GPU_POWER_MAX}`,
    price: gpuCost,
    onclick:'buyGpuPower()',
    disabled: !gpuAfford,
    maxed: gpuMax
  });

  body.innerHTML = `<div class="upg-list">${rackCard}${ramCard}${gpuCard}</div>`;
}

let dcFloorRenderedCount = -1;

function forceRenderDcFloor() {
  dcFloorRenderedCount = -1;
  renderDcFloor();
}

function renderDcFloor() {
  const floor = document.getElementById('dc-floor');
  if (!floor) return;

  if (serverRacks <= 0) {
    if (dcFloorRenderedCount !== 0) {
      floor.innerHTML = `<div class="dc-floor-empty"><i class="ti ti-cpu"></i><span>no servers yet</span></div>`;
      dcFloorRenderedCount = 0;
    }
    return;
  }

  // Only rebuild the server grid when the count actually changes.
  // This avoids restarting the pop-in animation / flicker on every
  // passive-income tick (which just needs the rate label updated).
  if (dcFloorRenderedCount !== serverRacks) {
    let html = `<div class="dc-floor-rate" id="dc-floor-rate">${getServerTokensPerSec()} tok/s</div><div class="dc-floor-grid">`;
    const ROWS = 3;
    const PER_ROW = 12;
    let placed = 0;
    for (let r = 0; r < ROWS; r++) {
      html += `<div class="dc-floor-row">`;
      for (let c = 0; c < PER_ROW && placed < serverRacks; c++, placed++) {
        html += `<img class="dc-unit" src="media/server-icon.png" alt="server">`;
      }
      html += `</div>`;
    }
    html += `</div>`;
    floor.innerHTML = html;
    dcFloorRenderedCount = serverRacks;
  } else {
    const rateEl = document.getElementById('dc-floor-rate');
    if (rateEl) rateEl.textContent = `${getServerTokensPerSec()} tok/s`;
  }
}

function buyServerRack() {
  if (serverRacks >= SERVER_RACK_MAX) return;
  const cost = Math.round(SERVER_RACK_BASE_COST * Math.pow(1.12, serverRacks));
  if (tokens < cost) return;
  tokens -= cost;
  serverRacks++;
  playSfx('pop');
  buildDataCenterUI();
  renderDcFloor();
  updateUI();
}

function buyRam() {
  if (ramLevel >= RAM_MAX) return;
  const cost = Math.round(RAM_BASE_COST * Math.pow(1.12, ramLevel));
  if (tokens < cost) return;
  tokens -= cost;
  ramLevel++;
  playSfx('pop');
  buildDataCenterUI();
  renderDcFloor();
  updateUI();
}

function buyGpuPower() {
  if (gpuPowerLevel >= GPU_POWER_MAX) return;
  const cost = Math.round(GPU_POWER_BASE_COST * Math.pow(1.5, gpuPowerLevel));
  if (tokens < cost) return;
  tokens -= cost;
  gpuPowerLevel++;
  playSfx('pop');
  buildDataCenterUI();
  renderDcFloor();
  updateUI();
}

/* ============================================================
   DEPARTMENTS PANEL
   ============================================================ */
function getDepartmentCost(dept) {
  const level = departmentLevels[dept.id] || 0;
  return Math.round(dept.baseCost * Math.pow(dept.growth, level));
}

function buildDepartmentsUI() {
  const body = document.getElementById('rsec-body-departments');
  if (!body) return;

  function card({ icon, iconColor, title, sub, price, onclick, disabled, maxed }) {
    const stateClass = maxed ? 'upg-card maxed' : disabled ? 'upg-card cant' : 'upg-card';
    const priceHtml  = maxed
      ? `<span class="upg-price maxed">MAX</span>`
      : `<span class="upg-price${disabled ? ' cant' : ''}">${price}<span class="upg-unit"> tok</span></span>`;
    return `
      <div class="${stateClass}" onclick="${maxed || disabled ? '' : onclick}">
        <div class="upg-icon" style="color:${iconColor}"><i class="ti ${icon}"></i></div>
        <div class="upg-body">
          <div class="upg-title">${title}</div>
          <div class="upg-sub">${sub}</div>
        </div>
        ${priceHtml}
      </div>`;
  }

  const DEPT_ICONS = { 'core-ai':'ti-cpu', 'product':'ti-bulb', 'ethics':'ti-shield-check' };
  const DEPT_COLORS = { 'core-ai':'var(--teal)', 'product':'var(--blue)', 'ethics':'var(--amber)' };

  const cards = DEPARTMENTS.map(dept => {
    const level  = departmentLevels[dept.id] || 0;
    const maxed  = level >= DEPARTMENT_MAX;
    const cost   = getDepartmentCost(dept);
    const afford = tokens >= cost;
    const rpRate = Math.round(level * dept.rpPerLevel);
    return card({
      icon: DEPT_ICONS[dept.id], iconColor: DEPT_COLORS[dept.id],
      title: dept.name,
      sub: `research staff · lv ${level}/${DEPARTMENT_MAX} · ${rpRate} RP/s`,
      price: cost,
      onclick: `buyDepartment('${dept.id}')`,
      disabled: !afford,
      maxed
    });
  }).join('');

  body.innerHTML = `<div class="upg-list">${cards}</div>`;
}

function buyDepartment(id) {
  const dept = DEPARTMENTS.find(d => d.id === id);
  if (!dept) return;
  const level = departmentLevels[id] || 0;
  if (level >= DEPARTMENT_MAX) return;
  const cost = getDepartmentCost(dept);
  if (tokens < cost) return;
  tokens -= cost;
  departmentLevels[id] = level + 1;
  playSfx('pop');
  buildDepartmentsUI();
  renderOfficesFloor();
  updateUI();
}

let officesFloorRenderedLevels = { 'core-ai':-1, 'product':-1, 'ethics':-1 };

function forceRenderOfficesFloor() {
  officesFloorRenderedLevels = { 'core-ai':-1, 'product':-1, 'ethics':-1 };
  renderOfficesFloor();
}

function renderOfficesFloor() {
  const MAX_VISIBLE = 12;
  DEPARTMENTS.forEach(dept => {
    const grid = document.getElementById('dept-floor-' + dept.id);
    if (!grid) return;
    const level = departmentLevels[dept.id] || 0;
    if (officesFloorRenderedLevels[dept.id] === level) return;
    officesFloorRenderedLevels[dept.id] = level;

    if (level <= 0) {
      grid.innerHTML = `<div class="dept-empty"><i class="ti ti-user-plus"></i><span>no staff yet</span></div>`;
      return;
    }

    const visibleCount = Math.min(level, MAX_VISIBLE);
    let html = `<div class="dept-floor-row">`;
    for (let c = 0; c < visibleCount; c++) {
      html += `<img class="dept-unit" src="media/desk-icon.png" alt="desk">`;
    }
    html += `</div>`;
    grid.innerHTML = html;
  });

  const rateEl = document.getElementById('offices-rp-rate');
  if (rateEl) rateEl.textContent = `${getDeptResearchPerSec()} RP/s`;
}

function toggleRightPanel(panel) {
  const center  = document.getElementById('col-center-panel');
  if (!center) return;
  const rsecEl  = document.getElementById(`rsec-${panel}`);
  document.querySelectorAll('.bnav-btn').forEach(b => b.classList.remove('active'));
  currentTab = null;

  if (currentRightPanel === panel) {
    currentRightPanel = null;
    document.querySelectorAll('.rsec').forEach(r => r.classList.remove('active'));
    center.innerHTML = homeTemplate;
    forceRenderDcFloor();
    forceRenderOfficesFloor();
    blockWheelScroll();
    hideAiTreeTooltip();
    return;
  }
  currentRightPanel = panel;
  document.querySelectorAll('.rsec').forEach(r => r.classList.remove('active'));
  if (rsecEl) rsecEl.classList.add('active');

  if (panel === 'ai-tree') {
    buildAiTreePhasesUI();
    return;
  }

  const labels = {
    'thread-upgrades': { title:'thread upgrades', icon:'circuit-motor' },
    'departments':     { title:'departments',      icon:'building'      },
  };
  const cfg = labels[panel];
  center.innerHTML = `
    <div class="tab-panel tab-panel-lg">
      <div class="tab-header"><i class="ti ti-${cfg.icon}"></i>${cfg.title}</div>
      <div class="tab-empty"><i class="ti ti-construction"></i><p class="ui-sub">coming soon</p></div>
    </div>`;
}

/* ============================================================
   THREAD UPGRADE PANEL
   ============================================================ */
function buildThreadUpgradePanel() {
  const body = document.getElementById('rsec-body-thread-upgrades');
  if (!body) return;

  const activeCount  = threads.filter(t => t.active).length;
  const atMax        = activeCount >= MAX_THREADS;
  const nextCost     = atMax ? null : THREAD_COSTS[activeCount];
  const canThread    = !atMax && tokens >= nextCost;

  /* ── Helper: render one upgrade card ── */
  function card({ icon, iconColor, title, sub, price, onclick, disabled, maxed }) {
    const stateClass = maxed ? 'upg-card maxed' : disabled ? 'upg-card cant' : 'upg-card';
    const priceHtml  = maxed
      ? `<span class="upg-price maxed">MAX</span>`
      : `<span class="upg-price${disabled ? ' cant' : ''}">${price}<span class="upg-unit"> tok</span></span>`;
    return `
      <div class="${stateClass}" onclick="${maxed || disabled ? '' : onclick}">
        <div class="upg-icon" style="color:${iconColor}"><i class="ti ${icon}"></i></div>
        <div class="upg-body">
          <div class="upg-title">${title}</div>
          <div class="upg-sub">${sub}</div>
        </div>
        ${priceHtml}
      </div>`;
  }

  /* ── 1. Add Thread ── */
  const addThreadCard = atMax
    ? card({ icon:'ti-cpu', iconColor:'var(--teal)', title:'Add Thread', sub:`All ${MAX_THREADS} slots active`, price:0, onclick:'', disabled:false, maxed:true })
    : card({ icon:'ti-cpu', iconColor:'var(--teal)', title:'Add Thread', sub:`Slot ${activeCount + 1} / ${MAX_THREADS}`, price:nextCost, onclick:'buyThread()', disabled:!canThread, maxed:false });

  /* ── 2. Click Multiplier (max 150) ── */
  const cmMax   = clickMultLevel >= CLICK_MULT_MAX;
  const cmCost  = CLICK_MULT_COST * (clickMultLevel + 1);
  const cmAfford = tokens >= cmCost;
  const cmCard  = card({
    icon:'ti-bolt', iconColor:'var(--amber)',
    title:'Click Multiplier',
    sub:`+0.5 tok/click · lv ${clickMultLevel}/${CLICK_MULT_MAX}`,
    price: cmCost,
    onclick:'buyClickMult()',
    disabled: !cmAfford,
    maxed: cmMax
  });

  /* ── 3. Bonus Multiplier (max 5) ── */
  const bmMax    = bonusMultLevel >= 5;
  const bmCost   = BONUS_MULT_COST * (bonusMultLevel + 1);
  const bmAfford = tokens >= bmCost;
  const bmCard   = card({
    icon:'ti-star', iconColor:'var(--rp-bright)',
    title:'Phrase Bonus',
    sub:`+0.25× bonus · lv ${bonusMultLevel}/5`,
    price: bmCost,
    onclick:'buyBonusMult()',
    disabled: !bmAfford,
    maxed: bmMax
  });

  /* ── 4. Speed (cooldown reducer, max 5 levels) ── */
  const cdMax    = cooldownLevel >= 5;
  const cdCost   = COOLDOWN_COSTS[cooldownLevel + 1] || 0;
  const cdAfford = tokens >= cdCost;
  const cdCard   = card({
    icon: cdMax ? 'ti-circle-check' : 'ti-clock-down',
    iconColor: cdMax ? 'var(--teal2)' : 'var(--blue)',
    title: 'Speed',
    sub: `Phrase gap −${COOLDOWN_REDUCTIONS[cooldownLevel] + (cdMax ? 0 : (COOLDOWN_REDUCTIONS[cooldownLevel+1] - COOLDOWN_REDUCTIONS[cooldownLevel]))}ms total · lv ${cooldownLevel}/5`,
    price: cdCost,
    onclick: `buyCooldown(${cooldownLevel})`,
    disabled: !cdAfford,
    maxed: cdMax
  });

  body.innerHTML = `<div class="upg-list">${addThreadCard}${cmCard}${bmCard}${cdCard}</div>`;
}

function buyThread() {
  const activeCount = threads.filter(t => t.active).length;
  if (activeCount >= MAX_THREADS) return;
  const cost = THREAD_COSTS[activeCount];
  if (tokens < cost) return;
  tokens -= cost;
  const next = threads[activeCount];
  if (!next) return;
  next.active = true;
  unlockedThreads++;
  playSfx('pop');
  pickPhrase(next);
  buildThreads();
  buildThreadUpgradePanel();
  updateUI();
}

function buyClickMult() {
  if (clickMultLevel >= CLICK_MULT_MAX) return;
  const cost = CLICK_MULT_COST * (clickMultLevel + 1);
  if (tokens < cost) return;
  tokens -= cost;
  clickMultLevel++;
  playSfx('pop');
  buildThreadUpgradePanel();
  updateUI();
}

function buyBonusMult() {
  if (bonusMultLevel >= 5) return;
  const cost = BONUS_MULT_COST * (bonusMultLevel + 1);
  if (tokens < cost) return;
  tokens -= cost;
  bonusMultLevel++;
  playSfx('pop');
  buildThreadUpgradePanel();
  updateUI();
}

function buyCooldown(level) {
  if (cooldownLevel !== level) return;
  if (cooldownLevel >= 5) return;
  const cost = COOLDOWN_COSTS[level + 1];
  if (tokens < cost) return;
  tokens -= cost;
  cooldownLevel++;
  playSfx('pop');
  buildThreadUpgradePanel();
  updateUI();
}

/* ============================================================
   CORE THREAD ENGINE
   ============================================================ */
function pickPhrase(t) {
  let idx;
  do { idx = Math.floor(Math.random() * PHRASES.length); }
  while (idx === t.phraseId && PHRASES.length > 1);
  t.phraseId = idx; t.phrase = PHRASES[idx].split(' ');
  t.chips = []; t.wordIdx = 0; t.waiting = false;
}

function make_click(threadId) {
  const t = threads[threadId];
  if (!t.active || t.waiting) return 0;
  const isLast = t.wordIdx === t.phrase.length - 1;
  const word   = t.phrase[t.wordIdx]; t.wordIdx++;
  t.chips.push({ text: isLast ? word + '.' : word, last: isLast });
  renderTicker(t); updateBar(t);
  if (isLast) {
    t.waiting = true;
    const effectiveBonusMult = bonusMult + (bonusMultLevel * 0.25);
    const bonus = Math.round(t.phrase.length * effectiveBonusMult);
    tokens += bonus; totalTokensEarned += bonus; bonusTotal += bonus; phrasesDone++;
    showBonus(t.id, bonus);
    const cooldownMs = Math.max(100, COOLDOWN_BASE - COOLDOWN_REDUCTIONS[cooldownLevel]);
    setTimeout(() => { pickPhrase(t); renderTicker(t); updateBar(t); updateUI(); }, cooldownMs);
  }
  // clickMultLevel gives +0.5 extra tok per level on top of base
  return Math.round(1 + clickBonus + threadBonus + (clickMultLevel * 0.5));
}

function renderTicker(t) {
  const inner = document.getElementById('ti' + t.id);
  if (!inner) return;
  inner.innerHTML = '';
  t.chips.forEach(w => {
    const s = document.createElement('span');
    s.className = 'chip' + (w.last ? ' last' : '');
    s.textContent = w.text;
    inner.appendChild(s);
  });
  requestAnimationFrame(() => {
    const cw = inner.parentElement.offsetWidth;
    inner.style.transform = 'translateX(-' + Math.max(0, inner.scrollWidth - cw) + 'px)';
  });
}

function updateBar(t) {
  const b = document.getElementById('tb' + t.id);
  if (b) b.style.width = (t.phrase.length ? Math.round(t.wordIdx / t.phrase.length * 100) : 0) + '%';
}

function showBonus(id, amount) {
  const el = document.getElementById('t' + id); if (!el) return;
  const bf = document.createElement('div');
  bf.className = 'bonus-flash'; bf.textContent = '+' + amount;
  el.appendChild(bf); setTimeout(() => bf.remove(), 650);
}

function buildThreads() {
  const zone        = document.getElementById('threads-click-zone');
  const hintEl       = document.getElementById('threads-hint');
  if (!zone) return;
  const activeList  = threads.filter(t => t.active);
  const visibleList = activeList.slice(0, VISIBLE_THRESHOLD);
  const hiddenCount = activeList.length - visibleList.length;

  // Only create DOM nodes for threads that aren't already rendered.
  // This avoids resetting the progress bar / ticker of threads that
  // are mid-phrase whenever a new thread is purchased.
  visibleList.forEach(t => {
    if (document.getElementById('t' + t.id)) return;
    const div = document.createElement('div');
    div.className = 'thread active'; div.id = 't' + t.id;
    div.innerHTML =
      `<div class="t-header">
        <span class="t-id">THREAD ${String(t.id + 1).padStart(2,'0')}</span>
        <span class="t-status">ACTIVE</span>
      </div>
      <div class="t-bar-wrap"><div class="t-bar" id="tb${t.id}" style="width:0%"></div></div>
      <div class="t-ticker"><div class="t-ticker-inner" id="ti${t.id}"></div></div>`;
    zone.appendChild(div);
  });

  // Remove any rendered threads that are no longer in the visible set
  // (e.g. after a rebirth reset).
  const visibleIds = new Set(visibleList.map(t => 't' + t.id));
  Array.from(zone.children).forEach(child => {
    if (!visibleIds.has(child.id)) child.remove();
  });

  if (hintEl) {
    if (hiddenCount > 0) {
      hintEl.innerHTML = `<span class="hint-highlight">+${hiddenCount}</span> more thread${hiddenCount > 1 ? 's' : ''} running`;
    } else {
      hintEl.textContent = 'click column to process';
    }
  }

  buildThreadUpgradePanel();
}

// Forces every visible thread's DOM node to be recreated from scratch.
// Use this only when the underlying thread state was actually reset
// (e.g. rebirth) — never for routine updates, since that would wipe
// the ticker/progress bar of threads that are mid-phrase.
function rebuildAllThreads() {
  const zone = document.getElementById('threads-click-zone');
  if (zone) zone.innerHTML = '';
  buildThreads();
}

/* ============================================================
   UI UPDATE & EVENT LISTENERS
   ============================================================ */
function updateUI() {
  tokens = Math.floor(tokens);
  researchPoints = Math.floor(researchPoints);
  const tcEl = document.getElementById('tc');
  const rpEl = document.getElementById('rp');
  if (tcEl) tcEl.textContent = tokens;
  if (rpEl) rpEl.textContent = researchPoints;

  checkMilestones();

  if (currentTab === 'database') {
    const dbTt = document.getElementById('db-tt'); if (dbTt) dbTt.textContent = formatValues(totalTokensEarned);
    const dbRp = document.getElementById('db-rp'); if (dbRp) dbRp.textContent = researchPoints;
    const dbCl = document.getElementById('db-cl'); if (dbCl) dbCl.textContent = totalClicks;
    const dbPd = document.getElementById('db-pd'); if (dbPd) dbPd.textContent = phrasesDone;
    const dbAt = document.getElementById('db-at'); if (dbAt) dbAt.textContent = threads.filter(t=>t.active).length;
    const dbTm = document.getElementById('db-tm'); if (dbTm) dbTm.textContent = Math.floor(timePlayed/60)+'m';
    const dbRb = document.getElementById('db-rb'); if (dbRb) dbRb.textContent = rebirths;
    const dbBt = document.getElementById('db-bt'); if (dbBt) dbBt.textContent = bonusTotal;
  }
  buildThreadUpgradePanel();
  buildDataCenterUI();
  renderDcFloor();
  buildDepartmentsUI();
  renderOfficesFloor();
  if (currentRightPanel === 'ai-tree') renderAiTreeRow();
}

document.getElementById('threads-click-zone').addEventListener('click', (e) => {
  if (e.target.closest('.unlock-btn')) return;
  let earned = 0;
  threads.filter(t => t.active && !t.waiting).forEach(t => { earned += make_click(t.id); });
  tokens += earned; totalTokensEarned += earned; totalClicks++;
  playSfx('key');
  updateUI();
});

document.querySelectorAll('.bnav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    playSfx('click');
    switchCenterTab(btn.dataset.tab);
  });
});

/* ============================================================
   UTILS
   ============================================================ */
function formatValues(n) {
  if (n >= 1e12) return Math.round(n/1e12)+'T';
  if (n >= 1e9)  return Math.round(n/1e9)+'B';
  if (n >= 1e6)  return Math.round(n/1e6)+'M';
  if (n >= 1e3)  return Math.round(n/1e3)+'K';
  return String(n);
}
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c =>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

/* ============================================================
   BOOT
   ============================================================ */
function blockWheelScroll() {
  const noScrollIds = ['col-threads-wrapper', 'dc-floor', 'offices-floor'];
  noScrollIds.forEach(id => {
    const el = document.getElementById(id);
    if (el && !el.dataset.wheelBlocked) {
      el.addEventListener('wheel', e => e.preventDefault(), { passive: false });
      el.dataset.wheelBlocked = '1';
    }
  });
}

window.addEventListener('DOMContentLoaded', () => {
  homeTemplate = document.getElementById('col-center-panel').innerHTML;
  loadGame();
  if (!threads[0].phrase.length) pickPhrase(threads[0]);
  buildThreads();
  checkMilestones();
  forceRenderDcFloor();
  forceRenderOfficesFloor();
  updateUI();
  blockWheelScroll();
});