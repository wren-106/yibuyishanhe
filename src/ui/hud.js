// DOM 界面层：序章海报、详情浮层、幕内信息卡、手势提示、进度圆点、
// 扫描提示、静音、来源角标、空闲引导、转场史实、分享层、提示。
import { MARKER, DISCLAIMER, ACT_CARDS, ACTS } from '../config.js';

const $ = id => document.getElementById(id);

const GESTURE_ICONS = {
  tap: '<circle cx="24" cy="18" r="9" fill="none" stroke="currentColor" stroke-width="1" opacity=".7"/><circle cx="24" cy="18" r="3.5" fill="currentColor"/><path d="M20 30v-5a2 2 0 0 1 4 0v3m0-2a2 2 0 0 1 4 0v3m0-2a2 2 0 0 1 4 0v7c0 5-3 8-8 8h-2c-3 0-5-2-7-5l-2-4a2 2 0 0 1 3-2l3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  hold: '<rect x="14" y="12" width="20" height="26" rx="10" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M24 17v9M20 21l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 38h32" fill="none" stroke="currentColor" stroke-width="1" opacity=".6"/>',
  swipe: '<path d="M10 24h28M10 24l6-5M10 24l6 5M38 24l-6-5M38 24l-6 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24" cy="24" r="4" fill="currentColor" opacity=".85"/><path d="M14 36h20" fill="none" stroke="currentColor" stroke-width="1" opacity=".55"/>',
};

export class HUD {
  constructor() {
    this.dots = [...document.querySelectorAll('.dot')];
    this.muteBtn = $('mute');
    this.soundWave = $('soundWave');
    this.muteSlash = $('muteSlash');
    this.marker = $('marker');
    this.hand = $('hand');
    this.transition = $('transition');
    this.fact = $('fact');
    this.next = $('next');
    this.titleFlash = $('titleFlash');
    this.share = $('share');
    this.toastEl = $('toast');
    this.loading = $('loading');
    this.shareNote = $('shareNote');
    this.cover = $('cover');
    this.detail = $('detail');
    this.handTimer = null;
    this.toastTimer = null;
    this.lookTimer = null;
    document.querySelector('#marker span').textContent = MARKER;
    $('disclaimer').textContent = DISCLAIMER;
  }

  /* -------- 序章屏 -------- */
  hideCover() { this.cover.hidden = true; }
  showCover() { this.cover.hidden = false; this.closeDetail(); }

  openDetail({ kicker = '', title = '', body = '', note = '' }) {
    $('detailKicker').textContent = kicker;
    $('detailTitle').textContent = title;
    $('detailBody').textContent = body;
    $('detailNote').textContent = note;
    this.detail.hidden = false;
  }
  closeDetail() { this.detail.hidden = true; }

  /** 幕内界面显隐（序章 → 游戏 / 分享 → 再走一次） */
  showGameUI(on) {
    ['hudTop', 'actPlate', 'gestureTag', 'marker'].forEach(id => { $(id).hidden = !on; });
    if (!on) { $('lookTag').classList.remove('on'); this.setScanLabel(false); this.hideHand(); }
  }

  /* -------- 幕内信息 -------- */
  setActPlate(actIndex) {
    const c = ACT_CARDS[actIndex];
    $('apNum').textContent = c.num;
    $('apName').textContent = c.name;
    $('apLine').textContent = c.line;
    $('apGesture').textContent = c.gestureShort;
    const icon = { 0: 'tap', 1: 'hold', 2: 'swipe' }[actIndex];
    $('gestureIcon').innerHTML = GESTURE_ICONS[icon];
    $('gestureText').textContent = c.gesture;
  }

  showLookTag(ms = 2600) {
    $('lookTag').classList.add('on');
    clearTimeout(this.lookTimer);
    this.lookTimer = setTimeout(() => $('lookTag').classList.remove('on'), ms);
  }
  setScanLabel(on) { $('scanLabel').classList.toggle('on', !!on); }

  /* -------- 原有界面控制 -------- */
  /** 3 个圆点对应 3 幕；当前幕内部用填充度表示幕内进度 */
  setDots(actIndex, completed, ratio) {
    this.dots.forEach((d, i) => {
      d.classList.toggle('done', !!completed[i]);
      d.classList.toggle('current', !completed[i] && i === actIndex);
      d.style.setProperty('--fill', i === actIndex ? String(ratio) : '0');
    });
    $('dots').setAttribute('aria-valuenow', String(completed.filter(Boolean).length));
  }

  setMute(muted) {
    this.muteBtn.setAttribute('aria-pressed', String(muted));
    this.muteBtn.setAttribute('aria-label', muted ? '取消静音' : '静音');
    this.soundWave.style.display = muted ? 'none' : '';
    this.muteSlash.style.display = muted ? '' : 'none';
  }

  showTitle(ms = 2200) {
    this.titleFlash.classList.add('on');
    setTimeout(() => this.titleFlash.classList.remove('on'), ms);
  }

  showTransition(fact, nextName) {
    this.fact.textContent = fact;
    this.next.textContent = nextName || '';
    this.transition.classList.add('on');
    this.transition.setAttribute('aria-hidden', 'false');
  }
  setTransitionText(fact, nextName) {
    this.fact.textContent = fact;
    this.next.textContent = nextName || '';
  }
  hideTransition() {
    this.transition.classList.remove('on');
    this.transition.setAttribute('aria-hidden', 'true');
  }

  /** 空闲引导：热点处出现一次，3 秒后自动消失，不弹文字说明 */
  showHand(x, y, ms = 3000) {
    this.hand.style.left = x + 'px';
    this.hand.style.top = y + 'px';
    this.hand.classList.add('show');
    clearTimeout(this.handTimer);
    this.handTimer = setTimeout(() => this.hand.classList.remove('show'), ms);
  }
  hideHand() { clearTimeout(this.handTimer); this.hand.classList.remove('show'); }

  setStaticMode(on) {
    $('disclaimer').textContent = DISCLAIMER + (on ? ' · 静态' : '');
  }

  showShare() { this.share.hidden = false; }
  hideShare() { this.share.hidden = true; }
  setShareNote(t) { this.shareNote.textContent = t || ''; }

  toast(msg, ms = 2200) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('on'), ms);
  }

  hideLoading() { this.loading.classList.add('off'); setTimeout(() => { this.loading.style.display = 'none'; }, 700); }
}
