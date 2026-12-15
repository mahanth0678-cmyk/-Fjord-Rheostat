"use strict";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const W = 1280;
const H = 720;

const STATES = Object.freeze({
  MENU: "menu",
  LEVEL_SELECT: "levelSelect",
  LEVEL_INTRO: "levelIntro",
  TUTORIAL: "tutorial",
  PLAYING: "playing",
  PAUSED: "paused",
  LEVEL_COMPLETE: "levelComplete",
  GAME_OVER: "gameOver",
  VICTORY: "victory"
});

const overlay = document.getElementById("overlay");
const rheostatList = document.getElementById("rheostat-list");
let state = STATES.MENU;
let previousState = STATES.MENU;
let lastTime = performance.now();
let fps = 60;
let levelIndex = 0;
let debugVisible = false;
let menuIndex = 0;
let ambientTime = 0;

const SAVE_KEY = "fjord-rheostat-save-v1";
let saveData = {
  unlocked: 1,
  levels: Array.from({ length: 5 }, () => ({ best: 0, stars: 0 }))
};

try {
  const stored = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (stored && Array.isArray(stored.levels)) {
    saveData = { ...saveData, ...stored };
  }
} catch (_) {
  // Storage can be unavailable in private or embedded contexts.
}

function unlockLevel(nextIndex) {
  saveData.unlocked = Math.max(saveData.unlocked, Math.min(5, nextIndex + 1));
  persistSave();
}

function persistSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(saveData)); } catch (_) {}
}

function showTutorial() {
  transition(STATES.TUTORIAL);
  const steps = [
    "Select a rheostat with 1–2 or click its lane panel.",
    "Drag the dial or use ←/→ to adjust resistance.",
    "Lower resistance increases belt speed.",
    "Watch cargo spacing and avoid the same lane gap.",
    "Red warning zones indicate collision risk.",
    "Clean deliveries build combo multipliers.",
    "Deliver cargo before the timer reaches zero."
  ];
  let step = 0;
  overlay.classList.remove("hidden");
  const render = () => {
    overlay.innerHTML = `<div class="menu-card"><h1>TRAINING ${step + 1}/7</h1><p>${steps[step]}</p><div class="menu-actions"><button id="tutorial-next" class="selected">${step === steps.length - 1 ? "BEGIN" : "NEXT"}</button></div></div>`;
    document.getElementById("tutorial-next").addEventListener("click", () => {
      step++;
      if (step >= steps.length) {
        overlay.classList.add("hidden");
        transition(STATES.PLAYING);
      } else render();
    });
  };
  render();
}

const LEVELS = [
  { name:"Rheostat Training", lanes:2, target:10, collisions:2, timer:180, spawn:2.8, maxSpeed:1, icebergs:[], hazards:[] },
  { name:"Glacier Crisis", lanes:3, target:20, collisions:3, timer:150, spawn:2.4, maxSpeed:1.05, icebergs:[{lane:1,progress:.58,size:42,pattern:"drift"}], hazards:["icebergs"] },
  { name:"Calving Season", lanes:4, target:28, collisions:3, timer:135, spawn:2.1, maxSpeed:1.1, icebergs:[{lane:0,progress:.46,size:50,pattern:"vertical"},{lane:2,progress:.68,size:48,pattern:"drift"}], hazards:["icebergs","calving"] },
  { name:"Whiteout Shift", lanes:4, target:36, collisions:3, timer:120, spawn:1.9, maxSpeed:1.15, icebergs:[{lane:1,progress:.55,size:52,pattern:"pause"},{lane:3,progress:.72,size:46,pattern:"drift"}], hazards:["blizzard","surges","icebergs"] },
  { name:"Fjord Master", lanes:5, target:50, collisions:4, timer:105, spawn:1.65, maxSpeed:1.2, icebergs:[{lane:0,progress:.42,size:58,pattern:"pause"},{lane:2,progress:.62,size:54,pattern:"vertical"},{lane:4,progress:.75,size:48,pattern:"drift"}], hazards:["blizzard","surges","calving","icebergs"] }
];

