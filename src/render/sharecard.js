// 1080×1440 竖版路线分享卡：深墨绿 + 书法金字海报风
// 三幕情景缩略图 + 路线 + 日期 + 二维码 + 一句文案
import QRCode from 'qrcode';
import { drawScene, thumbnailView } from './scenes.js';
import { ACTS, ACT_CARDS, TITLE, SUBTITLE, ROUTE_LINE, SHARE_LINE, MARKER, DISCLAIMER, SHARE_SIZE } from '../config.js';
import { rgba, rng, roundRect, todayCN } from '../core/utils.js';

const W = SHARE_SIZE.w, H = SHARE_SIZE.h;
const GOLD = '#e8c888';

function paper(ctx) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#0b201e'); g.addColorStop(0.5, '#081a19'); g.addColorStop(1, '#04100f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = rng(999);
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = rgba(GOLD, 0.012 + r() * 0.022);
    ctx.fillRect(r() * W, r() * H, 1.2, 1.2);
  }
  ctx.strokeStyle = rgba(GOLD, 0.45); ctx.lineWidth = 2;
  ctx.strokeRect(34, 34, W - 68, H - 68);
  ctx.strokeStyle = rgba(GOLD, 0.16); ctx.lineWidth = 1;
  ctx.strokeRect(44, 44, W - 88, H - 88);
}

function centerText(ctx, text, x, y, size, color, spacing = 0, weight = '') {
  ctx.save();
  ctx.font = `${weight} ${size}px "STKaiti","KaiTi","Kaiti SC","Songti SC","STSong","SimSun",serif`;
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (!spacing) ctx.fillText(text, x, y);
  else {
    const chars = [...text];
    const total = chars.reduce((s, c) => s + ctx.measureText(c).width + spacing, 0) - spacing;
    let cx = x - total / 2;
    ctx.textAlign = 'left';
    chars.forEach(c => { ctx.fillText(c, cx, y); cx += ctx.measureText(c).width + spacing; });
  }
  ctx.restore();
}

function thumb(actIndex, tw, th) {
  const c = document.createElement('canvas');
  c.width = tw; c.height = th;
  drawScene(c.getContext('2d'), tw, th, actIndex, thumbnailView(actIndex, 0));
  return c;
}

/** 生成分享卡；qrText 默认当前页面地址（无 AppID 时替代小程序码，见假设 A6） */
export async function renderShareCard(canvas, qrText) {
  const ctx = canvas.getContext('2d');
  canvas.width = W; canvas.height = H;
  paper(ctx);

  centerText(ctx, TITLE, W / 2, 112, 62, GOLD, 12, '700');
  centerText(ctx, SUBTITLE, W / 2, 172, 19, rgba('#f2ede2', 0.72), 10);
  ctx.strokeStyle = rgba(GOLD, 0.38); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(W / 2 - 90, 202); ctx.lineTo(W / 2 + 90, 202); ctx.stroke();
  centerText(ctx, ROUTE_LINE, W / 2, 230, 18, rgba('#f2ede2', 0.82), 3);

  const tw = 940, th = 300, x = (W - tw) / 2;
  const ys = [264, 584, 904];
  for (let i = 0; i < 3; i++) {
    const img = thumb(i, tw, th);
    ctx.drawImage(img, x, ys[i], tw, th);
    ctx.fillStyle = rgba('#04100f', 0.62);
    ctx.fillRect(x, ys[i] + th - 64, tw, 64);
    ctx.save();
    ctx.font = '25px "STKaiti","KaiTi","Songti SC","SimSun",serif';
    ctx.fillStyle = GOLD; ctx.textBaseline = 'middle';
    ctx.fillText(`${ACT_CARDS[i].num}  ${ACTS[i].name}`, x + 22, ys[i] + th - 42);
    ctx.font = '17px "Songti SC","STSong","SimSun",serif';
    ctx.fillStyle = rgba('#f2ede2', 0.86);
    ctx.fillText(ACTS[i].fact, x + 22, ys[i] + th - 15);
    ctx.restore();
    ctx.strokeStyle = rgba(GOLD, 0.32); ctx.lineWidth = 1;
    ctx.strokeRect(x, ys[i], tw, th);
  }

  // 底部：文案 + 日期 + 二维码
  ctx.save();
  ctx.font = '26px "Songti SC","STSong","SimSun",serif';
  ctx.fillStyle = rgba('#f2ede2', 0.92); ctx.textBaseline = 'middle';
  ctx.fillText(SHARE_LINE, 70, 1262);
  ctx.font = '17px "Songti SC","STSong","SimSun",serif';
  ctx.fillStyle = rgba('#f2ede2', 0.6);
  ctx.fillText(todayCN(), 70, 1302);
  ctx.font = '15px "Songti SC","STSong","SimSun",serif';
  ctx.fillStyle = rgba('#f2ede2', 0.45);
  ctx.fillText(MARKER, 70, 1346);
  ctx.fillStyle = rgba('#f2ede2', 0.32);
  ctx.fillText(DISCLAIMER + ' · 三幕素材来源见游戏内说明', 70, 1372);
  ctx.restore();

  const qrSize = 150, qx = W - 70 - qrSize, qy = 1246;
  ctx.fillStyle = '#f2ede2';
  roundRect(ctx, qx - 10, qy - 10, qrSize + 20, qrSize + 20, 4); ctx.fill();
  try {
    const qc = document.createElement('canvas');
    await QRCode.toCanvas(qc, qrText && qrText.length < 900 ? qrText : 'https://www.workbuddy.cn', {
      width: qrSize, margin: 0, errorCorrectionLevel: 'M',
      color: { dark: '#081a19', light: '#f2ede2' },
    });
    ctx.drawImage(qc, qx, qy, qrSize, qrSize);
  } catch (e) {
    ctx.fillStyle = '#081a19'; ctx.fillRect(qx, qy, qrSize, qrSize);
  }
  centerText(ctx, '扫码再走一次', qx + qrSize / 2, qy + qrSize + 28, 16, rgba('#f2ede2', 0.6), 2);
  return canvas;
}

export function cardBlob(canvas) {
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}
