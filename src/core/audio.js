// Web Audio 程序合成音效：首次点按后起声，右上角随时静音。
// 策划案要求实录环境声（每幕 0.5MB）；本版无实录素材，改用合成声，见交付说明假设 A5。

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambientGain = null;
    this.noiseBuf = null;
    this.ambient = [];
    this.started = false;
    this.muted = false;
    this.sceneIndex = -1;
  }

  /** 必须在用户手势中调用（自动播放策略） */
  unlock() {
    if (this.started) { this.ctx?.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0;
      this.ambientGain.connect(this.master);
      this.noiseBuf = this._noise(2.2);
      this.started = true;
      if (this.sceneIndex >= 0) this.setScene(this.sceneIndex);
      this.ambientGain.gain.setTargetAtTime(0.16, this.ctx.currentTime, 0.8);
    } catch (e) { this.started = false; }
  }

  _noise(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;   // 略带棕噪，更接近水/雨/风
      d[i] = last * 3.2;
    }
    return buf;
  }

  _loop(filterType, freq, gain, rate = 1) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.playbackRate.value = rate;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(this.ambientGain);
    src.start();
    return { src, g, f };
  }

  /** 0 夜水/虫鸣 · 1 雨声/铁索 · 2 雨声/风过草甸 */
  setScene(index) {
    this.sceneIndex = index;
    if (!this.started) return;
    this.ambient.forEach(n => { try { n.src.stop(); } catch (e) {} });
    this.ambient = [];
    if (index === 0) {
      this.ambient.push(this._loop('lowpass', 420, 0.5, 0.8));     // 夜水
      this.ambient.push(this._loop('bandpass', 2600, 0.05, 1.0));  // 微弱虫鸣
    } else if (index === 1) {
      this.ambient.push(this._loop('lowpass', 1600, 0.75, 1.15));  // 雨声
      this.ambient.push(this._loop('bandpass', 180, 0.12, 0.7));   // 河水低频
    } else {
      this.ambient.push(this._loop('lowpass', 1100, 0.55, 1.0));   // 雨声
      this.ambient.push(this._loop('bandpass', 520, 0.16, 0.55));  // 风过草甸
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (!this.started) return;
    this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  /** 动作音效：延迟 <100ms，直接同步触发 */
  sfx(type) {
    if (!this.started || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.connect(g); g.connect(this.master);
    const presets = {
      lamp:    { wave: 'sine',     f0: 180, f1: 620, dur: 0.32, vol: 0.20 }, // 灯火「噗」
      plank:   { wave: 'triangle', f0: 240, f1: 90,  dur: 0.20, vol: 0.26 }, // 木板落位
      chain:   { wave: 'sawtooth', f0: 130, f1: 190, dur: 0.26, vol: 0.06 }, // 铁索绷紧
      step:    { wave: 'sine',     f0: 150, f1: 70,  dur: 0.24, vol: 0.18 }, // 泥水声
      wrong:   { wave: 'sine',     f0: 110, f1: 80,  dur: 0.16, vol: 0.07 }, // 轻微下陷
      chime:   { wave: 'sine',     f0: 520, f1: 780, dur: 0.60, vol: 0.14 }, // 幕完成
    };
    const p = presets[type] || presets.chime;
    osc.type = p.wave;
    osc.frequency.setValueAtTime(p.f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, p.f1), t + p.dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(p.vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + p.dur);
    osc.start(t); osc.stop(t + p.dur + 0.02);
  }
}