class Conveyor {
  constructor(lane, points, width = 48, speed = 1, direction = 1) {
    this.lane = lane;
    this.points = points;
    this.width = width;
    this.speed = speed;
    this.direction = direction;
  }

  draw(time) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#07131c";
    ctx.lineWidth = this.width + 16;
    ctx.beginPath();
    ctx.moveTo(this.points[0].x, this.points[0].y);
    for (let i = 1; i < this.points.length; i++) ctx.lineTo(this.points[i].x, this.points[i].y);
    ctx.stroke();
    ctx.strokeStyle = "#81949a";
    ctx.lineWidth = this.width + 8;
    ctx.stroke();
    ctx.strokeStyle = "#274552";
    ctx.lineWidth = this.width;
    ctx.stroke();
    ctx.strokeStyle = "#d7edf0";
    ctx.globalAlpha = .42;
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 24]);
    ctx.lineDashOffset = -(time * this.speed * 45 * this.direction);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

function detectCollisions() {
  warningFlash = Math.max(0, warningFlash - 1);
  for (let i = 0; i < cargos.length; i++) {
    for (let j = i + 1; j < cargos.length; j++) {
      const a = cargos[i], b = cargos[j];
      if (a.laneIndex === b.laneIndex && Math.abs(a.progress - b.progress) < .025) {
        registerCollision(a.position);
        b.progress = Math.max(0, b.progress - .02);
        break;
      }
    }
  }
  for (const cargo of cargos) {
    for (const iceberg of icebergs) {
      if (cargo.laneIndex !== iceberg.laneIndex) continue;
      const pos = iceberg.position();
      if (Math.hypot(cargo.position.x - pos.x, cargo.position.y - pos.y) < iceberg.size * .9) {
        registerCollision(pos);
        cargo.progress = Math.max(0, cargo.progress - .04);
      }
    }
  }
}

let collisionCooldown = 0;
function registerCollision(position) {
  if (collisionCooldown > 0) return;
  collisionCooldown = 1.2;
  collisions++;
  score = Math.max(0, score - 250);
  combo = 1;
  warningFlash = 18;
  spawnParticles(position.x, position.y, "#b9eef7", 24);
  synthTone(110, .18, "sawtooth", .055);
}

const laneDefaults = [
  { name: "LANE 01", points: [{x:70,y:430},{x:1180,y:430}] },
  { name: "LANE 02", points: [{x:70,y:520},{x:1180,y:520}] },
  { name: "LANE 03", points: [{x:70,y:610},{x:1180,y:610}] },
  { name: "LANE 04", points: [{x:70,y:475},{x:390,y:475},{x:820,y:575},{x:1180,y:575}] },
  { name: "LANE 05", points: [{x:70,y:565},{x:390,y:565},{x:820,y:465},{x:1180,y:465}] }
];

let lanes = [];
let activeLane = 0;
let cargos = [];
let cargoId = 0;
let spawnTimers = [];
let delivered = 0;
let score = 0;
let combo = 1;
let comboBest = 1;
let collisions = 0;
let timerRemaining = 180;
let icebergs = [];
let warningFlash = 0;
let comboPopups = [];
let splashes = [];
let blizzardTimer = 0;
let soundEnabled = true;
let audioContext = null;

function ensureAudio() {
  if (!soundEnabled) return null;
  if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state === "suspended") audioContext.resume();
  return audioContext;
}

function synthTone(frequency, duration = .08, type = "sine", gainValue = .035) {
  const ac = ensureAudio();
  if (!ac) return;
  const oscillator = ac.createOscillator();
  const gain = ac.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, ac.currentTime);
  gain.gain.setValueAtTime(gainValue, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, ac.currentTime + duration);
  oscillator.connect(gain).connect(ac.destination);
  oscillator.start();
  oscillator.stop(ac.currentTime + duration);
}

