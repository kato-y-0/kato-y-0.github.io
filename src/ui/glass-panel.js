/**
 * 街のガラスパネルと同じ体裁で浮かぶ紹介パネル（4辺＋4隅のネオンフレーム）
 * - 余計な図形やリスト内の囲みは持たず、純粋なタイポグラフィで構成
 * - セクション間の切り替え・開閉でも、囲みと文字がばらばらに動く遷移を行う
 */

function splitTextToSpans(text, className) {
  const frag = document.createDocumentFragment();
  [...text].forEach((ch) => {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = ch === ' ' ? '\u00A0' : ch;
    frag.appendChild(span);
  });
  return frag;
}

function renderSectionBody(sec) {
  if (sec.paragraphs) {
    const paragraphsHtml = sec.paragraphs
      .map((line) => `<p class="panel-line anim-piece">${line}</p>`)
      .join('');
    const tagsHtml = sec.tags
      ? `<div class="panel-tags anim-piece">${sec.tags.map((t) => `<span class="panel-tag">${t}</span>`).join('')}</div>`
      : '';
    return `<div class="panel-prose">${paragraphsHtml}${tagsHtml}</div>`;
  }

  if (sec.items) {
    const rows = sec.items
      .map(
        (item) => `
          <div class="panel-entry anim-piece">
            <span class="entry-num">${item.num}</span>
            <div class="entry-body">
              <h3 class="entry-title">${item.title}${item.ruby ? ` <span class="entry-ruby">${item.ruby}</span>` : ''}</h3>
              <p class="entry-sub">${item.sub}</p>
            </div>
          </div>
        `
      )
      .join('');
    const noteHtml = sec.note ? `<p class="panel-note anim-piece">${sec.note}</p>` : '';
    return `<div class="panel-list">${rows}</div>${noteHtml}`;
  }

  return '';
}

