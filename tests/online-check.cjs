// 线上部署冒烟：打开已发布链接，确认脚本加载、画布可用、无报错
const assert = require('node:assert/strict');
const PW = process.env.PLAYWRIGHT_CORE || 'C:/Users/Lenovo/AppData/Local/npm-cache/_npx/6bcb61ec6d5aea22/node_modules/playwright-core';
const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const URL = process.env.ONLINE_URL;
const { chromium } = require(PW);

(async () => {
  if (!URL) throw new Error('请设置 ONLINE_URL');
  const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const res = await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
  assert.equal(res.status(), 200);
  await page.waitForFunction(() => window.__game && document.getElementById('scene').width > 0, { timeout: 15000 });
  const s = await page.evaluate(() => ({
    title: document.title,
    phase: __game.core.phase, act: __game.core.actIndex,
    canvas: [document.getElementById('scene').width, document.getElementById('scene').height],
    dots: document.querySelectorAll('.dot').length,
    marker: document.querySelector('#marker span').textContent,
    cover: !document.getElementById('cover').hidden,
    brand: document.querySelector('.brand').textContent,
    scenes: [...document.querySelectorAll('.act-card img')].filter(i => i.complete && i.naturalWidth > 0).length,
  }));
  assert.equal(s.phase, 'act'); assert.equal(s.act, 0);
  assert.equal(s.dots, 3);
  assert.equal(s.marker, '今日实景全景 · 史事情景演绎');
  assert.equal(s.cover, true);
  assert.equal(s.brand, '一步一山河');
  assert.equal(s.scenes, 3);
  assert.ok(s.canvas[0] >= 390);
  assert.deepEqual(errors, []);
  console.log('线上冒烟通过:', JSON.stringify(s));
  await browser.close();
})().catch(e => { console.error('线上冒烟失败:', e); process.exit(1); });
