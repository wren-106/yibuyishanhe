// 情景版渲染层：三幕氛围图为底 + Canvas 2D 金色同心圆热点 / 粒子流转 / 程序动效 / 扫描线。
// 画面为「情景演绎示意 · 非史实影像」（概念示意图口径），非实拍、非史料影像。
// 降级路线沿用策划案 §4.5：静态全景 + 2D 热点；lowFx 时关闭粒子与环视动画。
import { clamp, lerp, easeOut, rng, rgba, radialGlow } from '../core/utils.js';

const GOLD = '#e8c888';
const PAPER = '#f2ede2';
const WOOD = '#6b4c31';
const WOOD_LIGHT = '#a8845a';

const SCENE_FILES = ['./scenes/yudu.webp', './scenes/luding.webp', './scenes/caodi.webp'];
const IMAGES = SCENE_FILES.map(src => {
  const im = new Image();
  im.decoding = 'async';
  im.src = src;
  return im;
});

/** 等待三幕氛围图可用；超时也继续，drawScene 有渐变兜底 */
export function waitForScenes(timeout = 6000) {
  const one = im => new Promise(resolve => {
    if (im.complete) return resolve(im);
    const done = () => { im.removeEventListener('load', done); im.removeEventListener('error', done); resolve(im); };
    im.addEventListener('load', done); im.addEventListener('error', done);
    setTimeout(done, timeout);
  });
  return Promise.all(IMAGES.map(one));
}
export function sceneImages() { return IMAGES; }

/** 供交互层使用的热点（归一化坐标，r 为相对宽度半径） */
const HOTSPOTS = {
  0: [
    { id: 0, x: 0.255, y: 0.655, r: 0.052 },
    { id: 1, x: 0.505, y: 0.585, r: 0.052 },
    { id: 2, x: 0.755, y: 0.705, r: 0.052 },
  ],
  1: [{ id: 'bridge', x: 0.5, y: 0.66, r: 0.10 }],
  2: [
    { id: 'left', x: 0.29, y: 0.70, r: 0.075 },
    { id: 'right', x: 0.71, y: 0.70, r: 0.075 },
  ],
};
export function getHotspots(actIndex) { return HOTSPOTS[actIndex] || []; }

