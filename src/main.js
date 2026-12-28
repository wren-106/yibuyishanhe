import './styles.css';
import { ACTS, ACT_CARDS, ABILITIES, RULES, STEP_SIDES, VERSION, MARKER, DISCLAIMER } from './config.js';
import { GameCore, PHASE } from './core/state.js';
import { AudioEngine } from './core/audio.js';
import { vibrate } from './core/haptics.js';
import { clamp, fitCanvas } from './core/utils.js';
import { drawScene, getHotspots, waitForScenes } from './render/scenes.js';
import { renderShareCard, cardBlob } from './render/sharecard.js';
import { HUD } from './ui/hud.js';

const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d', { alpha: false });
const hud = new HUD();
const audio = new AudioEngine();
let size = fitCanvas(canvas, document.getElementById('app'), RULES.dprCap);

const clock = { now: 0, t: 0, last: 0 };
let started = false;
let lastInteraction = 0;
let hintShown = false;
let look = 0, lookIdleAt = 0;
let pointer = null;
let lowFx = false, slowAcc = 0;
let shareReady = false;
let muted = false;
let transitionTimers = [];

const fx = {
  sceneIndex: 0,
  lamps: [0, 0, 0], lampTarget: [0, 0, 0], lampBurst: [0, 0, 0],
  planks: [0, 0, 0, 0, 0], plankTarget: [0, 0, 0, 0, 0],
  plankSliding: 0, plankSlidingIndex: -1, plankStart: 0,
  sway: 0, swayAt: 0, camera: 0, cameraTarget: 0,
  fogOpen: 0, fogOpenTarget: 0,
  ripples: [], wrongSide: null, wrongAt: 0,
  stepPulse: false, stepAt: 0, stepSide: null,
  actDoneAt: 0, transitionProgress: 0,
  scan: -1, scanStart: 0,          // 扫描实景：0..1 进度，-1 为无
};

function emit(type, p = {}) {
  if (type === 'reset') { resetFx(); return; }
  if (type === 'lit') {
    const i = p.index;
    fx.lampTarget[i] = 1; fx.lampBurst[i] = 1;
    fx.cameraTarget = clamp(fx.cameraTarget + 0.16, 0, 1);
    audio.sfx('lamp'); vibrate(RULES.vibrateMs);
  } else if (type === 'plank') {
    fx.plankTarget[p.index] = 1;
    fx.plankSlidingIndex = p.index + 1;
    fx.plankStart = clock.now;
    fx.cameraTarget = clamp(fx.cameraTarget + 0.14, 0, 1);
    audio.sfx('plank'); audio.sfx('chain'); vibrate(RULES.vibrateMs);
  } else if (type === 'sway') {
    fx.sway = 1; fx.swayAt = clock.t;
    audio.sfx('chain');
  } else if (type === 'stepCorrect') {
    fx.ripples.push({ x: p.dir === 'left' ? 0.29 : 0.71, y: 0.70, at: clock.t });
    fx.stepPulse = true; fx.stepAt = clock.t; fx.stepSide = p.dir;
    fx.cameraTarget = clamp(fx.cameraTarget + 0.22, 0, 1);
    audio.sfx('step'); vibrate(RULES.vibrateMs);
  } else if (type === 'stepWrong') {
    fx.wrongSide = p.dir; fx.wrongAt = clock.t;
    audio.sfx('wrong');
  } else if (type === 'actComplete') {
    fx.actDoneAt = clock.t;
    fx.fogOpenTarget = p.actIndex === 2 ? 1 : 0.45;
    fx.cameraTarget = clamp(fx.cameraTarget + 0.25, 0, 1);
    audio.sfx('chime');
  } else if (type === 'transition') {
    startTransition(p);
  } else if (type === 'actEnter') {
    audio.setScene(p.actIndex);
    hud.hideHand();
    hud.setActPlate(p.actIndex);
    hud.showLookTag(RULES.lookTagMs);
    playScan();
  } else if (type === 'complete') {
    setTimeout(() => openShare(), RULES.feedbackFullMs + 100);
  }
}
const core = new GameCore(ACTS, RULES, STEP_SIDES, emit);

