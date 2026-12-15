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

window.addEventListener("resize", resizeCanvas);
window.addEventListener("orientationchange", resizeCanvas);

function gameLoop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  fps += ((1 / Math.max(dt, 0.001)) - fps) * 0.08;
  draw();
  requestAnimationFrame(gameLoop);
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#071927";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#9bc1ce";
  ctx.font = "12px Segoe UI";
  ctx.fillText(`FPS ${Math.round(fps)}`, 12, 22);
  ctx.textAlign = "right";
  ctx.fillText("FJORD RHEOSTAT // SYSTEM READY", W - 12, 22);
  ctx.textAlign = "left";
}

resizeCanvas();
requestAnimationFrame(gameLoop);
