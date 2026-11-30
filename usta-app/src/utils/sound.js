// Ses: tarayıcı izni için bir kez "Sesi aç" tıklanmalı.
let ctx = null;

export const SOUND_OPTIONS = {
  sessiz: 'Sessiz',
  klasik: 'Klasik bip',
  zil: 'Zil',
  dudu: 'Düdük',
  tik: 'Tık',
  uyari: 'Uyarı',
};

export const SOUND_EVENTS = {
  new_job: 'Yeni iş talebi',
  accepted: 'İş kabul edildi',
  status: 'İş durumu değişti',
  cancelled: 'İş iptal edildi',
};

const DEFAULTS = { new_job: 'klasik', accepted: 'zil', status: 'tik', cancelled: 'uyari' };
const KEY = 'usta-sound-settings';

export const soundReady = () => !!ctx;

export function unlockSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

export const getSoundSettings = () => ({
  ...DEFAULTS,
  ...JSON.parse(localStorage.getItem(KEY) || '{}'),
});

export const setSoundSetting = (event, value) => {
  localStorage.setItem(KEY, JSON.stringify({ ...getSoundSettings(), [event]: value }));
};

function tone(at, freq, dur, type = 'sine', vol = 0.35) {
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

const PATTERNS = {
  klasik: () => { tone(0, 880, 0.2); tone(0.35, 880, 0.2); tone(0.7, 880, 0.2); },
  zil: () => { [1000, 1500, 2000].forEach((f) => tone(0, f, 1.2, 'sine', 0.2)); },
  dudu: () => { tone(0, 600, 0.35, 'sawtooth', 0.15); tone(0.4, 900, 0.35, 'sawtooth', 0.15); tone(0.8, 600, 0.35, 'sawtooth', 0.15); },
  tik: () => { tone(0, 1800, 0.05, 'square', 0.15); },
  uyari: () => { tone(0, 440, 0.15, 'triangle', 0.4); tone(0.2, 440, 0.15, 'triangle', 0.4); },
  sessiz: () => {},
};

export function playSound(name) {
  if (navigator.vibrate && name !== 'sessiz') navigator.vibrate(name === 'tik' ? 30 : [200, 100, 200]);
  if (!ctx) return;
  (PATTERNS[name] || PATTERNS.klasik)();
}

export const playEvent = (event) => playSound(getSoundSettings()[event]);
