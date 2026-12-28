// 真实浏览器全流程回归：Edge + playwright-core，服务 dist 构建产物
// 情景版：序章海报 → 触碰/长按/滑动/拖动环视/扫描重放 → 三幕 → 分享卡
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const PW = process.env.PLAYWRIGHT_CORE || 'C:/Users/Lenovo/AppData/Local/npm-cache/_npx/6bcb61ec6d5aea22/node_modules/playwright-core';
const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const SHOTS = path.join(__dirname, 'screenshots');
const PORT = 4178;
const { chromium } = require(PW);

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json' };
function serve() {
  return new Promise(res => {
    const s = http.createServer((req, rq) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const f = path.join(DIST, p);
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rq.writeHead(404); rq.end(); return; }
      rq.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rq);
    });
    s.listen(PORT, '127.0.0.1', () => res(s));
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0;
const check = (name, fn) => { fn(); console.log('  ok  ' + name); pass++; };

(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('请先执行 npm run build');
  fs.mkdirSync(SHOTS, { recursive: true });
  const ONLINE = process.env.ONLINE_URL;
  const server = ONLINE ? null : await serve();
  const TARGET = ONLINE || `http://127.0.0.1:${PORT}/`;
  const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const state = () => page.evaluate(() => ({ phase: __game.core.phase, act: __game.core.actIndex, progress: __game.core.progress, scene: __game.fx.sceneIndex, share: !document.getElementById('share').hidden, started: __game.started }));
  const g = await page.goto(TARGET, { waitUntil: 'networkidle', timeout: 30000 });

  console.log('— 启动与序章海报 —');
  check('首屏加载：200', () => { assert.equal(g.status(), 200); });
  await page.waitForFunction(() => window.__game && document.getElementById('scene').width > 0);
  const box = await page.locator('#scene').boundingBox();
  check('竖屏画布尺寸与视口一致', () => { assert.equal(Math.round(box.width), 390); assert.equal(Math.round(box.height), 844); });
  const cover = await page.evaluate(() => ({
    brand: document.querySelector('.brand').textContent,
    sub: document.querySelector('.brand-sub').textContent,
    acts: document.querySelectorAll('.act-card').length,
    abilities: document.querySelectorAll('.ab-card').length,
    flow: document.querySelector('.flow').textContent,
    concept: document.querySelector('.concept').textContent,
    started: __game.started,
  }));
  check('封面书法标题 / 副标 / 流程条 / 概念标注', () => {
    assert.equal(cover.brand, '一步一山河');
    assert.equal(cover.sub, '三幕实景小程序互动');
    assert.match(cover.flow, /3—5 分钟/);
    assert.equal(cover.concept, '概念示意 · 非史实影像');
    assert.equal(cover.started, false);
  });
  check('三幕卡 + 四个能力卡', () => { assert.equal(cover.acts, 3); assert.equal(cover.abilities, 4); });
  const imgs = await page.locator('.act-card img').evaluateAll(els => els.map(e => ({ ok: e.complete && e.naturalWidth > 0, w: e.naturalWidth })));
  check('三幕情景氛围图已加载', () => { assert.equal(imgs.length, 3); imgs.forEach(i => assert.ok(i.w > 600, '图片宽 ' + i.w)); });
  await page.screenshot({ path: path.join(SHOTS, '00_序章海报.png') });

  console.log('— 序章触碰交互 —');
  await page.locator('.act-card[data-act="1"]').click(); await sleep(300);
  const actDetail = await page.evaluate(() => ({ visible: !document.getElementById('detail').hidden, title: document.getElementById('detailTitle').textContent, body: document.getElementById('detailBody').textContent }));
  check('幕卡触碰展开详情（含史实句与手势）', () => {
    assert.equal(actDetail.visible, true);
    assert.match(actDetail.title, /泸定桥/);
    assert.match(actDetail.body, /1935 年 5 月 29 日/);
    assert.match(actDetail.body, /长按铺板/);
  });
  await page.locator('#detailClose').click();
  await page.locator('.ab-card[data-ab="3"]').click(); await sleep(300);
  const abDetail = await page.evaluate(() => ({ visible: !document.getElementById('detail').hidden, title: document.getElementById('detailTitle').textContent, note: document.getElementById('detailNote').textContent }));
  check('能力卡触碰展开说明（记录本版口径）', () => {
    assert.equal(abDetail.visible, true);
    assert.equal(abDetail.title, '交互反馈');
    assert.match(abDetail.note, /本版口径/);
  });
  await page.screenshot({ path: path.join(SHOTS, '00b_能力说明.png') });
  await page.locator('#detailClose').click();

  console.log('— 点开即玩 —');
  await page.locator('#startBtn').click(); await sleep(400);
  let s = await state();
  check('进入第一幕且游戏 UI 显示', () => {
    assert.equal(s.started, true); assert.equal(s.phase, 'act'); assert.equal(s.act, 0); assert.equal(s.progress, 0);
  });
  const plate = await page.evaluate(() => ({ num: document.getElementById('apNum').textContent, name: document.getElementById('apName').textContent, gesture: document.getElementById('gestureText').textContent, hidden: document.getElementById('actPlate').hidden }));
  check('幕内信息卡显示编号 / 名称 / 手势', () => {
    assert.equal(plate.hidden, false); assert.equal(plate.num, '01');
    assert.match(plate.name, /于都河/); assert.equal(plate.gesture, '轻点马灯');
  });
  await page.locator('#scanBtn').click();
  const scan = await page.evaluate(() => __game.fx.scan);
  check('扫描实景可重放', () => assert.ok(scan >= 0 && scan < 1, 'scan=' + scan));
  await sleep(1600);
  await page.mouse.move(195, 420); await page.mouse.down();
  await page.mouse.move(120, 420, { steps: 5 }); await page.mouse.up();
  const look = await page.evaluate(() => __game.view.look);
  check('左右拖动触发 2D 视差环视', () => assert.ok(look < -0.05, 'look=' + look));
  await sleep(2200);
  await page.screenshot({ path: path.join(SHOTS, '01_于都河_点灯.png') });

  console.log('— 第一幕：点 3 盏马灯 —');
  const spots = [[0.255, 0.655], [0.505, 0.585], [0.755, 0.705]];
  for (const [x, y] of spots) { await page.mouse.click(x * 390, y * 844); await sleep(220); }
  s = await state();
  check('3 盏点亮后进入转场', () => { assert.equal(s.progress, 3); assert.equal(s.phase, 'transition'); });
  await sleep(1400);
  const fact = await page.locator('#fact').textContent();
  check('转场显示一句史实', () => { assert.equal(fact, '1934 年 10 月，中央红军夜渡于都河。'); });
  await page.screenshot({ path: path.join(SHOTS, '02_转场史实.png') });
  await sleep(4300);
  s = await state();
  check('转场结束进入第二幕', () => { assert.equal(s.act, 1); assert.equal(s.phase, 'act'); assert.equal(s.scene, 1); });
  await page.screenshot({ path: path.join(SHOTS, '03_泸定桥_铺板.png') });

  console.log('— 第二幕：长按铺 5 块桥板 —');
  await page.mouse.move(195, 560); await page.mouse.down();
  await sleep(6500);
  await page.mouse.up();
  s = await state();
  check('长按 6 秒铺满 5 块并进入转场', () => { assert.equal(s.progress, 5); assert.equal(s.phase, 'transition'); });
  await sleep(5500);
  s = await state();
  check('转场结束进入第三幕', () => { assert.equal(s.act, 2); assert.equal(s.phase, 'act'); assert.equal(s.scene, 2); });
  await page.screenshot({ path: path.join(SHOTS, '04_松潘草地_探路.png') });

  console.log('— 第三幕：左右滑动走 4 步 —');
  const sides = ['left', 'right', 'right', 'left'];
  for (const side of sides) {
    const dx = side === 'left' ? -90 : 90;
    await page.mouse.move(195, 590); await page.mouse.down();
    await page.mouse.move(195 + dx * 0.5, 590, { steps: 3 });
    await page.mouse.move(195 + dx, 590, { steps: 3 });
    await page.mouse.up(); await sleep(350);
  }
  s = await state();
  check('4 步走对进入分享卡', () => { assert.equal(s.progress, 4); assert.equal(s.phase, 'share'); });
  await sleep(1900);
  const shareVisible = await page.locator('#share').isVisible();
  const card = await page.evaluate(() => { const c = document.getElementById('shareCanvas'); return { w: c.width, h: c.height, data: c.toDataURL().length }; });
  check('分享卡已生成（非空画面）', () => { assert.equal(shareVisible, true); assert.equal(card.w, 1080); assert.equal(card.h, 1440); assert.ok(card.data > 20000); });
  await page.screenshot({ path: path.join(SHOTS, '05_路线分享卡.png') });

  console.log('— 界面元素与适配 —');
  const dots = await page.locator('.dot').count();
  check('顶部 3 个进度圆点', () => assert.equal(dots, 3));
  const marker = await page.evaluate(() => ({ main: document.querySelector('#marker span').textContent, disclaimer: document.getElementById('disclaimer').textContent }));
  check('左下角统一标识与非史实影像标注', () => {
    assert.equal(marker.main, '今日实景全景 · 史事情景演绎');
    assert.match(marker.disclaimer, /情景演绎示意 · 非史实影像/);
  });

  console.log('— 再走一次 —');
  await page.locator('#againBtn').click(); await sleep(400);
  s = await state();
  check('重玩回到第一幕且进度归零（不保存进度）', () => { assert.equal(s.phase, 'act'); assert.equal(s.act, 0); assert.equal(s.progress, 0); assert.equal(s.share, false); });
  await page.locator('#mute').click();
  const pressed = await page.locator('#mute').getAttribute('aria-pressed');
  check('右上角静音可切换', () => assert.equal(pressed, 'true'));
  await page.setViewportSize({ width: 360, height: 780 }); await sleep(300);
  const box2 = await page.locator('#scene').boundingBox();
  check('resize 后画布自适应', () => { assert.equal(Math.round(box2.width), 360); assert.equal(Math.round(box2.height), 780); });

  console.log('— 空闲引导（独立页面） —');
  const p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  p2.on('pageerror', e => errors.push('pageerror(p2): ' + e.message));
  p2.on('console', m => { if (m.type() === 'error') errors.push('console(p2): ' + m.text()); });
  await p2.goto(TARGET, { waitUntil: 'networkidle', timeout: 30000 });
  await p2.waitForFunction(() => window.__game);
  await p2.locator('#startBtn').click();
  await sleep(8600);
  const handVisible = await p2.locator('#hand').evaluate(el => el.classList.contains('show'));
  check('8 秒无操作出现手指引导', () => assert.equal(handVisible, true));
  await p2.close();

  check('全流程无 JS 报错', () => assert.deepEqual(errors, []));
  await browser.close(); if (server) server.close();
  console.log(`\nE2E 全部通过：${pass} 项，截图 ${fs.readdirSync(SHOTS).length} 张`);
  process.exit(0);
})().catch(e => { console.error('\nE2E FAILED:', e); process.exit(1); });