function resetFx() {
  fx.sceneIndex = 0;
  fx.lamps = [0, 0, 0]; fx.lampTarget = [0, 0, 0]; fx.lampBurst = [0, 0, 0];
  fx.planks = [0, 0, 0, 0, 0]; fx.plankTarget = [0, 0, 0, 0, 0];
  fx.plankSliding = 0; fx.plankSlidingIndex = -1;
  fx.sway = 0; fx.camera = 0; fx.cameraTarget = 0;
  fx.fogOpen = 0; fx.fogOpenTarget = 0;
  fx.ripples = []; fx.wrongSide = null; fx.stepPulse = false;
  fx.actDoneAt = 0; fx.transitionProgress = 0;
  fx.scan = -1;
  look = 0; hintShown = false; lastInteraction = clock.now;
  hud.hideHand(); hud.hideShare(); hud.hideTransition(); hud.setScanLabel(false);
  shareReady = false;
  transitionTimers.forEach(clearTimeout); transitionTimers = [];
  audio.setScene(0);
  hud.setDots(0, [false, false, false], 0);
}

/** 扫描实景：进入每一幕与点击扫描按钮时重放 */
function playScan() {
  if (lowFx) { fx.scan = -1; hud.setScanLabel(false); return; }
  fx.scanStart = clock.now;
  fx.scan = 0;
  hud.setScanLabel(true);
}

/** 黑场 1 秒 + 一句史实 + 场景淡入，共 5 秒 */
function startTransition(p) {
  hud.showTransition('', '');
  transitionTimers.push(setTimeout(() => {
    fx.sceneIndex = p.to;
    fx.lamps = [0, 0, 0]; fx.lampTarget = [0, 0, 0]; fx.lampBurst = [0, 0, 0];
    fx.planks = [0, 0, 0, 0, 0]; fx.plankTarget = [0, 0, 0, 0, 0];
    fx.plankSliding = 0; fx.plankSlidingIndex = -1;
    fx.camera = 0; fx.cameraTarget = 0; fx.fogOpen = 0; fx.fogOpenTarget = 0;
    fx.ripples = []; fx.wrongSide = null; fx.actDoneAt = clock.t;
    fx.transitionProgress = 0; fx.scan = -1;
    look = 0;
    hud.setTransitionText(p.fact, ACTS[p.to].name);
    audio.setScene(p.to);
  }, RULES.transitionBlackMs));
  transitionTimers.push(setTimeout(() => {
    hud.hideTransition();
    core.finishTransition();
    hud.setDots(core.actIndex, core.completed, 0);
  }, RULES.transitionTotalMs));
}

function currentView() {
  const idx = fx.sceneIndex;
  return {
    ...fx,
    time: clock.t,
    actIndex: idx,
    progress: core.phase === PHASE.TRANSITION ? 0 : core.progress,
    target: ACTS[idx].target,
    phase: core.phase === PHASE.ACT ? 'act' : 'other',
    look, lowFx, highlight: core.highlight,
    correctSide: core.correctSide,
  };
}

function approach(v, target, dt, dur) {
  if (dur <= 0) return target;
  const step = dt / dur;
  return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
}

function updateFx(dt) {
  for (let i = 0; i < 3; i++) {
    fx.lamps[i] = approach(fx.lamps[i], fx.lampTarget[i], dt, RULES.lampSpreadMs / 1000);
    fx.lampBurst[i] = Math.max(0, fx.lampBurst[i] - dt / (RULES.lampSpreadMs / 1000));
  }
  for (let i = 0; i < 5; i++) fx.planks[i] = approach(fx.planks[i], fx.plankTarget[i], dt, RULES.plankFallMs / 1000);
  fx.fogOpen = approach(fx.fogOpen, fx.fogOpenTarget, dt, RULES.feedbackFullMs / 1000);
  fx.camera = approach(fx.camera, fx.cameraTarget, dt, RULES.cameraTweenMs / 1000);
  if (core.holding && core.actIndex === 1 && core.phase === PHASE.ACT) {
    fx.plankSliding = ((clock.now - fx.plankStart) % RULES.plankFallMs) / RULES.plankFallMs;
    fx.plankSlidingIndex = core.progress;
  } else fx.plankSliding = 0;
  if (fx.sway > 0) fx.sway = Math.max(0, fx.sway - dt / 0.6);
  fx.ripples = fx.ripples.filter(r => clock.t - r.at < 1.2);
  if (fx.wrongSide && clock.t - fx.wrongAt > 0.7) fx.wrongSide = null;
  if (fx.stepPulse && clock.t - fx.stepAt > 0.5) fx.stepPulse = false;
  // 扫描线进度
  if (fx.scan >= 0) {
    const p = (clock.now - fx.scanStart) / RULES.scanDurationMs;
    if (p >= 1 || lowFx) { fx.scan = -1; hud.setScanLabel(false); }
    else fx.scan = p;
  }
  if (look !== 0 && clock.now - lookIdleAt > RULES.lookReturnDelayMs) look = approach(look, 0, dt, 0.6);
  if (started && core.phase === PHASE.ACT && !hintShown && clock.now - lastInteraction > RULES.idleHintDelayMs) {
    hintShown = true;
    const spot = hintSpot();
    if (spot) hud.showHand(spot.x, spot.y, RULES.idleHintDurationMs);
  }
}

