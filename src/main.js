import { SITE_META, SECTIONS } from './content.js';
import { createCityScene } from './scene/city-scene.js';
import { createNeonNav } from './ui/neon-nav.js';
import { createGlassPanel } from './ui/glass-panel.js';

const root = document.documentElement;
const canvas = document.getElementById('city-canvas');
const navEl = document.getElementById('neon-nav');
const panelEl = document.getElementById('glass-overlay');
const motionBtn = document.getElementById('motion-toggle');
const homeBtn = document.getElementById('home-btn');
const footerNote = document.getElementById('footer-note');
const locationTag = document.getElementById('location-tag');

document.title = SITE_META.title;
if (footerNote) footerNote.textContent = SITE_META.footerNote;
if (locationTag) locationTag.textContent = SITE_META.locationTag;

const sectionIds = new Set(SECTIONS.map((s) => s.id));
let lastOpenedId = null;

// 動き ON/OFF 状態（prefers-reduced-motion & localStorage 継承）
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let motionEnabled = !reducedMotion.matches;
try {
  const saved = localStorage.getItem('page-motion');
  if (saved === 'on' || saved === 'off') {
    motionEnabled = saved === 'on';
  }
} catch {}

// 1. 中央ネオンナビゲーション
const neonNav = createNeonNav(navEl, SECTIONS, {
  onSelect(id) {
    openSection(id, { updateHash: true });
  },
});

// 2. ガラス調／ネオン枠の紹介パネル
const glassPanel = createGlassPanel(panelEl, SECTIONS, {
  onClose() {
    closeSection({ updateHash: true });
  },
  onSwitch(id) {
    lastOpenedId = id;
    if (cityScene) cityScene.setSectionFocus(id);
    if (location.hash !== `#${id}`) {
      history.replaceState(null, '', `#${id}`);
    }
  },
});

// 3. Three.js 雨の日本の街シーン（WebGL非対応でもUIは動作）
let cityScene = null;
try {
  cityScene = createCityScene(canvas, {
    onParallax(px, py) {
      neonNav.setParallax(px, py);
      glassPanel.setParallax(px, py);
    },
  });
} catch (err) {
  console.warn('WebGL scene unavailable, falling back to CSS night backdrop:', err);
  canvas.hidden = true;
  const fallback = document.createElement('div');
  fallback.className = 'webgl-fallback-bg';
  fallback.setAttribute('aria-hidden', 'true');
  document.body.prepend(fallback);
}

function openSection(id, { updateHash = false } = {}) {
  if (!sectionIds.has(id)) return;
  lastOpenedId = id;
  glassPanel.open(id);
  if (cityScene) cityScene.setSectionFocus(id);
  if (updateHash && location.hash !== `#${id}`) {
    history.pushState(null, '', `#${id}`);
  }
}

async function closeSection({ updateHash = false } = {}) {
  if (glassPanel.getCurrentId() === null) return;
  if (cityScene) cityScene.setSectionFocus(null);
  await glassPanel.close();
  neonNav.reassemble().then(() => {
    if (lastOpenedId) neonNav.focusCard(lastOpenedId);
  });
  if (updateHash && location.hash) {
    history.pushState(null, '', location.pathname + location.search);
  }
}

function applyMotionState() {
  root.dataset.motion = motionEnabled ? 'on' : 'off';
  motionBtn.textContent = motionEnabled ? '動き ON' : '動き OFF';
  motionBtn.setAttribute('aria-pressed', String(motionEnabled));
  motionBtn.setAttribute(
    'aria-label',
    motionEnabled ? 'アニメーションを停止する' : 'アニメーションを有効にする'
  );
  neonNav.setMotionEnabled(motionEnabled);
  glassPanel.setMotionEnabled(motionEnabled);
  if (cityScene) cityScene.setMotionEnabled(motionEnabled);
}

motionBtn.addEventListener('click', () => {
  motionEnabled = !motionEnabled;
  try {
    localStorage.setItem('page-motion', motionEnabled ? 'on' : 'off');
  } catch {}
  applyMotionState();
});

reducedMotion.addEventListener('change', (e) => {
  motionEnabled = !e.matches;
  applyMotionState();
});

homeBtn.addEventListener('click', () => {
  closeSection({ updateHash: true });
});

window.addEventListener('hashchange', () => {
  const id = location.hash.replace(/^#/, '');
  if (sectionIds.has(id)) {
    neonNav.hideImmediate();
    openSection(id, { updateHash: false });
  } else {
    closeSection({ updateHash: false });
  }
});

// 初期表示時のハッシュ確認
applyMotionState();
const initialHash = location.hash.replace(/^#/, '');
if (sectionIds.has(initialHash)) {
  neonNav.hideImmediate();
  openSection(initialHash, { updateHash: false });
}