export function createGlassPanel(overlayEl, sections, { onClose, onSwitch }) {
  const byId = new Map(sections.map((s) => [s.id, s]));
  let currentId = null;
  let motionEnabled = true;
  let isSwitching = false;

  const frameParts = [
    'edge-top',
    'edge-right',
    'edge-bottom',
    'edge-left',
    'corner-tl',
    'corner-tr',
    'corner-bl',
    'corner-br',
  ];

  overlayEl.innerHTML = `
    <div class="glass-backdrop" data-close="true"></div>
    <section class="glass-dialog" role="dialog" aria-modal="true" aria-labelledby="panel-heading" tabindex="-1">
      <span class="neon-frame panel-frame" aria-hidden="true">
        ${frameParts.map((p) => `<span class="frame-seg ${p}"></span>`).join('')}
      </span>
      <div class="glass-dialog-top">
        <div class="panel-tabs" role="tablist" aria-label="セクション切り替え">
          ${sections
            .map(
              (s) => `
                <button
                  type="button"
                  class="panel-tab"
                  role="tab"
                  data-tab-id="${s.id}"
                  style="--tab-neon:${s.accent}"
                >
                  <span class="tab-idx">${s.index}</span>
                  <span>${s.navLabel}</span>
                </button>
              `
            )
            .join('')}
        </div>
        <button type="button" class="panel-close" aria-label="街の画面へ戻る">
          <span>戻る</span>
          <kbd>ESC</kbd>
        </button>
      </div>
      <div class="glass-dialog-body">
        <header class="panel-head">
          <div class="panel-kicker" id="panel-kicker"></div>
          <h2 class="panel-heading" id="panel-heading"></h2>
          <p class="panel-lead anim-piece" id="panel-lead"></p>
        </header>
        <div class="panel-content" id="panel-content"></div>
      </div>
    </section>
  `;

  const dialog = overlayEl.querySelector('.glass-dialog');
  const kickerEl = overlayEl.querySelector('#panel-kicker');
  const headingEl = overlayEl.querySelector('#panel-heading');
  const leadEl = overlayEl.querySelector('#panel-lead');
  const contentEl = overlayEl.querySelector('#panel-content');
  const bodyScrollEl = overlayEl.querySelector('.glass-dialog-body');
  const tabBtns = [...overlayEl.querySelectorAll('.panel-tab')];

  function cancelAnims(el) {
    el.getAnimations().forEach((a) => a.cancel());
  }

  function render(id) {
    const sec = byId.get(id);
    if (!sec) return;
    currentId = id;
    overlayEl.style.setProperty('--neon', sec.accent);
    overlayEl.style.setProperty('--neon-rgb', sec.accentRgb);

    kickerEl.innerHTML = '';
    kickerEl.appendChild(splitTextToSpans(`${sec.index} // ${sec.navSub}`, 'char-part'));

    headingEl.innerHTML = '';
    headingEl.appendChild(splitTextToSpans(sec.heading, 'char-part'));

    leadEl.textContent = sec.lead || '';
    contentEl.innerHTML = renderSectionBody(sec);
    bodyScrollEl.scrollTop = 0;

    tabBtns.forEach((btn) => {
      const active = btn.dataset.tabId === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  function animatePartsOut() {
    if (!motionEnabled) return Promise.resolve();
    const anims = [];

    const segs = dialog.querySelectorAll('.panel-frame .frame-seg');
    segs.forEach((seg, i) => {
      cancelAnims(seg);
      const angle = (i / segs.length) * Math.PI * 2 + 0.3;
      const dist = 72 + (i % 3) * 28;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist * 0.65;
      const rot = (i % 2 === 0 ? 1 : -1) * (16 + i * 4);
      const a = seg.animate(
        [
          { transform: 'translate3d(0,0,0) rotate(0deg) scale(1)', opacity: 1 },
          { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 70px) rotate(${rot}deg) scale(1.18)`, opacity: 0 },
        ],
        { duration: 280, delay: i * 12, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)', fill: 'forwards' }
      );
      anims.push(a.finished.catch(() => {}));
    });

    const chars = dialog.querySelectorAll('.char-part');
    chars.forEach((ch, i) => {
      cancelAnims(ch);
      const dx = ((i % 5) - 2) * 24 + (Math.random() - 0.5) * 28;
      const dy = -18 - Math.random() * 42;
      const dz = 50 + Math.random() * 80;
      const rz = (Math.random() - 0.5) * 36;
      const a = ch.animate(
        [
          { transform: 'translate3d(0,0,0) rotateZ(0deg)', opacity: 1 },
          { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, ${dz.toFixed(1)}px) rotateZ(${rz.toFixed(1)}deg)`, opacity: 0 },
        ],
        { duration: 260, delay: Math.min(i * 10, 110), easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)', fill: 'forwards' }
      );
      anims.push(a.finished.catch(() => {}));
    });

    const pieces = dialog.querySelectorAll('.anim-piece');
    pieces.forEach((el, i) => {
      cancelAnims(el);
      const dx = (i % 2 === 0 ? -1 : 1) * (24 + i * 8);
      const dy = -14 - i * 6;
      const a = el.animate(
        [
          { transform: 'translate3d(0,0,0)', opacity: 1 },
          { transform: `translate3d(${dx}px, ${dy}px, 40px)`, opacity: 0 },
        ],
        { duration: 240, delay: i * 24, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)', fill: 'forwards' }
      );
      anims.push(a.finished.catch(() => {}));
    });

    return Promise.all(anims);
  }

  function animatePartsIn() {
    if (!motionEnabled) {
      dialog.querySelectorAll('.frame-seg, .char-part, .anim-piece').forEach(cancelAnims);
      return Promise.resolve();
    }
    const anims = [];

    const segs = dialog.querySelectorAll('.panel-frame .frame-seg');
    segs.forEach((seg, i) => {
      cancelAnims(seg);
      const angle = (i / segs.length) * Math.PI * 2 + 0.35;
      const dist = 88 + (i % 3) * 32;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist * 0.65;
      const rot = (i % 2 === 0 ? -1 : 1) * (18 + i * 5);
      const a = seg.animate(
        [
          { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 80px) rotate(${rot}deg) scale(1.2)`, opacity: 0 },
          { transform: 'translate3d(0,0,0) rotate(0deg) scale(1)', opacity: 1 },
        ],
        { duration: 480, delay: i * 16, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' }
      );
      anims.push(a.finished.then(() => a.cancel()).catch(() => {}));
    });

    const chars = dialog.querySelectorAll('.char-part');
    chars.forEach((ch, i) => {
      cancelAnims(ch);
      const dx = (Math.random() - 0.5) * 76;
      const dy = (Math.random() - 0.5) * 56;
      const dz = 45 + Math.random() * 80;
      const rz = (Math.random() - 0.5) * 34;
      const a = ch.animate(
        [
          { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, ${dz.toFixed(1)}px) rotateZ(${rz.toFixed(1)}deg)`, opacity: 0 },
          { transform: 'translate3d(0,0,0) rotateZ(0deg)', opacity: 1 },
        ],
        { duration: 440, delay: 30 + Math.min(i * 12, 140), easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' }
      );
      anims.push(a.finished.then(() => a.cancel()).catch(() => {}));
    });

    const pieces = dialog.querySelectorAll('.anim-piece');
    pieces.forEach((el, i) => {
      cancelAnims(el);
      const dx = (i % 2 === 0 ? 1 : -1) * 28;
      const a = el.animate(
        [
          { transform: `translate3d(${dx}px, 24px, 36px)`, opacity: 0 },
          { transform: 'translate3d(0,0,0)', opacity: 1 },
        ],
        { duration: 440, delay: 70 + i * 42, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' }
      );
      anims.push(a.finished.then(() => a.cancel()).catch(() => {}));
    });

    return Promise.all(anims);
  }

  async function switchSection(nextId) {
    if (isSwitching || nextId === currentId || !byId.has(nextId)) return;
    isSwitching = true;
    await animatePartsOut();
    render(nextId);
    onSwitch(nextId);
    await animatePartsIn();
    isSwitching = false;
  }

  overlayEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-close="true"]') || e.target.closest('.panel-close')) {
      onClose();
      return;
    }
    const tab = e.target.closest('.panel-tab');
    if (tab && tab.dataset.tabId) {
      switchSection(tab.dataset.tabId);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && currentId !== null) {
      onClose();
    }
  });

  return {
    open(id) {
      render(id);
      overlayEl.hidden = false;
      requestAnimationFrame(() => {
        overlayEl.classList.add('is-open');
        dialog.focus({ preventScroll: true });
        animatePartsIn();
      });
    },
    async close() {
      if (currentId === null) return;
      const closingId = currentId;
      currentId = null;
      await animatePartsOut();
      overlayEl.classList.remove('is-open');
      setTimeout(() => {
        if (currentId === null) {
          overlayEl.hidden = true;
        }
      }, motionEnabled ? 220 : 10);
      return closingId;
    },
    setParallax(px, py) {
      if (!motionEnabled) {
        overlayEl.style.setProperty('--px', '0');
        overlayEl.style.setProperty('--py', '0');
        return;
      }
      overlayEl.style.setProperty('--px', px.toFixed(4));
      overlayEl.style.setProperty('--py', py.toFixed(4));
    },
    setMotionEnabled(enabled) {
      motionEnabled = Boolean(enabled);
      if (!motionEnabled) {
        overlayEl.style.setProperty('--px', '0');
        overlayEl.style.setProperty('--py', '0');
      }
    },
    getCurrentId() {
      return currentId;
    },
  };
}
