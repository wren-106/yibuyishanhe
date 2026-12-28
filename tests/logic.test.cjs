// 纯逻辑回归：不依赖浏览器，验证策划案规则流程
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function load() {
  const root = path.join(__dirname, '..', 'src');
  const cfg = await import(pathToFileURL(path.join(root, 'config.js')).href);
  const st = await import(pathToFileURL(path.join(root, 'core', 'state.js')).href);
  return { cfg, st };
}

(async () => {
  const { cfg, st } = await load();
  const { ACTS, RULES, STEP_SIDES, FORBIDDEN_WORDS, MARKER, ROUTE_LINE, SHARE_LINE } = cfg;
  const { GameCore, PHASE } = st;
  const events = [];
  const core = new GameCore(ACTS, RULES, STEP_SIDES, (t, p) => events.push([t, p]));
  const ev = t => events.filter(e => e[0] === t);
  let pass = 0;
  const check = (name, fn) => { fn(); console.log('  ok  ' + name); pass++; };

  console.log('— 策划案口径 —');
  check('三幕 / 三种手势 / 目标数 3-5-4', () => {
    assert.equal(ACTS.length, 3);
    assert.deepEqual(ACTS.map(a => a.gesture), ['tap', 'hold', 'swipe']);
    assert.deepEqual(ACTS.map(a => a.target), [3, 5, 4]);
  });
  check('三句史实与固定文案', () => {
    assert.equal(ACTS[0].fact, '1934 年 10 月，中央红军夜渡于都河。');
    assert.equal(ACTS[1].fact, '1935 年 5 月 29 日，红军夺取泸定桥。');
    assert.equal(ACTS[2].fact, '1935 年 8 月，红军右路军穿越松潘草地。');
    assert.equal(MARKER, '今日实景全景 · 史事情景演绎');
    assert.equal(ROUTE_LINE, '于都河 — 泸定桥 — 松潘草地');
    assert.equal(SHARE_LINE, '我用 4 分钟，走过这三处山河');
  });
  check('规则数值与红线词', () => {
    assert.equal(RULES.idleHintDelayMs, 8000);
    assert.equal(RULES.idleHintDurationMs, 3000);
    assert.equal(RULES.misclickHighlight, 2);
    assert.equal(RULES.lookMaxDeg, 35);
    assert.equal(RULES.hotspotMinPx, 64);
    assert.equal(RULES.transitionTotalMs, 5000);
    assert.equal(RULES.dprCap, 2);
    FORBIDDEN_WORDS.forEach(w => assert.ok(!ACTS.some(a => a.fact.includes(w)), '红线词: ' + w));
  });

  console.log('— 第一幕：点灯 —');
  check('依次点 3 盏，进度圆点逐级点亮', () => {
    assert.equal(core.tap(0).ok, true);
    assert.equal(core.progress, 1);
    assert.equal(core.tap(1).ok, true);
    assert.equal(core.tap(2).ok, true);
    assert.equal(ev('lit').length, 3);
    assert.equal(ev('actComplete').length, 1);
    assert.equal(core.phase, PHASE.TRANSITION);
  });

  console.log('— 转场 —');
  check('转场携带上一幕史实，结束后进入第二幕', () => {
    const tr = ev('transition')[0][1];
    assert.equal(tr.fact, ACTS[0].fact);
    assert.equal(tr.to, 1);
    core.finishTransition();
    assert.equal(core.phase, PHASE.ACT);
    assert.equal(core.actIndex, 1);
    assert.equal(core.progress, 0);
  });

  console.log('— 第二幕：铺板 —');
  check('点按不铺板，长按每 1.2 秒落 1 块，共 5 块', () => {
    assert.equal(core.holdStart(), true);
    core.holdTick(600); assert.equal(core.progress, 0);
    core.holdTick(600); assert.equal(core.progress, 1);
    core.holdEnd();                       // 松手桥身晃动，桥板不掉回
    assert.equal(core.progress, 1);
    assert.equal(ev('sway').length, 1);
    core.holdStart(); core.holdTick(RULES.plankFallMs * 4);
    assert.equal(core.progress, 5);
    assert.equal(ev('plank').length, 5);
    assert.equal(core.phase, PHASE.TRANSITION);
  });

  console.log('— 第三幕：探路 —');
  core.finishTransition();
  check('滑动 4 步走对进入分享卡', () => {
    assert.equal(core.act.gesture, 'swipe');
    STEP_SIDES.forEach((side, i) => {
      assert.equal(core.swipe(side).ok, true, 'step ' + i);
      assert.equal(core.progress, i + 1);
    });
    assert.equal(ev('stepCorrect').length, 4);
    assert.equal(ev('complete').length, 1);
    assert.equal(core.phase, PHASE.SHARE);
  });

  console.log('— 防卡关规则 —');
  const e2 = [];
  const c2 = new GameCore(ACTS, RULES, STEP_SIDES, (t, p) => e2.push([t, p]));
  check('连错 2 次自动增亮，不失败不扣分', () => {
    c2.tap(2); c2.tap(2);
    assert.equal(c2.progress, 0);
    assert.equal(c2.highlight, true);
    assert.equal(e2.filter(e => e[0] === 'highlight').length, 1);
    c2.tap(0);
    assert.equal(c2.highlight, false);
    assert.equal(c2.progress, 1);
  });
  const c3 = new GameCore(ACTS, RULES, STEP_SIDES, () => {});
  c3.tap(0); c3.tap(1); c3.tap(2); c3.finishTransition();
  c3.holdStart(); c3.holdTick(6000); c3.finishTransition();
  check('选错不失败、不倒扣进度，只高亮另一侧', () => {
    const wrong = c3.swipe('right');
    assert.equal(wrong.ok, false);
    assert.equal(wrong.correctSide, 'left');
    assert.equal(c3.progress, 0);
    assert.equal(c3.correctSide, 'left');
  });

  console.log('— 重玩 —');
  check('reset 后从第一幕开始，不保存进度', () => {
    c3.reset();
    assert.equal(c3.actIndex, 0);
    assert.equal(c3.progress, 0);
    assert.equal(c3.phase, PHASE.ACT);
    assert.deepEqual(c3.completed, [false, false, false]);
  });

  console.log(`\n全部通过：${pass} 项断言组`);
})().catch(e => { console.error('\nFAILED:', e); process.exit(1); });