function createLaneControls(count) {
  lanes = laneDefaults.slice(0, count).map((lane, i) => ({
    ...lane,
    resistance: 35,
    targetResistance: 35,
    speed: 0,
    blocked: false,
    surgeTimer: 0
  }));
  rheostatList.innerHTML = "";
  lanes.forEach((lane, i) => {
    const el = document.createElement("div");
    el.className = `rheostat ${i === activeLane ? "active" : ""}`;
    el.dataset.lane = i;
    el.innerHTML = `<div class="dial"><span class="dial-label">${i + 1}</span></div>
      <div class="rheo-info"><div class="rheo-head"><span class="lane-name">${lane.name}</span><i class="lane-light"></i></div>
      <div class="resistance">${lane.resistance}%</div><small>SPEED <b class="speed-value">--</b></small>
      <div class="speedbar"><i></i></div></div>`;
    el.addEventListener("pointerdown", event => {
      activeLane = i;
      highlightActiveLane();
      el.setPointerCapture(event.pointerId);
      adjustResistanceFromPointer(event, i);
    });
    el.addEventListener("pointermove", event => {
      if (el.hasPointerCapture(event.pointerId)) adjustResistanceFromPointer(event, i);
    });
    rheostatList.appendChild(el);
  });
  highlightActiveLane();
}

function highlightActiveLane() {
  document.querySelectorAll(".rheostat").forEach((el, i) => el.classList.toggle("active", i === activeLane));
}

function loadLevel(n) {
  levelIndex = Math.max(0, Math.min(4, n));
  const config = LEVELS[levelIndex];
  createLaneControls(config.lanes);
  cargos = [];
  icebergs = config.icebergs.map(item => new Iceberg(item.lane, item.progress, item.size, item.pattern));
  spawnTimers = lanes.map((_, i) => 1 + i * .7);
  delivered = 0;
  score = 0;
  combo = 1;
  comboBest = 1;
  collisions = 0;
  timerRemaining = config.timer;
  cargoId = 0;
  activeLane = 0;
  splashes = [];
  surgeTimer = 6;
  if (LEVELS[levelIndex].hazards.includes("calving")) {
    splashes.push({ x: 820, y: 380, life: 1.8, max: 1.8 });
  }
  highlightActiveLane();
  transition(STATES.PLAYING);
}

function adjustResistanceFromPointer(event, laneIndex) {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = Math.max(0, Math.min(event.clientX - rect.left, rect.width));
  const resistance = Math.round((1 - x / rect.width) * 100);
  lanes[laneIndex].targetResistance = Math.max(0, Math.min(100, resistance));
}

function updateLaneControls(dt) {
  lanes.forEach((lane, i) => {
    lane.resistance += (lane.targetResistance - lane.resistance) * Math.min(1, dt * 12);
    lane.speed = lane.blocked ? 0 : 0.18 + (1 - lane.resistance / 100) * 0.82;
    const el = document.querySelectorAll(".rheostat")[i];
    if (!el) return;
    el.querySelector(".resistance").textContent = `${Math.round(lane.resistance)}%`;
    el.querySelector(".speed-value").textContent = `${Math.round(lane.speed * 100)}%`;
    el.querySelector(".speedbar i").style.width = `${lane.speed * 100}%`;
    el.querySelector(".dial").style.transform = `rotate(${-135 + lane.resistance * 2.7}deg)`;
    el.querySelector(".lane-light").classList.toggle("blocked", lane.blocked);
    el.classList.toggle("surge", lane.surgeTimer > 0);
  });
}

class Cargo {
  constructor(laneIndex) {
    this.id = ++cargoId;
    this.laneIndex = laneIndex;
    this.progress = 0;
    this.position = { ...lanes[laneIndex].points[0] };
    this.radius = 10;
    this.delivered = false;
  }

  update(dt) {
    if (!lanes[this.laneIndex] || lanes[this.laneIndex].blocked) return;
    const speed = 105 + lanes[this.laneIndex].speed * 210;
    this.progress += (speed * dt) / 1110;
    this.position = pointOnPath(lanes[this.laneIndex].points, this.progress);
  }

