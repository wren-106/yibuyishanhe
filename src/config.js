// 《一步一山河：重走长征路》策划案 v1.0 口径常量
// 唯一依据：outputs/一步一山河_长征沉浸式实景小游戏策划案_v1.0.md
// 情景版重构依据：outputs/assets 概念示意图（概念示意 · 非史实影像）
// 任何数值/文案变更请先改本文件，禁止散落在渲染层。

export const TITLE = '一步一山河';
export const SUBTITLE = '重走长征路';
export const VERSION = 'v1.1 · 情景版';

/** 三幕：1 个全景 + 1 件主角 + 1 个手势；3 种手势（点、按、滑） */
export const ACTS = [
  {
    id: 'yudu',
    name: '于都河 · 点灯',
    short: '于都河',
    gesture: 'tap',
    gestureLabel: '点',
    target: 3,
    unit: '盏灯',
    fact: '1934 年 10 月，中央红军夜渡于都河。',
    hintIdle: '轻点马灯',
    source: '中国共产党新闻网《于都夜渡 远征启航》；赣州市委办公室《一艘长征渡船 穿越历史烟云》',
    asset: '木船 + 门板浮桥段（纪念馆藏品或渡口复制件）',
  },
  {
    id: 'luding',
    name: '泸定桥 · 铺板',
    short: '泸定桥',
    gesture: 'hold',
    gestureLabel: '按',
    target: 5,
    unit: '块桥板',
    fact: '1935 年 5 月 29 日，红军夺取泸定桥。',
    hintIdle: '按住铺桥板',
    source: '泸定县人民政府《泸定桥简介》；人民网党史频道《十三根铁链劈开通往共和国之路》',
    asset: '桥头木构 + 一段桥面木板（13 根铁索为程序补全）',
  },
  {
    id: 'caodi',
    name: '松潘草地 · 探路',
    short: '松潘草地',
    gesture: 'swipe',
    gestureLabel: '滑',
    target: 4,
    unit: '步草墩',
    fact: '1935 年 8 月，红军右路军穿越松潘草地。',
    hintIdle: '左右滑动选落脚点',
    source: '中国军网《战史今日8月21日：红军长征过草地》；人民网《第十七章 过草地》',
    asset: '约 1 米见方的草墩与泥沼地表块',
  },
];

/** 序章屏三幕卡文案（与概念示意图口径一致） */
export const ACT_CARDS = [
  { num: '01', name: '于都河 · 点灯', line: '盏盏马灯照亮前行的路', epoch: '1934 年秋夜，于都河渡口', gesture: '轻点马灯', gestureShort: '轻点' },
  { num: '02', name: '泸定桥 · 铺板', line: '一块桥板，托起前行的脚步', epoch: '阴雨峡谷，铁索寒江', gesture: '长按铺板', gestureShort: '长按' },
  { num: '03', name: '松潘草地 · 探路', line: '滑动探索，找到前行的路', epoch: '阴雨草甸，迷雾漫漫', gesture: '左右滑动', gestureShort: '滑动' },
];

/** 序章屏右侧四个能力卡：标题、说明与本版实现口径 */
export const ABILITIES = [
  {
    kicker: 'IMMERSIVE PANORAMA',
    title: '360°实景全景',
    body: '沉浸式实景体验，感受山河壮阔。三幕各以一张情景全景铺底，随镜头缓慢推进。',
    note: '本版口径（A12）：以 ±35° 的 2D 视差环视替代真 360° 实景全景；左右拖动画面即可环视，4 秒不操作自动回正。画面为情景演绎示意，非史实影像。',
  },
  {
    kicker: 'SCAN & RECONSTRUCT',
    title: '扫描实景模型',
    body: '实景建模与识别，还原历史场景细节。进入每一幕时以扫描线掠过画面，标出可交互的位置。',
    note: '本版口径（A13）：扫描为 2D 程序动效，不含真实三维扫描模型；点击右上「扫描」按钮可随时重放。',
  },
  {
    kicker: 'PROCEDURAL MOTION',
    title: '程序动效',
    body: '桥板动效、粒子流转，自然流畅的场景动画。灯火沿光晕扩散、桥板落位、草墩涟漪与金色浮尘均由程序绘制。',
    note: '本版口径（A14）：连续 3 秒低于 24fps 时自动关闭粒子与环视动画，仅保留静态全景 + 2D 热点。',
  },
  {
    kicker: 'MULTI-LAYER FEEDBACK',
    title: '交互反馈',
    body: '触碰、滑动、长按，多层次感官反馈。300 毫秒内起效、1.5 秒内完成，配合动作音效与轻震。',
    note: '本版口径（A15）：点灯用「触碰」、铺板用「长按」、探路用「滑动」，另有拖动环视与扫描重放；连续点错 2 次增亮正确位置，选错不失败、不倒扣进度。',
  },
];

/** 交互与反馈规则（策划案 §2 / §3.4 / §4.4 / §4.5） */
export const RULES = {
  actSeconds: 70,
  transitionBlackMs: 1000,     // 黑场 1 秒
  transitionTotalMs: 5000,     // 黑场 1 秒 + 一句史实 + 场景淡入
  shareSeconds: 20,
  feedbackStartMs: 300,        // 300 毫秒内起效
  feedbackFullMs: 1500,        // 1.5 秒内完成
  lampSpreadMs: 1200,          // 暖光 1.2 秒内沿光晕扩散
  plankFallMs: 1200,           // 桥板 1.2 秒后落位
  cameraTweenMs: 400,          // 镜头过渡 0.4 秒
  idleHintDelayMs: 8000,       // 8 秒没有操作 → 手指引导
  idleHintDurationMs: 3000,    // 3 秒后自动消失
  misclickHighlight: 2,        // 连续点错 2 次 → 增亮正确位置
  lookMaxDeg: 35,              // 可左右环视 ±35°
  lookReturnDelayMs: 4000,     // 4 秒不操作自动回正
  hotspotMinPx: 64,            // 热点点击区不小于 64 像素
  dprCap: 2,
  lowFpsThreshold: 24,         // 连续 3 秒低于 24fps 自动降级
  lowFpsDurationMs: 3000,
  targetFps: 30,
  vibrateMs: 12,
  maxAttempts: 1,              // 加载失败重试 1 次
  scanDurationMs: 1400,        // 扫描线掠过一幕的时长
  lookTagMs: 2600,             // 「左右拖动 · 环视山河」提示时长
};

/** 界面固定文案 */
export const MARKER = '今日实景全景 · 史事情景演绎';
export const DISCLAIMER = '情景演绎示意 · 非史实影像';
export const ROUTE_LINE = '于都河 — 泸定桥 — 松潘草地';
export const SHARE_LINE = '我用 4 分钟，走过这三处山河';
export const SHARE_SIZE = { w: 1080, h: 1440 };
export const FLOW_LINE = '点开即玩 → 3—5 分钟 → 分享卡';

/** 红线：不出现这些字样 */
export const FORBIDDEN_WORDS = ['游戏失败', '阵亡', '歼敌', '得分', '排名', '正确率'];

/** 第三幕落脚点序列（交互单位，不是史料数据） */
export const STEP_SIDES = ['left', 'right', 'right', 'left'];