function hintSpot() {
  const hs = getHotspots(core.actIndex);
  if (core.actIndex === 0) { const h = hs[Math.min(core.progress, 2)]; return { x: h.x * size.w, y: h.y * size.h }; }
  if (core.actIndex === 1) return { x: size.w * 0.5, y: size.h * 0.66 };
  const h = hs.find(s => s.id === core.correctSide) || hs[0];
  return { x: h.x * size.w, y: h.y * size.h };
}

function frame(now) {
  if (!clock.last) clock.last = now;
  const dt = clamp((now - clock.last) / 1000, 0, 0.05);
  clock.last = now; clock.now = now; clock.t += dt;

  if (dt > 1 / RULES.lowFpsThreshold) slowAcc += dt; else slowAcc = 0;
  if (!lowFx && slowAcc >= RULES.lowFpsDurationMs / 1000) {
    lowFx = true; hud.setStaticMode(true);
    fx.scan = -1; hud.setScanLabel(false);
  }

  if (started && core.phase === PHASE.ACT) core.holdTick(dt * 1000);
  updateFx(dt);
  ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
  drawScene(ctx, size.w, size.h, fx.sceneIndex, currentView());
  if (started && core.phase === PHASE.ACT) hud.setDots(core.actIndex, core.completed, core.actProgress);
  requestAnimationFrame(frame);
}

/* ---------------- 序章屏交互：幕卡 / 能力卡 / 点开即玩 ---------------- */
function actDetail(i) {
  const c = ACT_CARDS[i], a = ACTS[i];
  hud.openDetail({
    kicker: `ACT ${c.num} · ${a.gestureLabel}`,
    title: c.name,
    body: `${c.epoch}。${c.line}。\n${a.fact}\n本幕手势：${c.gesture}。`,
    note: `素材口径：${a.asset}；来源：${a.source}。${DISCLAIMER}。`,
  });
}
function abilityDetail(i) {
  const a = ABILITIES[i];
  hud.openDetail({ kicker: a.kicker, title: a.title, body: a.body, note: a.note });
}
document.querySelectorAll('.act-card').forEach(el => {
  el.addEventListener('click', () => { audio.unlock(); actDetail(Number(el.dataset.act)); });
});
document.querySelectorAll('.ab-card').forEach(el => {
  el.addEventListener('click', () => { audio.unlock(); abilityDetail(Number(el.dataset.ab)); });
});
document.getElementById('detailClose').addEventListener('click', () => hud.closeDetail());
document.getElementById('detail').addEventListener('click', e => {
  if (e.target.id === 'detail') hud.closeDetail();
});

function startGame() {
  if (started) return;
  started = true;
  audio.unlock();
  audio.setScene(0);
  hud.hideCover();
  hud.showGameUI(true);
  hud.setActPlate(0);
  hud.setDots(0, core.completed, 0);
  hud.showLookTag(RULES.lookTagMs);
  lastInteraction = clock.now;
  playScan();
  hud.showTitle(1600);
  audio.sfx('chime');
}
document.getElementById('startBtn').addEventListener('click', startGame);

/* ---------------- 游戏内手势：触碰 / 长按 / 滑动 / 拖动环视 ---------------- */
function hotspotAt(x, y) {
  const rect = canvas.getBoundingClientRect();
  const px = x - rect.left, py = y - rect.top;
  const hs = getHotspots(core.actIndex);
  let best = null, bestD = Infinity;
  hs.forEach(h => {
    const r = Math.max(RULES.hotspotMinPx / 2, size.w * h.r);
    const d = Math.hypot(px - h.x * size.w, py - h.y * size.h);
    if (d <= r && d < bestD) { best = h; bestD = d; }
  });
  return best;
}
function markInteraction() {
  lastInteraction = clock.now;
  hintShown = false;
  hud.hideHand();
  lookIdleAt = clock.now;
}

