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

function persistSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(saveData)); } catch (_) {}
}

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

const laneDefaults = [
  { name: "LANE 01", points: [{x:70,y:430},{x:1180,y:430}] },
  { name: "LANE 02", points: [{x:70,y:520},{x:1180,y:520}] },
  { name: "LANE 03", points: [{x:70,y:610},{x:1180,y:610}] },
  { name: "LANE 04", points: [{x:70,y:475},{x:390,y:475},{x:820,y:575},{x:1180,y:575}] },
  { name: "LANE 05", points: [{x:70,y:565},{x:390,y:565},{x:820,y:465},{x:1180,y:465}] }
];

let lanes = [];
let activeLane = 0;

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
  const laneCount = [2, 3, 4, 4, 5][index];
  createLaneControls(laneCount);
  transition(STATES.LEVEL_INTRO);
  overlay.innerHTML = `
    <div class="menu-card">
      <h1>SECTOR 0${index + 1}</h1>
      <p id="intro-description">Preparing fjord control systems...</p>
      <div class="menu-actions"><button id="intro-start" class="selected">ENTER SECTOR</button></div>
    </div>`;
  document.getElementById("intro-start").addEventListener("click", () => {
    overlay.classList.add("hidden");
    transition(STATES.PLAYING);
  });
}

window.addEventListener("keydown", event => {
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
  transition(STATES.PLAYING);
}

window.addEventListener("resize", resizeCanvas);
window.addEventListener("orientationchange", resizeCanvas);

document.getElementById("start-button").addEventListener("click", showLevelSelect);
document.getElementById("pause-button").addEventListener("click", () => state === STATES.PAUSED ? resumeGame() : pauseGame());
document.getElementById("restart-button").addEventListener("click", restartLevel);

showMenu();

function gameLoop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  fps += ((1 / Math.max(dt, 0.001)) - fps) * 0.08;
  ambientTime += dt;
  if (lanes.length) updateLaneControls(dt);
  draw();
  requestAnimationFrame(gameLoop);
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  drawEnvironment(levelIndex);
  ctx.fillStyle = "#9bc1ce";
  ctx.font = "12px Segoe UI";
  ctx.fillText(`FPS ${Math.round(fps)}`, 12, 22);
  ctx.textAlign = "right";
  ctx.fillText("FJORD RHEOSTAT // SYSTEM READY", W - 12, 22);
  ctx.textAlign = "left";
}

resizeCanvas();
requestAnimationFrame(gameLoop);