  draw() {
    ctx.save();
    ctx.translate(this.position.x, this.position.y);
    ctx.shadowColor = "#9cecff";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#d7f7ff";
    ctx.beginPath();
    ctx.moveTo(0, -12); ctx.lineTo(13, -5); ctx.lineTo(10, 8);
    ctx.lineTo(-9, 9); ctx.lineTo(-14, -4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#75b4c7"; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
}

class Iceberg {
  constructor(laneIndex, progress = .58, size = 42, pattern = "drift") {
    this.laneIndex = laneIndex;
    this.progress = progress;
    this.size = size;
    this.phase = Math.random() * Math.PI * 2;
    this.pattern = pattern;
    this.blocked = true;
  }

  position() {
    const lane = lanes[this.laneIndex];
    if (!lane) return {x:0,y:0};
    const base = pointOnPath(lane.points, this.progress);
    let x = base.x;
    let y = base.y;
    if (this.pattern === "drift") x += Math.sin(ambientTime * .5 + this.phase) * 12;
    if (this.pattern === "vertical") y += Math.sin(ambientTime * .7 + this.phase) * 18;
    if (this.pattern === "pause") x += (Math.sin(ambientTime * .35 + this.phase) > .35 ? 14 : 0);
    return { x, y };
  }

  draw() {
    const p = this.position();
    ctx.save();
    ctx.strokeStyle = "#ff8c73";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 7]);
    ctx.beginPath(); ctx.arc(p.x, p.y, this.size + 10 + Math.sin(ambientTime * 4) * 4, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.translate(p.x, p.y);
    ctx.fillStyle = "#173f55";
    ctx.strokeStyle = "#b1edf4";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-this.size*.7, this.size*.35); ctx.lineTo(-this.size*.45,-this.size*.45);
    ctx.lineTo(this.size*.05,-this.size*.75); ctx.lineTo(this.size*.65,-this.size*.15);
    ctx.lineTo(this.size*.72,this.size*.42); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

function pointOnPath(points, progress) {
  if (!points.length) return { x: 0, y: 0 };
  const lengths = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const length = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    lengths.push(length); total += length;
  }
  let target = Math.max(0, Math.min(1, progress)) * total;
  for (let i = 0; i < lengths.length; i++) {
    if (target <= lengths[i]) {
      const t = target / lengths[i];
      return {
        x: points[i].x + (points[i + 1].x - points[i].x) * t,
        y: points[i].y + (points[i + 1].y - points[i].y) * t
      };
    }
    target -= lengths[i];
  }
  return { ...points[points.length - 1] };
}

function updateHUD() {
  const targets = [10, 20, 28, 36, 50];
  const limits = [2, 3, 3, 3, 4];
  const seconds = Math.max(0, Math.ceil(timerRemaining));
  const time = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  document.getElementById("hud-level").textContent = `0${levelIndex + 1}`;
  document.getElementById("hud-time").textContent = time;
  document.getElementById("hud-time").classList.toggle("warning", seconds <= 10);
  document.getElementById("hud-score").textContent = String(score).padStart(6, "0");
  document.getElementById("hud-cargo").textContent = delivered;
  document.getElementById("hud-target").textContent = targets[levelIndex];
  document.getElementById("hud-combo").textContent = `x${combo}`;
  document.getElementById("hud-impact").textContent = `${Math.max(0, limits[levelIndex] - collisions)} LEFT`;
  document.getElementById("message-text").textContent =
    seconds <= 10 ? "TIMER CRITICAL - DELIVER CLEANLY" :
    warningFlash > 0 ? "COLLISION WARNING - ADJUST A LANE" :
    `Lane ${activeLane + 1} selected - ${lanes[activeLane]?.resistance ? Math.round(lanes[activeLane].resistance) : 0}% resistance`;
}

function updateCargo(dt) {
  spawnTimers.forEach((value, i) => {
    spawnTimers[i] -= dt;
    if (spawnTimers[i] <= 0) {
      cargos.push(new Cargo(i));
      spawnTimers[i] = LEVELS[levelIndex].spawn + i * .12;
    }
  });
  detectCollisions();
  timerRemaining -= dt;
  for (let i = cargos.length - 1; i >= 0; i--) {
    cargos[i].update(dt);
    if (cargos[i].progress >= 1) {
      cargos[i].delivered = true;
      const deliveryPoint = { ...cargos[i].position };
      cargos.splice(i, 1);
      spawnParticles(deliveryPoint.x, deliveryPoint.y, "#9cecff", 14);
      delivered++;
      score += 100 * combo;
      if (combo < 3) combo++;
      else if (combo === 3) combo = 5;
      else if (combo === 5) combo = 7;
      comboBest = Math.max(comboBest, combo);
      timerRemaining += levelIndex >= 4 ? 3 : 2;
      comboPopups.push({ text: `CLEAN x${combo}`, x: 640, y: 320, life: 1.2 });
      synthTone(480 + combo * 35, .12, "triangle", .04);
    }
  }
  checkLevelOutcome();
}

let surgeTimer = 0;
let surgeInterval = 8;
function spawnParticles(x, y, color, count = 12) {
  for (let i = 0; i < count; i++) {
    particlePool.push({
      x, y, vx: (Math.random() - .5) * 180, vy: (Math.random() - .7) * 180,
      life: .5 + Math.random() * .7, maxLife: 1.2, color, size: 2 + Math.random() * 5
    });
  }
  if (particlePool.length > 300) particlePool.splice(0, particlePool.length - 300);
}
const particlePool = [];
function applyHazards(dt) {
  const hazards = LEVELS[levelIndex].hazards;
  if (hazards.includes("surges")) {
    surgeTimer -= dt;
    if (surgeTimer <= 0 && lanes.length) {
      const lane = lanes[Math.floor(Math.random() * lanes.length)];
      lane.targetResistance = Math.min(100, lane.targetResistance + 25);
      lane.surgeTimer = 3.5;
      surgeTimer = surgeInterval;
    }
  }
  lanes.forEach(lane => lane.surgeTimer = Math.max(0, lane.surgeTimer - dt));
  blizzardTimer += dt;
}

function checkLevelOutcome() {
  const config = LEVELS[levelIndex];
  if (delivered >= config.target) completeLevel();
  if (timerRemaining <= 0) gameOver("Time expired");
  if (collisions > config.collisions) gameOver("Collision limit reached");
}

function completeLevel() {
  if (state !== STATES.PLAYING) return;
  const collisionRatio = Math.max(0, 1 - collisions / LEVELS[levelIndex].collisions);
  const stars = collisionRatio > .75 && score > 1500 ? 3 : collisionRatio > .35 ? 2 : 1;
  const record = saveData.levels[levelIndex];
  record.best = Math.max(record.best, score);
  record.stars = Math.max(record.stars, stars);
  if (levelIndex < 4) unlockLevel(levelIndex + 1);
  persistSave();
  transition(levelIndex === 4 ? STATES.VICTORY : STATES.LEVEL_COMPLETE);
  overlay.classList.remove("hidden");
  overlay.innerHTML = `<div class="menu-card"><h1>${levelIndex === 4 ? "FJORD MASTER" : "SECTOR COMPLETE"}</h1>
    <p>Score ${String(score).padStart(6,"0")} // Best combo x${comboBest} // Collisions ${collisions}</p>
    ${levelIndex === 4 ? `<p>Overall best: ${saveData.levels.reduce((sum, record) => sum + record.best, 0).toString().padStart(6,"0")}</p>` : ""}
    <p>${"★".repeat(stars)}${"☆".repeat(3 - stars)}</p>
    <div class="menu-actions">${levelIndex < 4 ? '<button id="continue-button" class="selected">CONTINUE</button>' : '<button id="victory-menu" class="selected">MAIN MENU</button>'}<button id="complete-restart">REPLAY</button></div></div>`;
  if (levelIndex < 4) document.getElementById("continue-button").addEventListener("click", () => showLevelIntro(levelIndex + 1));
  else document.getElementById("victory-menu").addEventListener("click", showMenu);
  document.getElementById("complete-restart").addEventListener("click", () => loadLevel(levelIndex));
}

function gameOver(reason) {
  if (state !== STATES.PLAYING) return;
  transition(STATES.GAME_OVER);
  overlay.classList.remove("hidden");
  overlay.innerHTML = `<div class="menu-card"><h1>MISSION LOST</h1><p>${reason}</p><p>Delivered ${delivered}/${LEVELS[levelIndex].target}</p><div class="menu-actions"><button id="retry-button" class="selected">RETRY</button><button id="gameover-menu">MENU</button></div></div>`;
  document.getElementById("retry-button").addEventListener("click", () => loadLevel(levelIndex));
  document.getElementById("gameover-menu").addEventListener("click", showMenu);
}

function drawEnvironment(level) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#9fc8d8");
  sky.addColorStop(.48, "#3e7188");
  sky.addColorStop(.49, "#b9dde5");
  sky.addColorStop(1, "#08263a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#dceaf0";
  ctx.beginPath();
  ctx.moveTo(0, 350);
  for (let x = 0; x <= W; x += 160) {
    const h = 82 + 42 * Math.sin(x * .008 + level);
    ctx.lineTo(x + 80, 350 - h);
    ctx.lineTo(x + 160, 350);
  }
  ctx.lineTo(W, 350); ctx.closePath(); ctx.fill();

  ctx.fillStyle = "#789ead";
  ctx.beginPath(); ctx.moveTo(0, 350);
  for (let x = 0; x <= W; x += 210) {
    ctx.lineTo(x + 105, 260 - (x % 420) * .05);
    ctx.lineTo(x + 210, 350);
  }
  ctx.closePath(); ctx.fill();

  ctx.fillStyle = "#0b3a53";
  ctx.fillRect(0, 350, W, 370);
  ctx.strokeStyle = "rgba(150,220,235,.18)";
  ctx.lineWidth = 1;
  for (let y = 370; y < H; y += 18) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 20) {
      const yy = y + Math.sin(x * .018 + ambientTime * .8 + y) * 3;
      x === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  ctx.globalAlpha = .45;
  ctx.fillStyle = "#d8f1f5";
  for (let i = 0; i < 9; i++) {
    const x = ((i * 173 + ambientTime * (4 + i % 3)) % (W + 180)) - 90;
    const y = 330 + (i % 4) * 92;
    ctx.beginPath();
    ctx.moveTo(x - 32, y);
    ctx.lineTo(x - 18, y - 12);
    ctx.lineTo(x + 28, y - 7);
    ctx.lineTo(x + 38, y + 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function transition(nextState) {
  previousState = state;
  state = nextState;
  document.body.dataset.state = state;
  if (nextState === STATES.PAUSED) {
    // The paused state deliberately retains the live simulation snapshot.
  }
}

function resizeCanvas() {
  const wrap = document.getElementById("canvas-wrap");
  const rect = wrap.getBoundingClientRect();
  canvas.style.width = `${rect.width}px`;
  canvas.style.height = `${rect.height}px`;
}

function showMenu() {
  transition(STATES.MENU);
  overlay.classList.remove("hidden");
  overlay.innerHTML = `
    <div class="menu-card">
      <h1>FJORD RHEOSTAT</h1>
      <p>Balance five cargo lanes against the Arctic current.</p>
      <div class="menu-actions">
        <button id="menu-start" class="selected">START MISSION</button>
        <button id="menu-levels">LEVEL SELECT</button>
        <button id="menu-instructions">INSTRUCTIONS</button>
      </div>
    </div>`;
  document.getElementById("menu-start").addEventListener("click", showLevelSelect);
  document.getElementById("menu-levels").addEventListener("click", showLevelSelect);
  document.getElementById("menu-instructions").addEventListener("click", showInstructions);
  menuIndex = 0;
}

function showInstructions() {
  overlay.innerHTML = `
    <div class="menu-card">
      <h1>CONTROL NOTES</h1>
      <p>Select lanes with 1–5 or the left panel. Drag a dial or use ←/→ to change resistance. Lower resistance means faster cargo. Keep cargo separated and avoid red icebergs.</p>
      <div class="menu-actions"><button id="instructions-back" class="selected">BACK</button></div>
    </div>`;
  document.getElementById("instructions-back").addEventListener("click", showMenu);
}

function showLevelSelect() {
  transition(STATES.LEVEL_SELECT);
  overlay.classList.remove("hidden");
  let cards = "";
  for (let i = 0; i < 5; i++) {
    const unlocked = i < saveData.unlocked;
    const record = saveData.levels[i];
    cards += `<button class="level-button ${unlocked ? "" : "locked"}" data-level="${i}" ${unlocked ? "" : "disabled"}>
      <b>0${i + 1}</b><small>${unlocked ? `${record.stars ? "★".repeat(record.stars) : "OPEN"}` : "LOCKED"}</small>
    </button>`;
  }
  overlay.innerHTML = `
    <div class="menu-card">
      <h1>SELECT SECTOR</h1>
      <div class="level-grid">${cards}</div>
      <div class="menu-actions"><button id="levels-back" class="selected">BACK</button></div>
    </div>`;
  document.querySelectorAll(".level-button").forEach(button => {
    button.addEventListener("click", () => showLevelIntro(Number(button.dataset.level)));
  });
  document.getElementById("levels-back").addEventListener("click", showMenu);
}

function showLevelIntro(index) {
  levelIndex = index;
  loadLevel(index);
  transition(STATES.LEVEL_INTRO);
  overlay.innerHTML = `
    <div class="menu-card">
      <h1>SECTOR 0${index + 1}</h1>
      <p id="intro-description">${LEVELS[index].name} - Target ${LEVELS[index].target} cargo // ${LEVELS[index].collisions} impact limit</p>
      <div class="menu-actions"><button id="intro-start" class="selected">ENTER SECTOR</button></div>
    </div>`;
  document.getElementById("intro-start").addEventListener("click", () => {
    if (index === 0) showTutorial();
    else {
      overlay.classList.add("hidden");
      transition(STATES.PLAYING);
    }
  });
}

window.addEventListener("keydown", event => {
  if (event.key.toLowerCase() === "r") restartLevel();
  if (event.key.toLowerCase() === "d") debugVisible = !debugVisible;
  if (event.key === "[" && LEVELS[levelIndex]) LEVELS[levelIndex].spawn = Math.max(.8, LEVELS[levelIndex].spawn - .1);
  if (event.key === "]" && LEVELS[levelIndex]) LEVELS[levelIndex].spawn = Math.min(5, LEVELS[levelIndex].spawn + .1);
  if (/^[1-5]$/.test(event.key)) {
    const index = Number(event.key) - 1;
    if (lanes[index]) {
      activeLane = index;
      highlightActiveLane();
    }
  }
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    if (lanes[activeLane]) {
      lanes[activeLane].targetResistance = Math.max(0, Math.min(100,
        lanes[activeLane].targetResistance + (event.key === "ArrowRight" ? 5 : -5)));
    }
  }
  if (event.key === "Enter") {
    if (state === STATES.MENU) showLevelSelect();
    else if (state === STATES.LEVEL_INTRO) {
      overlay.classList.add("hidden");
      transition(STATES.PLAYING);
    }
  }
  if (event.key.toLowerCase() === "p" && (state === STATES.PLAYING || state === STATES.PAUSED)) {
    state === STATES.PAUSED ? resumeGame() : pauseGame();
  }
});

function pauseGame() {
  if (state !== STATES.PLAYING) return;
  transition(STATES.PAUSED);
  overlay.classList.remove("hidden");
  overlay.innerHTML = `<div class="menu-card"><h1>PAUSED</h1><p>Control systems holding.</p><div class="menu-actions"><button id="resume-button" class="selected">RESUME</button><button id="pause-restart">RESTART</button></div></div>`;
  document.getElementById("resume-button").addEventListener("click", resumeGame);
  document.getElementById("pause-restart").addEventListener("click", restartLevel);
}

function resumeGame() {
  overlay.classList.add("hidden");
  transition(STATES.PLAYING);
  lastTime = performance.now();
}

function restartLevel() {
  overlay.classList.add("hidden");
  if (lanes.length) loadLevel(levelIndex);
  else showLevelSelect();
}

window.addEventListener("resize", resizeCanvas);
window.addEventListener("orientationchange", resizeCanvas);

document.getElementById("start-button").addEventListener("click", showLevelSelect);
document.getElementById("pause-button").addEventListener("click", () => state === STATES.PAUSED ? resumeGame() : pauseGame());
document.getElementById("restart-button").addEventListener("click", restartLevel);
document.getElementById("sound-button").addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  document.getElementById("sound-state").textContent = soundEnabled ? "ON" : "OFF";
});

showMenu();

function gameLoop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  fps += ((1 / Math.max(dt, 0.001)) - fps) * 0.08;
  ambientTime += dt;
  if (lanes.length) updateLaneControls(dt);
  if (lanes.length && state === STATES.PLAYING) applyHazards(dt);
  if (lanes.length && state === STATES.PLAYING) updateCargo(dt);
  if (lanes.length) updateHUD();
  collisionCooldown = Math.max(0, collisionCooldown - dt);
  comboPopups.forEach(popup => { popup.life -= dt; popup.y -= 38 * dt; });
  comboPopups = comboPopups.filter(popup => popup.life > 0);
  particlePool.forEach(p => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; });
  while (particlePool.length && particlePool[0].life <= 0) particlePool.shift();
  splashes.forEach(splash => splash.life -= dt);
  splashes = splashes.filter(splash => splash.life > 0);
  draw();
  requestAnimationFrame(gameLoop);
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  drawEnvironment(levelIndex);
  lanes.forEach((lane, i) => {
    const belt = new Conveyor(i, lane.points, 42, lane.speed);
    belt.draw(ambientTime);
  });
  icebergs.forEach(iceberg => iceberg.draw());
  cargos.forEach(cargo => cargo.draw());
  comboPopups.forEach(popup => {
    ctx.save();
    ctx.globalAlpha = Math.min(1, popup.life * 2);
    ctx.fillStyle = "#ffd58a";
    ctx.font = "bold 22px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(popup.text, popup.x, popup.y);
    ctx.restore();
  });
  particlePool.forEach(p => {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1;
  splashes.forEach(splash => {
    ctx.save();
    ctx.globalAlpha = splash.life / splash.max;
    ctx.strokeStyle = "#dffcff";
    ctx.lineWidth = 4;
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(splash.x, splash.y);
      ctx.lineTo(splash.x + Math.cos(angle) * 70 * (1.8 - splash.life), splash.y - 30 - Math.sin(angle) * 18);
      ctx.stroke();
    }
    ctx.restore();
  });
  if (LEVELS[levelIndex].hazards.includes("blizzard")) {
    ctx.save();
    ctx.fillStyle = "rgba(220,245,250,.12)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(240,252,255,.72)";
    for (let i = 0; i < 70; i++) {
      const x = (i * 97 + ambientTime * (80 + i % 9)) % W;
      const y = (i * 53 + ambientTime * (160 + i % 7)) % H;
      ctx.beginPath(); ctx.arc(x, y, 1 + i % 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  ctx.fillStyle = "#9bc1ce";
  ctx.font = "12px Segoe UI";
  ctx.fillText(`FPS ${Math.round(fps)}`, 12, 22);
  ctx.textAlign = "right";
  ctx.fillText("FJORD RHEOSTAT // SYSTEM READY", W - 12, 22);
  ctx.textAlign = "left";
  if (debugVisible) {
    ctx.fillStyle = "rgba(4,16,27,.88)";
    ctx.fillRect(W - 220, 36, 208, 78);
    ctx.fillStyle = "#bfeaff";
    ctx.font = "12px Consolas";
    ctx.fillText("DEBUG  D: close  [ ]: spawn", W - 208, 58);
    ctx.fillText(`FPS ${fps.toFixed(1)}  Cargo ${cargos.length}`, W - 208, 78);
    ctx.fillText(`Spawn ${LEVELS[levelIndex].spawn.toFixed(1)}s  Collisions ${collisions}`, W - 208, 98);
  }
}

resizeCanvas();
requestAnimationFrame(gameLoop);
