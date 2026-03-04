import { PATH_D, PATH_VIEWBOX_W, PATH_VIEWBOX_H, REF_WIDTH, REF_HEIGHT, precomputePath } from "./path.js";
import { spawnAnts, tickAnts, emitRipple, findMousePathPosition } from "./ants.js";

// --- Kill previous animation loop on HMR ---
if (window.__antsAnimId) {
  cancelAnimationFrame(window.__antsAnimId);
}

// --- Canvas setup ---
const canvas = document.getElementById("trail-canvas");
const ctx = canvas.getContext("2d");

// --- SVG path setup ---
const pathEl = document.getElementById("trail-path");
pathEl.setAttribute("d", PATH_D);

const svg = document.getElementById("path-svg");
svg.setAttribute("viewBox", `0 0 ${PATH_VIEWBOX_W} ${PATH_VIEWBOX_H}`);

const { points: pathPoints, totalLength } = precomputePath(pathEl);

// --- Spawn ants ---
const ants = spawnAnts(totalLength);

// --- Mouse tracking ---
let mouseInfo = null;
const section = document.querySelector(".ants-section");

section.addEventListener("mousemove", (e) => {
  const rect = section.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  mouseInfo = {
    x: (e.clientX - rect.left) * dpr,
    y: (e.clientY - rect.top) * dpr,
  };
});

section.addEventListener("mouseleave", () => {
  mouseInfo = null;
});

// --- Food crumbs (click to drop) ---
let crumbs = [];

section.addEventListener("click", (e) => {
  const rect = section.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * REF_WIDTH;
  const y = ((e.clientY - rect.top) / rect.height) * REF_HEIGHT;
  crumbs.push({ x, y, spawnFrame: frameCount });
});

// --- Ripple system ---
let ripples = [];
let lastRippleFrame = -30;

// --- Sizing ---
function getCanvasSize() {
  const rect = section.getBoundingClientRect();
  const w = rect.width || REF_WIDTH;
  const h = rect.height || REF_HEIGHT;
  const dpr = window.devicePixelRatio || 1;
  return { w: w * dpr, h: h * dpr, dpr };
}

function resize() {
  const { w, h } = getCanvasSize();
  canvas.width = w;
  canvas.height = h;
}

window.addEventListener("resize", resize);
resize();

// --- Animation loop ---
let frameCount = 0;

function animate() {
  const { w, h } = getCanvasSize();

  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const scaleX = w / REF_WIDTH;
  const scaleY = h / REF_HEIGHT;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Remove fully done crumbs
  crumbs = crumbs.filter(c => !c.done);

  // Emit ripple from mouse position (throttled to 1 per 30 frames)
  if (mouseInfo && frameCount - lastRippleFrame >= 30) {
    const pathPos = findMousePathPosition(mouseInfo, pathPoints, scaleX, scaleY);
    if (pathPos >= 0) {
      emitRipple(ripples, pathPos, frameCount);
      lastRippleFrame = frameCount;
    }
  }

  tickAnts(ctx, ants, pathPoints, scaleX, scaleY, frameCount, mouseInfo, crumbs, ripples);

  frameCount++;
  window.__antsAnimId = requestAnimationFrame(animate);
}

animate();
