/**
 * 画面中央の開けた空間に浮かぶネオンナビゲーション
 * 囲み（4辺＋4隅）と文字（1文字単位）を独立パーツ化し、
 * クリック時にばらばらに飛散・回転・収束する遷移アニメーションを行う。
 */

function splitTextToSpans(text, className) {
  const frag = document.createDocumentFragment();
  [...text].forEach((ch, idx) => {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = ch === ' ' ? '\u00A0' : ch;
    span.dataset.charIndex = String(idx);
    frag.appendChild(span);
  });
  return frag;
}

export function createNeonNav(container, sections, { onSelect }) {
  const buttons = new Map();
  let isTransitioning = false;
  let motionEnabled = true;

  container.innerHTML = '';

  sections.forEach((sec, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'neon-card';
    btn.dataset.sectionId = sec.id;
    btn.style.setProperty('--neon', sec.accent);
    btn.style.setProperty('--neon-rgb', sec.accentRgb);
    btn.style.setProperty('--float-delay', `${idx * -1.4}s`);
    btn.setAttribute('aria-label', `${sec.navLabel} を開く`);

    // 分解可能なネオン囲み（4辺 + 4隅）
    const frame = document.createElement('span');
    frame.className = 'neon-frame';
    frame.setAttribute('aria-hidden', 'true');
    const parts = [
      'edge-top',
      'edge-right',
      'edge-bottom',
      'edge-left',
      'corner-tl',
      'corner-tr',
      'corner-bl',
      'corner-br',
    ];
    for (const part of parts) {
      const seg = document.createElement('span');
      seg.className = `frame-seg ${part}`;
      frame.appendChild(seg);
    }

    // テキストコンテンツ（1文字ずつ分解可能）
    const inner = document.createElement('span');
    inner.className = 'neon-card-inner';

    const meta = document.createElement('span');
    meta.className = 'neon-meta';
    meta.appendChild(splitTextToSpans(`${sec.index} // ${sec.navSub}`, 'char-part meta-char'));

    const title = document.createElement('span');
    title.className = 'neon-title';
    title.appendChild(splitTextToSpans(sec.navLabel, 'char-part title-char'));

    const arrow = document.createElement('span');
    arrow.className = 'neon-enter char-part';
    arrow.textContent = 'ENTER ↗';

    inner.append(meta, title, arrow);
    btn.append(frame, inner);

    btn.addEventListener('click', () => {
      if (isTransitioning) return;
      triggerOpen(sec.id);
    });

    container.appendChild(btn);
    buttons.set(sec.id, btn);
  });

  function cancelElementAnimations(el) {
    el.getAnimations().forEach((a) => a.cancel());
  }

  /**
   * クリック時: 囲みと文字がばらばらに動いて紹介画面へ遷移
   */
  async function triggerOpen(selectedId) {
    isTransitioning = true;
    container.classList.add('is-dispersing');

    if (!motionEnabled) {
      container.classList.add('is-hidden');
      isTransitioning = false;
      onSelect(selectedId);
      return;
    }

    const anims = [];

    buttons.forEach((btn, id) => {
      const isSelected = id === selectedId;
      btn.classList.toggle('is-selected', isSelected);

      // 囲みの辺・角パーツをばらばらに展開／飛散
      const segs = btn.querySelectorAll('.frame-seg');
      segs.forEach((seg, i) => {
        cancelElementAnimations(seg);
        const angle = (i / segs.length) * Math.PI * 2 + (isSelected ? 0.25 : 0.9);
        const dist = isSelected ? 120 + (i % 3) * 48 : 75 + (i % 2) * 35;
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist * 0.72;
        const dz = isSelected ? 110 + (i % 2) * 60 : -140;
        const rot = (i % 2 === 0 ? 1 : -1) * (isSelected ? 22 + i * 7 : 18 + i * 5);

        const a = seg.animate(
          [
            { transform: 'translate3d(0,0,0) rotate(0deg) scale(1)', opacity: 1 },
            ...(isSelected
              ? [{ transform: 'translate3d(0,0,18px) scale(1.06)', opacity: 1, offset: 0.16 }]
              : []),
            {
              transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, ${dz}px) rotate(${rot}deg) scale(${isSelected ? 1.35 : 0.7})`,
              opacity: 0,
            },
          ],
          {
            duration: isSelected ? 520 : 380,
            delay: isSelected ? i * 18 : 30 + i * 14,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
            fill: 'forwards',
          }
        );
        anims.push(a.finished.catch(() => {}));
      });

      // 文字パーツを1文字ずつばらばらに3D飛散
      const chars = btn.querySelectorAll('.char-part');
      chars.forEach((ch, i) => {
        cancelElementAnimations(ch);
        const spreadX = ((i % 5) - 2) * (isSelected ? 34 : 20) + (Math.random() - 0.5) * 36;
        const spreadY = (isSelected ? -1 : 1) * (26 + Math.random() * 68) + (Math.random() - 0.5) * 40;
        const spreadZ = isSelected ? 90 + Math.random() * 110 : -120 - Math.random() * 80;
        const rotX = (Math.random() - 0.5) * 65;
        const rotY = (Math.random() - 0.5) * 85;
        const rotZ = (Math.random() - 0.5) * 48;

        const a = ch.animate(
          [
            { transform: 'translate3d(0,0,0) rotateX(0deg) rotateY(0deg) rotateZ(0deg)', opacity: 1, filter: 'blur(0px)' },
            {
              transform: `translate3d(${spreadX.toFixed(1)}px, ${spreadY.toFixed(1)}px, ${spreadZ.toFixed(1)}px) rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg) rotateZ(${rotZ.toFixed(1)}deg)`,
              opacity: 0,
              filter: 'blur(4px)',
            },
          ],
          {
            duration: isSelected ? 480 : 340,
            delay: Math.min(i * 16, 170) + (isSelected ? 20 : 0),
            easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)',
            fill: 'forwards',
          }
        );
        anims.push(a.finished.catch(() => {}));
      });
    });

    // 飛散のピーク付近で紹介パネルを滑らかに呼び出す
    setTimeout(() => {
      onSelect(selectedId);
    }, 320);

    await Promise.all(anims);
    container.classList.add('is-hidden');
    container.classList.remove('is-dispersing');
    isTransitioning = false;
  }

  /**
   * 紹介画面から戻る時: ばらばらだった囲みと文字が中央空間へ再集合
   */
  async function reassemble() {
    container.classList.remove('is-hidden', 'is-dispersing');
    buttons.forEach((btn) => btn.classList.remove('is-selected'));

    if (!motionEnabled) {
      buttons.forEach((btn) => {
        btn.querySelectorAll('.frame-seg, .char-part').forEach(cancelElementAnimations);
      });
      return;
    }

    const anims = [];
    buttons.forEach((btn, id) => {
      const segs = btn.querySelectorAll('.frame-seg');
      segs.forEach((seg, i) => {
        cancelElementAnimations(seg);
        const angle = (i / segs.length) * Math.PI * 2 + 0.4;
        const dx = Math.cos(angle) * 95;
        const dy = Math.sin(angle) * 65;
        const rot = (i % 2 === 0 ? -1 : 1) * 26;

        const a = seg.animate(
          [
            { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 60px) rotate(${rot}deg) scale(1.2)`, opacity: 0 },
            { transform: 'translate3d(0,0,0) rotate(0deg) scale(1)', opacity: 1 },
          ],
          {
            duration: 520,
            delay: i * 20,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
            fill: 'both',
          }
        );
        anims.push(a.finished.then(() => a.cancel()).catch(() => {}));
      });

      const chars = btn.querySelectorAll('.char-part');
      chars.forEach((ch, i) => {
        cancelElementAnimations(ch);
        const sx = (Math.random() - 0.5) * 90;
        const sy = (Math.random() - 0.5) * 70;
        const sz = 40 + Math.random() * 80;
        const rz = (Math.random() - 0.5) * 35;

        const a = ch.animate(
          [
            { transform: `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, ${sz.toFixed(1)}px) rotateZ(${rz.toFixed(1)}deg)`, opacity: 0, filter: 'blur(4px)' },
            { transform: 'translate3d(0,0,0) rotateZ(0deg)', opacity: 1, filter: 'blur(0px)' },
          ],
          {
            duration: 480,
            delay: 40 + Math.min(i * 14, 160),
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
            fill: 'both',
          }
        );
        anims.push(a.finished.then(() => a.cancel()).catch(() => {}));
      });
    });

    await Promise.all(anims);
  }

  return {
    setParallax(px, py) {
      if (!motionEnabled) {
        container.style.setProperty('--px', '0');
        container.style.setProperty('--py', '0');
        return;
      }
      container.style.setProperty('--px', px.toFixed(4));
      container.style.setProperty('--py', py.toFixed(4));
    },
    setMotionEnabled(enabled) {
      motionEnabled = Boolean(enabled);
      if (!motionEnabled) {
        container.style.setProperty('--px', '0');
        container.style.setProperty('--py', '0');
      }
    },
    hideImmediate() {
      container.classList.add('is-hidden');
      container.classList.remove('is-dispersing');
    },
    reassemble,
    focusCard(id) {
      const btn = buttons.get(id);
      if (btn) btn.focus();
    },
  };
}
