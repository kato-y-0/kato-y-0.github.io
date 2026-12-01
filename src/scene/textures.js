import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * フォトリアル寄りの東京ビル外壁テクスチャ（Albedo / Emissive / Roughness / Bump）
 * 窓枠の奥行き、天井蛍光灯のグラデーション、ブラインド、室内シルエット、外壁の雨染みを描画
 */
export function createBuildingFacadeTextures(seed = 1, style = 'office') {
  const rand = mulberry32(seed);
  const w = 1024;
  const h = 1024;

  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = w;
  mapCanvas.height = h;
  const ctx = mapCanvas.getContext('2d');

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const emCtx = emCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d');

  // 外壁ベース（コンクリート・アルポリック・ダークタイル）
  const wallColors = {
    office: '#181e2b',
    glass: '#0f1826',
    warm: '#1d1c22',
    modern: '#141a24',
  };
  ctx.fillStyle = wallColors[style] || wallColors.office;
  ctx.fillRect(0, 0, w, h);

  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, w, h);

  rCtx.fillStyle = style === 'glass' ? '#5a5a5a' : '#a8a8a8';
  rCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#d8d8d8';
  bCtx.fillRect(0, 0, w, h);

  // 外壁の微細なコンクリート粒子・雨だれ
  for (let i = 0; i < 420; i++) {
    const sx = rand() * w;
    const sy = rand() * h;
    const sw = 2 + rand() * 8;
    const sh = 24 + rand() * 140;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(180,205,240,0.035)';
    ctx.fillRect(sx, sy, sw, sh);
  }

  const cols = style === 'glass' ? 8 : 6;
  const rows = style === 'glass' ? 14 : 11;
  const cellW = w / cols;
  const cellH = h / rows;

  for (let r = 0; r < rows; r++) {
    const y0 = r * cellH;
    const slabH = style === 'glass' ? cellH * 0.22 : cellH * 0.30;
    const slabGrad = ctx.createLinearGradient(0, y0, 0, y0 + slabH);
    slabGrad.addColorStop(0, 'rgba(255,255,255,0.06)');
    slabGrad.addColorStop(0.25, 'rgba(0,0,0,0.08)');
    slabGrad.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = slabGrad;
    ctx.fillRect(0, y0, w, slabH);

    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, y0, w, 3);
    bCtx.fillStyle = '#707070';
    bCtx.fillRect(0, y0, w, 4);
  }

  for (let c = 0; c <= cols; c++) {
    const x0 = c * cellW;
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(x0 - 4, 0, 8, h);
    bCtx.fillStyle = '#ffffff';
    bCtx.fillRect(x0 - 5, 0, 10, h);
  }

  const warmTones = [
    [255, 224, 178],
    [255, 206, 146],
    [255, 236, 205],
  ];
  const officeTones = [
    [224, 240, 255],
    [206, 230, 255],
    [244, 248, 255],
    [255, 238, 210],
  ];

  const padX = style === 'glass' ? 8 : 16;
  const topSlab = style === 'glass' ? cellH * 0.22 : cellH * 0.30;
  const botPad = style === 'glass' ? 5 : 8;

  for (let r = 0; r < rows; r++) {
    const isLowerFloor = r >= rows - 2;
    const floorActive = isLowerFloor ? 0.72 : rand() < 0.55 ? 0.48 : 0.14;
    const floorIsWarm = style === 'warm' ? rand() < 0.7 : rand() < 0.32;

    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + padX;
      const wy = r * cellH + topSlab;
      const ww = cellW - padX * 2;
      const wh = cellH - topSlab - botPad;

      // 窓のくぼみ（バンプを暗く・ラフネスを鏡面寄りに）
      bCtx.fillStyle = '#242424';
      bCtx.fillRect(wx, wy, ww, wh);
      rCtx.fillStyle = '#1d1d1d';
      rCtx.fillRect(wx, wy, ww, wh);

      ctx.fillStyle = '#070b13';
      ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

      // 消灯ガラスの夜空＆街灯の反射グラデーション
      const glassGrad = ctx.createLinearGradient(wx, wy, wx + ww * 0.3, wy + wh);
      glassGrad.addColorStop(0, '#182740');
      glassGrad.addColorStop(0.42, '#0b1322');
      glassGrad.addColorStop(0.82, '#070b14');
      glassGrad.addColorStop(1, '#121d30');
      ctx.fillStyle = glassGrad;
      ctx.fillRect(wx, wy, ww, wh);

      if (rand() < floorActive) {
        const palette = floorIsWarm ? warmTones : officeTones;
        const [cr, cg, cb] = palette[Math.floor(rand() * palette.length)];
        const brightness = isLowerFloor ? 0.65 + rand() * 0.35 : 0.25 + rand() * 0.65;

        // 室内の天井→床への光量グラデーション
        const roomGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        roomGrad.addColorStop(0.0, `rgba(${cr},${cg},${cb},${(brightness * 0.95).toFixed(3)})`);
        roomGrad.addColorStop(0.28, `rgba(${cr},${cg},${cb},${(brightness * 0.72).toFixed(3)})`);
        roomGrad.addColorStop(0.75, `rgba(${Math.round(cr * 0.65)},${Math.round(cg * 0.65)},${Math.round(cb * 0.72)},${(brightness * 0.42).toFixed(3)})`);
        roomGrad.addColorStop(1.0, `rgba(${Math.round(cr * 0.35)},${Math.round(cg * 0.35)},${Math.round(cb * 0.42)},${(brightness * 0.26).toFixed(3)})`);

        ctx.fillStyle = roomGrad;
        ctx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        emCtx.fillStyle = roomGrad;
        emCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);

        // 天井蛍光灯ライン
        const tubeY = wy + wh * 0.12;
        const tubeH = Math.max(2, wh * 0.065);
        const tubeAlpha = Math.min(1, brightness * 1.15);
        emCtx.fillStyle = `rgba(255,255,255,${tubeAlpha.toFixed(2)})`;
        emCtx.fillRect(wx + ww * 0.14, tubeY, ww * 0.72, tubeH);

        // ブラインド・室内シルエット
        const detailRoll = rand();
        if (detailRoll < 0.42) {
          const blindH = wh * (0.22 + rand() * 0.45);
          emCtx.fillStyle = 'rgba(0,0,0,0.58)';
          emCtx.fillRect(wx + 2, wy + 2, ww - 4, blindH);
          emCtx.fillStyle = 'rgba(0,0,0,0.32)';
          for (let by = wy + 4; by < wy + blindH; by += 5) {
            emCtx.fillRect(wx + 2, by, ww - 4, 2);
          }
        } else if (detailRoll < 0.72) {
          const silH = wh * (0.25 + rand() * 0.28);
          const silW = ww * (0.3 + rand() * 0.4);
          const silX = wx + rand() * (ww - silW);
          emCtx.fillStyle = 'rgba(0,0,0,0.48)';
          emCtx.fillRect(silX, wy + wh - silH, silW, silH);
        }
      }

      // 窓ガラスの縦中桟（サッシ分割）
      const panes = style === 'glass' ? 2 : 3;
      ctx.fillStyle = '#0c111b';
      emCtx.fillStyle = '#000000';
      bCtx.fillStyle = '#909090';
      for (let p = 1; p < panes; p++) {
        const mx = wx + (ww * p) / panes;
        ctx.fillRect(mx - 1.5, wy, 3, wh);
        emCtx.fillRect(mx - 1.5, wy, 3, wh);
        bCtx.fillRect(mx - 1.5, wy, 3, wh);
      }

      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(wx, wy, ww, 4);
    }
  }

  const makeTex = (canvas, isColor = true) => {
    const t = new THREE.CanvasTexture(canvas);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  };

  return {
    map: makeTex(mapCanvas, true),
    emissiveMap: makeTex(emCanvas, true),
    roughnessMap: makeTex(roughCanvas, false),
    bumpMap: makeTex(bumpCanvas, false),
  };
}

