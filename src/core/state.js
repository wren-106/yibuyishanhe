// 纯逻辑核心：不依赖 DOM / Canvas，可在 Node 中直接跑单元测试。
// 渲染层通过 emit 订阅事件，保证「手势—规则—反馈」单一口径。

export const PHASE = { ACT: 'act', TRANSITION: 'transition', SHARE: 'share' };

export class GameCore {
  constructor(acts, rules, stepSides, emit = () => {}) {
    this.acts = acts;
    this.rules = rules;
    this.stepSides = stepSides;
    this.emit = emit;
    this.reset();
  }

  reset() {
    this.phase = PHASE.ACT;
    this.actIndex = 0;
    this.progress = 0;          // 当前幕已完成单位数
    this.completed = this.acts.map(() => false);
    this.misclicks = 0;         // 连续错误次数，正确操作后归零
    this.highlight = false;     // 是否增亮正确位置
    this.correctSide = this.stepSides[0];
    this.holdMs = 0;
    this.holding = false;
    this.emit('reset', {});
  }

  get act() { return this.acts[this.actIndex]; }
  get target() { return this.act.target; }
  get actProgress() { return this.progress / this.target; }

  _misclick(detail) {
    this.misclicks += 1;
    this.emit('misclick', { count: this.misclicks, ...detail });
    if (this.misclicks >= this.rules.misclickHighlight) {
      this.highlight = true;
      this.emit('highlight', { on: true });
    }
  }

  _correct() {
    this.misclicks = 0;
    if (this.highlight) {
      this.highlight = false;
      this.emit('highlight', { on: false });
    }
  }

  /** 第一幕：点灯。id 为当前应点的灯序号（0..target-1），其余均视为点错。 */
  tap(id) {
    if (this.phase !== PHASE.ACT || this.act.gesture !== 'tap') return { ok: false };
    if (id !== this.progress) { this._misclick({ id }); return { ok: false, type: 'wrong' }; }
    this._correct();
    const index = this.progress;
    this.progress += 1;
    this.emit('lit', { index, progress: this.progress, target: this.target });
    if (this.progress >= this.target) this._completeAct();
    return { ok: true, type: 'lit', index };
  }

  /** 第二幕：按住铺板。dt 毫秒，累计 1.2 秒落一块；松手不掉回。 */
  holdStart() {
    if (this.phase !== PHASE.ACT || this.act.gesture !== 'hold') return false;
    this.holding = true;
    this.holdMs = 0;
    return true;
  }

  holdTick(dt) {
    if (!this.holding || this.phase !== PHASE.ACT || this.act.gesture !== 'hold') return;
    this.holdMs += dt;
    const step = this.rules.plankFallMs;
    while (this.holdMs >= step && this.progress < this.target) {
      this.holdMs -= step;
      this._correct();
      const index = this.progress;
      this.progress += 1;
      this.emit('plank', { index, progress: this.progress, target: this.target });
      if (this.progress >= this.target) { this._completeAct(); this.holding = false; break; }
    }
  }

  holdEnd() {
    if (!this.holding) return;
    this.holding = false;
    this.holdMs = 0;
    this.emit('sway', {});   // 松手桥身晃动，镜头约 1.5° 侧摆
  }

  /** 第三幕：左右滑动选落脚点。选错不失败、不倒扣进度，只高亮另一侧。 */
  swipe(dir) {
    if (this.phase !== PHASE.ACT || this.act.gesture !== 'swipe' || (dir !== 'left' && dir !== 'right')) {
      return { ok: false };
    }
    if (dir !== this.correctSide) {
      const other = dir === 'left' ? 'right' : 'left';
      this.correctSide = other;
      this._misclick({ dir, highlightSide: other });
      this.emit('stepWrong', { dir, correctSide: other, progress: this.progress });
      return { ok: false, type: 'wrong', correctSide: other };
    }
    this._correct();
    const index = this.progress;
    this.progress += 1;
    this.emit('stepCorrect', { index, dir, progress: this.progress, target: this.target });
    if (this.progress >= this.target) {
      this._completeAct();
    } else {
      this.correctSide = this.stepSides[this.progress % this.stepSides.length];
    }
    return { ok: true, type: 'step', index, dir };
  }

  _completeAct() {
    this.completed[this.actIndex] = true;
    this.emit('actComplete', { actIndex: this.actIndex });
    if (this.actIndex >= this.acts.length - 1) {
      this.phase = PHASE.SHARE;
      this.emit('complete', {});
    } else {
      this.phase = PHASE.TRANSITION;
      this.emit('transition', { from: this.actIndex, to: this.actIndex + 1, fact: this.act.fact });
    }
  }

  /** 转场结束后由主循环调用 */
  finishTransition() {
    if (this.phase !== PHASE.TRANSITION) return;
    this.actIndex += 1;
    this.progress = 0;
    this.misclicks = 0;
    this.highlight = false;
    this.holding = false;
    this.holdMs = 0;
    this.correctSide = this.stepSides[0];
    this.phase = PHASE.ACT;
    this.emit('actEnter', { actIndex: this.actIndex });
  }
}