canvas.addEventListener('pointerdown', e => {
  if (!started || core.phase !== PHASE.ACT) return;
  e.preventDefault();
  audio.unlock();
  markInteraction();
  pointer = { sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, t: clock.now, moved: false };
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  if (core.act.gesture === 'hold') { core.holdStart(); fx.plankStart = clock.now; fx.plankSlidingIndex = core.progress; }
});
canvas.addEventListener('pointermove', e => {
  if (!pointer || !started || core.phase !== PHASE.ACT) return;
  const dx = e.clientX - pointer.sx, dy = e.clientY - pointer.sy;
  if (Math.hypot(dx, dy) > 10) pointer.moved = true;
  pointer.x = e.clientX; pointer.y = e.clientY;
  if (pointer.moved && Math.abs(dx) > Math.abs(dy) * 0.6 && !lowFx) {
    look = clamp(dx / (size.w * 0.55), -1, 1);
    lookIdleAt = clock.now;
  }
});
function endPointer(e) {
  if (!pointer) return;
  const p = pointer; pointer = null;
  try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
  if (!started || core.phase !== PHASE.ACT) return;
  const dx = p.x - p.sx, dy = p.y - p.sy;
  if (core.act.gesture === 'hold') core.holdEnd();
  if (p.moved) {
    if (core.act.gesture === 'swipe' && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      markInteraction(); core.swipe(dx > 0 ? 'right' : 'left');
    }
    return;
  }
  const hit = hotspotAt(e.clientX, e.clientY);
  markInteraction();
  if (core.act.gesture === 'tap') core.tap(hit ? hit.id : -1);
  else if (core.act.gesture === 'swipe' && hit) core.swipe(hit.id);
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

/* ---------------- 界面按钮 ---------------- */
hud.muteBtn.addEventListener('click', e => {
  e.stopPropagation();
  muted = !muted;
  audio.unlock();
  audio.setMuted(muted);
  hud.setMute(muted);
});
document.getElementById('scanBtn').addEventListener('click', e => {
  e.stopPropagation();
  markInteraction();
  playScan();
  hud.toast('正在扫描实景');
  audio.sfx('chain');
});

async function openShare(attempt = 0) {
  hud.showShare();
  const qrText = location.href.split('#')[0];
  try {
    await renderShareCard(document.getElementById('shareCanvas'), qrText);
    shareReady = true;
    hud.setShareNote('三幕情景缩略图 · 无分数排名 · 可保存或分享');
  } catch (err) {
    if (attempt < RULES.maxAttempts) return openShare(attempt + 1);
    hud.setShareNote('分享卡生成失败，可点「再走一次」重新体验');
  }
}

document.getElementById('saveBtn').addEventListener('click', async () => {
  if (!shareReady) return;
  const blob = await cardBlob(document.getElementById('shareCanvas'));
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `一步一山河_路线分享卡_${new Date().toISOString().slice(0, 10)}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  hud.toast('分享卡已保存');
});
document.getElementById('shareBtn').addEventListener('click', async () => {
  const url = location.href.split('#')[0];
  try {
    const blob = shareReady ? await cardBlob(document.getElementById('shareCanvas')) : null;
    const file = blob ? new File([blob], '一步一山河_路线分享卡.png', { type: 'image/png' }) : null;
    if (file && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: '一步一山河', text: '我用 4 分钟，走过这三处山河' });
    } else if (navigator.share) {
      await navigator.share({ title: '一步一山河', text: '我用 4 分钟，走过这三处山河', url });
    } else {
      await navigator.clipboard?.writeText(url);
      hud.toast('链接已复制，可分享给好友');
    }
  } catch (err) {
    if (err?.name !== 'AbortError') hud.toast('可保存图片后分享');
  }
});
document.getElementById('againBtn').addEventListener('click', () => {
  core.reset();
  resetFx();
  hud.showGameUI(true);
  hud.setActPlate(0);
  hud.showLookTag(RULES.lookTagMs);
  lastInteraction = clock.now;
  playScan();
  hud.showTitle(1400);
});

/* ---------------- 适配与启动 ---------------- */
function onResize() {
  size = fitCanvas(canvas, document.getElementById('app'), RULES.dprCap);
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
document.addEventListener('visibilitychange', () => { if (document.hidden) core.holdEnd(); });

async function boot() {
  await waitForScenes();
  audio.setScene(0);
  hud.setMute(false);
  hud.setDots(0, core.completed, 0);
  hud.hideLoading();
  requestAnimationFrame(frame);
  console.info(`[一步一山河 ${VERSION}] 情景版 · 三幕直连 · 多交互 · 无失败无分数 · 进度不保存`);
}
boot();

// 仅供自动化回归读取内部状态，不参与界面与玩法
window.__game = { core, fx, hud, audio, start: startGame, get view() { return currentView(); }, get size() { return size; }, get started() { return started; } };