/* ---------------- 底层：氛围图 + 色调罩 ---------------- */
function drawBackground(ctx, W, H, idx, v) {
  const im = IMAGES[idx];
  if (im && im.complete && im.naturalWidth) {
    const base = Math.max(W / im.naturalWidth, H / im.naturalHeight);
    const scale = base * (1.14 + v.camera * 0.05);
    const dw = im.naturalWidth * scale, dh = im.naturalHeight * scale;
    const ox = (W - dw) / 2 - v.look * W * 0.055;
    const oy = (H - dh) / 2 + v.camera * H * 0.012;
    ctx.drawImage(im, ox, oy, dw, dh);
  } else {
    const palettes = [
      ['#04121f', '#0b2c3c', '#123c46'],
      ['#0a1a1a', '#17302c', '#22403a'],
      ['#0a1a16', '#183029', '#254032'],
    ][idx];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    palettes.forEach((c, i) => g.addColorStop(i / (palettes.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  // 统一深墨绿色调，保证三幕同色系
  ctx.fillStyle = rgba('#041a18', 0.14);
  ctx.fillRect(0, 0, W, H);
}

/** 金色浮尘：确定性粒子流转（程序动效能力卡） */
function dust(ctx, W, H, t, lowFx, seed) {
  if (lowFx) return;
  const r = rng(seed * 97 + 13);
  for (let i = 0; i < 44; i++) {
    const x0 = r() * W, y0 = r() * H;
    const sp = 5 + r() * 15, sz = 0.6 + r() * 1.7, ph = r() * 6.28;
    const y = ((y0 - t * sp) % H + H) % H;
    const x = x0 + Math.sin(t * 0.35 + ph) * 11;
    const a = 0.05 + 0.13 * (0.5 + 0.5 * Math.sin(t * 0.9 + ph));
    ctx.fillStyle = rgba(GOLD, a);
    ctx.beginPath(); ctx.arc(x, y, sz, 0, Math.PI * 2); ctx.fill();
  }
}

/* ---------------- 金色同心圆热点（概念图「点灯」光环） ---------------- */
function ring(ctx, x, y, r, alpha, t, active) {
  const pulse = 0.82 + 0.18 * Math.sin(t * 2.1 + x * 0.01);
  const a = alpha * pulse;
  ctx.save();
  radialGlow(ctx, x, y, r * 2.15, GOLD, a * (active ? 0.5 : 0.24));
  ctx.strokeStyle = rgba(GOLD, a * (active ? 0.92 : 0.42));
  ctx.lineWidth = active ? 1.8 : 1.2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = rgba(GOLD, a * 0.4);
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x, y, r * 0.68, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 1.36, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = rgba(GOLD, a * 0.32);
  const q = r * 1.62;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => {
    ctx.beginPath();
    ctx.moveTo(x + sx * q, y + sy * q); ctx.lineTo(x + sx * q * 0.72, y + sy * q * 0.72);
    ctx.stroke();
  });
  ctx.fillStyle = rgba(PAPER, a * 0.72);
  ctx.beginPath(); ctx.arc(x, y, active ? 2.6 : 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function hotspots(ctx, W, H, idx, v) {
  const hs = getHotspots(idx);
  hs.forEach(h => {
    const x = h.x * W, y = h.y * H, r = Math.max(30, W * h.r);
    let active = false, done = false;
    if (idx === 0) { active = h.id === v.progress; done = h.id < v.progress; }
    else if (idx === 1) active = true;
    else active = h.id === v.correctSide;
    const boost = (v.highlight && active) ? 1.7 : 1;
    ring(ctx, x, y, r, (active ? 0.9 : done ? 0.34 : 0.5) * boost, v.time, active);
  });
}

/* ---------------- 幕专属程序动效 ---------------- */
function lampGlow(ctx, W, H, v) {
  getHotspots(0).forEach((h, i) => {
    const lit = v.lamps[i] || 0, burst = v.lampBurst[i] || 0;
    if (lit <= 0 && burst <= 0) return;
    const x = h.x * W, y = h.y * H;
    const r = W * (0.13 + 0.16 * lit + 0.10 * burst);
    radialGlow(ctx, x, y, r, '#ffd08a', (0.28 + 0.42 * lit + 0.3 * burst));
    ctx.fillStyle = rgba('#fff3d6', 0.55 * lit + 0.45 * burst);
    ctx.beginPath(); ctx.ellipse(x, y - 2, 3.4, 5.6, 0, 0, Math.PI * 2); ctx.fill();
    // 水面金色光斑
    if (lit > 0) {
      ctx.save();
      ctx.globalAlpha = 0.32 * lit;
      const g = ctx.createLinearGradient(0, y, 0, y + H * 0.22);
      g.addColorStop(0, rgba('#ffd08a', 0.55)); g.addColorStop(1, rgba('#ffd08a', 0));
      ctx.fillStyle = g;
      ctx.fillRect(x - W * 0.018, y, W * 0.036, H * 0.22);
      ctx.restore();
    }
  });
}

function plank(ctx, x, y, w, h, alpha) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = WOOD;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.fillStyle = rgba(WOOD_LIGHT, 0.5);
  ctx.fillRect(x - w / 2, y - h / 2, w, 2);
  ctx.strokeStyle = rgba(GOLD, 0.55);
  ctx.lineWidth = 1;
  ctx.strokeRect(x - w / 2, y - h / 2, w, h);
  ctx.strokeStyle = rgba('#2a1c12', 0.55);
  for (let i = 1; i < 4; i++) {
    const ly = y - h / 2 + (h * i) / 4;
    ctx.beginPath(); ctx.moveTo(x - w / 2 + 3, ly); ctx.lineTo(x + w / 2 - 3, ly); ctx.stroke();
  }
  ctx.restore();
}

function bridgePlanks(ctx, W, H, v) {
  const x0 = 0.30, x1 = 0.70, y = 0.655 * H;
  const w = W * 0.078, h = Math.max(12, H * 0.017);
  for (let i = 0; i < 5; i++) {
    const tx = lerp(x0, x1, i / 4) * W;
    const fall = easeOut(v.planks[i] || 0);
    plank(ctx, tx, y - (1 - fall) * H * 0.10, w, h, fall);
    if (fall > 0.92) radialGlow(ctx, tx, y, w * 0.9, GOLD, 0.14);
  }
  // 按住时一块沿底链滑向对岸（长按铺板的即时反馈）
  if (v.plankSliding > 0 && v.plankSlidingIndex >= 0 && v.plankSlidingIndex < 5) {
    const i = v.plankSlidingIndex;
    const tx = lerp(x0, x1, i / 4) * W;
    const sx = lerp(0.16, tx / W, v.plankSliding) * W;
    plank(ctx, sx, y - H * 0.035, w * 0.9, h, 0.55 + 0.35 * v.plankSliding);
    radialGlow(ctx, sx, y - H * 0.035, w * 1.1, GOLD, 0.2);
  }
  // 铁索轻摆
  if (v.sway > 0) {
    ctx.save();
    ctx.strokeStyle = rgba(GOLD, 0.18 * v.sway);
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const yy = y - H * 0.075 + i * H * 0.075;
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.quadraticCurveTo(W / 2, yy + Math.sin(v.time * 9 + i) * 5 * v.sway, W, yy);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function grassRipples(ctx, W, H, v) {
  (v.ripples || []).forEach(r => {
    const age = clamp((v.time - r.at) / 1.2, 0, 1);
    radialGlow(ctx, r.x * W, r.y * H, W * 0.13 * (0.4 + age), GOLD, 0.3 * (1 - age));
    ctx.strokeStyle = rgba(GOLD, 0.65 * (1 - age));
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(r.x * W, r.y * H, W * 0.035 + W * 0.14 * age, 0, Math.PI * 2);
    ctx.stroke();
  });
  if (v.wrongSide) {
    const x = (v.wrongSide === 'left' ? 0.29 : 0.71) * W, y = 0.70 * H;
    ctx.strokeStyle = rgba(PAPER, 0.28); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, W * 0.09, 0, Math.PI * 2); ctx.stroke();
  }
  // 迷雾随探路渐开
  if (v.fogOpen > 0) {
    const g = ctx.createLinearGradient(0, H * 0.25, 0, H);
    g.addColorStop(0, rgba('#c9d6cf', 0.24 * (1 - v.fogOpen)));
    g.addColorStop(1, rgba('#c9d6cf', 0.42 * (1 - v.fogOpen)));
    ctx.fillStyle = g; ctx.fillRect(0, H * 0.25, W, H * 0.75);
  }
}

/* ---------------- 扫描实景（能力卡 2 / 可重放交互） ---------------- */
function scanLine(ctx, W, H, v) {
  if (v.scan == null || v.scan < 0 || v.scan > 1 || v.lowFx) return;
  const y = v.scan * H;
  const g = ctx.createLinearGradient(0, y - H * 0.09, 0, y + H * 0.02);
  g.addColorStop(0, rgba(GOLD, 0));
  g.addColorStop(0.75, rgba(GOLD, 0.10));
  g.addColorStop(1, rgba(GOLD, 0));
  ctx.fillStyle = g; ctx.fillRect(0, y - H * 0.09, W, H * 0.11);
  ctx.strokeStyle = rgba(GOLD, 0.85); ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  ctx.strokeStyle = rgba(GOLD, 0.25); ctx.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    const gx = (W * i) / 6;
    ctx.beginPath(); ctx.moveTo(gx, y - 6); ctx.lineTo(gx, y + 6); ctx.stroke();
  }
  // 四角扫描框
  const m = W * 0.05, s = W * 0.045;
  ctx.strokeStyle = rgba(GOLD, 0.5);
  [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(([x, yy, sx, sy]) => {
    ctx.beginPath();
    ctx.moveTo(x + sx * s, yy); ctx.lineTo(x, yy); ctx.lineTo(x, yy + sy * s);
    ctx.stroke();
  });
}

/* ---------------- 主入口 ---------------- */
export function drawScene(ctx, W, H, actIndex, v) {
  const idx = clamp(actIndex, 0, 2);
  ctx.save();
  drawBackground(ctx, W, H, idx, v);
  dust(ctx, W, H, v.time, v.lowFx, idx + 1);
  if (idx === 0) lampGlow(ctx, W, H, v);
  if (idx === 1) bridgePlanks(ctx, W, H, v);
  if (idx === 2) grassRipples(ctx, W, H, v);
  hotspots(ctx, W, H, idx, v);
  scanLine(ctx, W, H, v);
  ctx.restore();
}

/** 分享卡缩略图用的静态视图 */
export function thumbnailView(actIndex, time = 0) {
  return {
    time, actIndex, progress: 0, target: 3, phase: 'act', look: 0, lowFx: true,
    highlight: false, correctSide: 'left',
    lamps: [0, 0, 0], lampBurst: [0, 0, 0],
    planks: [0, 0, 0, 0, 0], plankSliding: 0, plankSlidingIndex: -1,
    sway: 0, camera: 0, fogOpen: 0, ripples: [], wrongSide: null,
    stepPulse: false, scan: -1,
  };
}