/**
 * 渋谷・新宿風の日本語ネオン看板／袖看板テクスチャ
 */
export function createJapaneseSignTexture({
  text,
  subText = '',
  bg = '#0c1220',
  fg = '#ffffff',
  border = '#4de8ff',
  vertical = true,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = vertical ? 192 : 512;
  canvas.height = vertical ? 640 : 192;
  const ctx = canvas.getContext('2d');

  // 背景
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 内側グラデーション
  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, 'rgba(255,255,255,0.10)');
  grad.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // ネオン枠
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.shadowColor = border;
  ctx.shadowBlur = 18;
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

  // テキスト描画
  ctx.fillStyle = fg;
  ctx.shadowColor = fg;
  ctx.shadowBlur = 12;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (vertical) {
    const chars = [...text];
    const fontSize = Math.min(72, Math.floor((canvas.height - 110) / Math.max(chars.length, 1)));
    ctx.font = `700 ${fontSize}px "Noto Sans JP", "Yu Gothic", sans-serif`;
    const totalH = chars.length * (fontSize * 1.12);
    let y = (canvas.height - totalH) * 0.5 + fontSize * 0.55;
    for (const ch of chars) {
      ctx.fillText(ch, canvas.width * 0.5, y);
      y += fontSize * 1.12;
    }
    if (subText) {
      ctx.shadowBlur = 6;
      ctx.font = '600 22px "Space Grotesk", sans-serif';
      ctx.fillStyle = border;
      ctx.fillText(subText, canvas.width * 0.5, canvas.height - 36);
    }
  } else {
    ctx.font = '700 66px "Noto Sans JP", "Space Grotesk", sans-serif';
    ctx.fillText(text, canvas.width * 0.5, subText ? canvas.height * 0.42 : canvas.height * 0.52);
    if (subText) {
      ctx.shadowBlur = 6;
      ctx.font = '600 26px "Space Grotesk", "Noto Sans JP", sans-serif';
      ctx.fillStyle = border;
      ctx.fillText(subText, canvas.width * 0.5, canvas.height * 0.76);
    }
  }

  // うっすらLED走査線
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  for (let y = 0; y < canvas.height; y += 6) {
    ctx.fillRect(0, y, canvas.width, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 交差点角の大型LEDビジョン風テクスチャ
 */
export function createBillboardTexture({ title, subtitle, accentA, accentB }) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, '#071022');
  grad.addColorStop(0.55, accentA);
  grad.addColorStop(1, '#090e1c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 幾何学グラフィック
  ctx.strokeStyle = accentB;
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.arc(410, 120, 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(410, 120, 130, 0.3, Math.PI * 1.4);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // 見出し
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = accentB;
  ctx.shadowBlur = 16;
  ctx.font = '700 54px "Space Grotesk", "Noto Sans JP", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 34, 150);

  ctx.shadowBlur = 6;
  ctx.fillStyle = accentB;
  ctx.font = '600 24px "Noto Sans JP", sans-serif';
  ctx.fillText(subtitle, 36, 206);

  // 下部ティッカーバー
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 268, canvas.width, 52);
  ctx.fillStyle = '#e8f7ff';
  ctx.font = '500 18px "Space Grotesk", sans-serif';
  ctx.fillText('LIVE // TOKYO NIGHT FORECAST : RAIN 90% // 14°C', 28, 300);

  // LED ドット感
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < canvas.height; y += 4) {
    ctx.fillRect(0, y, canvas.width, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 柔らかい光のにじみスプライト（街灯・信号・ヘッドライト用）
 */
export function createGlowSpriteTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.18)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
