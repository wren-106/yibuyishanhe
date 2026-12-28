// 轻触震动：不支持则静默跳过
export function vibrate(ms = 12) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
    else if (navigator.userActivation?.isActive && window.wx?.vibrateShort) window.wx.vibrateShort({ type: 'light' });
  } catch (e) { /* 静默跳过 */ }
}
