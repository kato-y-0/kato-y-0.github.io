import * as THREE from 'three';
import {
  createBuildingFacadeTextures,
  createJapaneseSignTexture,
  createBillboardTexture,
  createGlowSpriteTexture,
} from './textures.js';

/**
 * 現代日本の夜の開けた交差点（渋谷・新宿風）を構築
 * 画面中央の視界・空は開けたまま、左右と遠景にリアリティある街並みを配置
 */
export function createJapanStreet() {
  const group = new THREE.Group();
  const glowTex = createGlowSpriteTexture();

  // 1. 湿った東京の夜空ドーム（都市スカイグロウ）
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(0x040711) },
      uMidColor: { value: new THREE.Color(0x0b152a) },
      uHorizonColor: { value: new THREE.Color(0x1b2844) },
      uGlowColor: { value: new THREE.Color(0x283358) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGlowColor;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
        col = mix(col, uTopColor, smoothstep(0.20, 0.72, h));
        // 大通り奥（-Z方向）にわずかな都市の霧グロー
        float cityDir = pow(max(0.0, -vWorldDir.z), 2.5) * exp(-h * 5.0);
        col += uGlowColor * cityDir * 0.65;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(220, 24, 16), skyMat);
  group.add(skyDome);

  // 2. フォトリアル寄りビル外壁マテリアル（Albedo + Emissive + Roughness + Bump）
  const facadeTexSets = [
    createBuildingFacadeTextures(11, 'office'),
    createBuildingFacadeTextures(27, 'glass'),
    createBuildingFacadeTextures(43, 'warm'),
    createBuildingFacadeTextures(79, 'modern'),
    createBuildingFacadeTextures(105, 'glass'),
  ];

  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x111724,
    roughness: 0.62,
    metalness: 0.24,
  });
  const trimMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1d2534,
    roughness: 0.34,
    metalness: 0.72,
  });

  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a44 });
  const beacons = [];

  function makeBuildingFacadeMaterial(idx, repeatX, repeatY) {
    const base = facadeTexSets[idx % facadeTexSets.length];
    const cloneRepeat = (tex) => {
      const c = tex.clone();
      c.repeat.set(repeatX, repeatY);
      c.needsUpdate = true;
      return c;
    };
    return new THREE.MeshStandardMaterial({
      map: cloneRepeat(base.map),
      emissive: new THREE.Color(0xffffff),
      emissiveMap: cloneRepeat(base.emissiveMap),
      emissiveIntensity: 1.05,
      roughnessMap: cloneRepeat(base.roughnessMap),
      roughness: 0.85,
      metalness: 0.28,
      bumpMap: cloneRepeat(base.bumpMap),
      bumpScale: 0.14,
    });
  }

  function addBuilding({ x, z, w, h, d, matIdx = 0, hasBeacon = false, shopColor = null, setback = false }) {
    const repX = Math.max(1, Math.round(w / 10));
    const repZ = Math.max(1, Math.round(d / 10));
    const repY = Math.max(1, Math.round(h / 18));

    const sideMat = makeBuildingFacadeMaterial(matIdx, repZ, repY);
    const frontMat = makeBuildingFacadeMaterial(matIdx, repX, repY);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      [sideMat, sideMat, roofMat, roofMat, frontMat, frontMat]
    );
    body.position.set(x, h * 0.5, z);
    group.add(body);

    // 屋上パラペット
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.32, 0.62, d + 0.32), trimMetalMat);
    parapet.position.set(x, h + 0.31, z);
    group.add(parapet);

    // 中段の水平庇
    if (h >= 24) {
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.34, d + 0.45), trimMetalMat);
      ledge.position.set(x, Math.round(h * 0.48), z);
      group.add(ledge);
    }

    // セットバック上層
    let topY = h + 0.62;
    if (setback) {
      const upperH = Math.round(h * 0.22);
      const upperMat = makeBuildingFacadeMaterial(matIdx + 1, 1, 1);
      const upper = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.72, upperH, d * 0.72),
        [upperMat, upperMat, roofMat, roofMat, upperMat, upperMat]
      );
      upper.position.set(x, topY + upperH * 0.5, z);
      group.add(upper);
      topY += upperH;
    }

    // 屋上の機械室・室外機シルエット
    const pentW = w * 0.4;
    const pentD = d * 0.4;
    const pentH = Math.min(3.2, h * 0.07 + 1.0);
    const pent = new THREE.Mesh(new THREE.BoxGeometry(pentW, pentH, pentD), roofMat);
    pent.position.set(x + (w * 0.1), topY + pentH * 0.5, z);
    group.add(pent);

    const hvac = new THREE.Mesh(new THREE.BoxGeometry(w * 0.2, 1.3, d * 0.18), trimMetalMat);
    hvac.position.set(x - w * 0.22, topY + 0.65, z - d * 0.15);
    group.add(hvac);

    // 高層ビルの航空障害灯（赤色点滅）
    if (hasBeacon) {
      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.09, 4.2, 6),
        trimMetalMat
      );
      mast.position.set(x, topY + pentH + 2.1, z);
      group.add(mast);

      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), beaconMat);
      dot.position.set(x, topY + pentH + 4.3, z);
      group.add(dot);

      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xff2a44,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      spr.scale.set(2.4, 2.4, 1);
      spr.position.copy(dot.position);
      group.add(spr);
      beacons.push({ spr, phase: Math.random() * Math.PI * 2 });
    }

    // 1階店舗の庇と控えめな軒先ライン
    if (shopColor) {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(w + 0.55, 0.26, d + 0.55), trimMetalMat);
      canopy.position.set(x, 4.05, z);
      group.add(canopy);

      const stripMat = new THREE.MeshBasicMaterial({ color: shopColor });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.14, d + 0.18), stripMat);
      strip.position.set(x, 3.84, z);
      group.add(strip);
    }
  }

  // 交差点の左右〜大通り沿いの商業ビル群（中央 x = -14..+14 は広く開ける）
  const buildingLayout = [
    // 左側手前〜奥
    { x: -22.5, z: 4, w: 12, h: 24, d: 13, matIdx: 0, shopColor: 0x9de6ff },
    { x: -23.5, z: -26, w: 14, h: 36, d: 15, matIdx: 1, hasBeacon: true, shopColor: 0xffd59e, setback: true },
    { x: -22.5, z: -44, w: 12, h: 28, d: 14, matIdx: 2, shopColor: 0x84f5d6 },
    { x: -24.0, z: -64, w: 15, h: 44, d: 16, matIdx: 3, hasBeacon: true, setback: true },
    { x: -23.5, z: -86, w: 14, h: 38, d: 16, matIdx: 4 },
    { x: -38.0, z: -34, w: 14, h: 52, d: 18, matIdx: 1, hasBeacon: true, setback: true },
    { x: -40.0, z: -72, w: 16, h: 62, d: 18, matIdx: 0, hasBeacon: true },

    // 右側手前〜奥
    { x: 22.5, z: 4, w: 12, h: 22, d: 13, matIdx: 2, shopColor: 0xffc6e8 },
    { x: 23.5, z: -26, w: 14, h: 34, d: 15, matIdx: 0, hasBeacon: true, shopColor: 0xa6e3ff, setback: true },
    { x: 22.5, z: -44, w: 12, h: 30, d: 14, matIdx: 4, shopColor: 0xffe49e },
    { x: 24.0, z: -64, w: 15, h: 48, d: 16, matIdx: 1, hasBeacon: true, setback: true },
    { x: 23.5, z: -86, w: 14, h: 36, d: 16, matIdx: 3 },
    { x: 38.0, z: -32, w: 14, h: 56, d: 18, matIdx: 4, hasBeacon: true, setback: true },
    { x: 40.0, z: -76, w: 16, h: 64, d: 18, matIdx: 2, hasBeacon: true },

    // 遠景スカイライン（大通りのずっと奥・中央は低め〜少し左右に振って抜けを残す）
    { x: -16, z: -116, w: 14, h: 54, d: 14, matIdx: 1, hasBeacon: true },
    { x: 17, z: -118, w: 15, h: 58, d: 14, matIdx: 0, hasBeacon: true },
    { x: -34, z: -124, w: 18, h: 68, d: 16, matIdx: 3 },
    { x: 35, z: -122, w: 18, h: 66, d: 16, matIdx: 4 },
    { x: -5, z: -136, w: 10, h: 34, d: 12, matIdx: 2 },
    { x: 7, z: -140, w: 11, h: 38, d: 12, matIdx: 1 },
  ];
  buildingLayout.forEach(addBuilding);

  // 3. 日本の夜の街らしい袖看板・ネオンサイン
  const signDefs = [
    { x: -16.1, y: 12.0, z: -19.5, w: 1.5, h: 5.4, text: '珈琲喫茶', subText: '24H', bg: '#0b1826', fg: '#ffffff', border: '#4de8ff', rotY: 0.15 },
    { x: -16.2, y: 7.4, z: -23.0, w: 1.35, h: 4.4, text: 'ゲーム館', subText: 'B1-5F', bg: '#1e0b22', fg: '#ffe9fb', border: '#ff4fd8', rotY: 0.08 },
    { x: -16.0, y: 14.5, z: -38.5, w: 1.5, h: 5.2, text: '電子部品', subText: 'TECH', bg: '#0c1c18', fg: '#ecffcf', border: '#d4fa54', rotY: 0.0 },
    { x: -16.0, y: 9.2, z: -56.0, w: 1.6, h: 5.8, text: '渋谷駅前', subText: 'OPEN', bg: '#0a1428', fg: '#e5f6ff', border: '#55b8ff', rotY: 0.0 },

    { x: 16.1, y: 11.8, z: -19.2, w: 1.5, h: 5.4, text: 'カラオケ', subText: 'ALL NIGHT', bg: '#220a1c', fg: '#fff0f7', border: '#ff52a8', rotY: -0.15 },
    { x: 16.2, y: 7.2, z: -23.4, w: 1.35, h: 4.5, text: 'ラーメン', subText: '営業中', bg: '#221009', fg: '#fff4df', border: '#ff8a3d', rotY: -0.08 },
    { x: 16.0, y: 14.0, z: -39.0, w: 1.5, h: 5.2, text: '薬局２４', subText: 'DRUG', bg: '#081b22', fg: '#e4ffff', border: '#3df5d4', rotY: 0.0 },
    { x: 16.0, y: 9.6, z: -57.5, w: 1.6, h: 5.6, text: '書店喫茶', subText: 'BOOKS', bg: '#161028', fg: '#f3ebff', border: '#b482ff', rotY: 0.0 },

    // 手前左右の横看板（視界の端に日本の街の文脈を添える）
    { x: -16.1, y: 6.2, z: 2.0, w: 4.2, h: 1.35, text: '24H CAFE', subText: '深夜営業', bg: '#091522', fg: '#ffffff', border: '#4de8ff', vertical: false, rotY: Math.PI / 2 },
    { x: 16.1, y: 6.2, z: 2.0, w: 4.2, h: 1.35, text: 'ARCADE', subText: 'GAME & TECH', bg: '#1e0b22', fg: '#ffffff', border: '#ff4fd8', vertical: false, rotY: -Math.PI / 2 },
  ];

  const animatedSigns = [];
  for (const s of signDefs) {
    const tex = createJapaneseSignTexture({
      text: s.text,
      subText: s.subText,
      bg: s.bg,
      fg: s.fg,
      border: s.border,
      vertical: s.vertical !== false,
    });
    const signMat = new THREE.MeshBasicMaterial({
      map: tex,
      toneMapped: false,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x111520,
      roughness: 0.4,
      metalness: 0.7,
    });
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(s.w, s.h, 0.24),
      [frameMat, frameMat, frameMat, frameMat, signMat, signMat]
    );
    mesh.position.set(s.x, s.y, s.z);
    if (s.rotY) mesh.rotation.y = s.rotY;
    group.add(mesh);
    animatedSigns.push({ mat: signMat, phase: Math.random() * 10 });
  }

  // 4. 渋谷交差点風の大型角LEDビジョン（左右奥のコーナービル壁面）
  const billboards = [
    {
      x: -16.6, y: 17.8, z: -18.2, w: 8.6, h: 5.2, rotY: 0.28,
      title: 'SHIBUYA NIGHT', subtitle: 'RAINY INTERSECTION // LIVE',
      accentA: '#123e68', accentB: '#4de8ff',
    },
    {
      x: 16.6, y: 17.2, z: -18.2, w: 8.4, h: 5.0, rotY: -0.28,
      title: 'TOKYO 2026', subtitle: 'GAMES · AI · NEW TECH',
      accentA: '#4d1444', accentB: '#ff66d4',
    },
  ];
  for (const b of billboards) {
    const tex = createBillboardTexture(b);
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.h), mat);
    screen.position.set(b.x, b.y, b.z);
    screen.rotation.y = b.rotY;
    group.add(screen);
  }

  // 5. 街灯（日本の曲線アーム街灯 + 光暈スプライト）
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x262e3d,
    roughness: 0.35,
    metalness: 0.75,
  });
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xfff2dc, toneMapped: false });

  const lampPositions = [
    { x: -12.4, z: 5.5, dir: 1 },
    { x: 12.4, z: 5.5, dir: -1 },
    { x: -12.4, z: -22.0, dir: 1 },
    { x: 12.4, z: -22.0, dir: -1 },
    { x: -12.4, z: -48.0, dir: 1 },
    { x: 12.4, z: -48.0, dir: -1 },
    { x: -12.4, z: -76.0, dir: 1 },
    { x: 12.4, z: -76.0, dir: -1 },
  ];

  for (const lp of lampPositions) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 7.6, 8), poleMat);
    pole.position.set(lp.x, 3.8, lp.z);
    group.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.1), poleMat);
    arm.position.set(lp.x + lp.dir * 1.0, 7.55, lp.z);
    group.add(arm);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 0.28), lampHeadMat);
    head.position.set(lp.x + lp.dir * 1.85, 7.45, lp.z);
    group.add(head);

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffe9c2,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    halo.scale.set(4.5, 4.5, 1);
    halo.position.set(lp.x + lp.dir * 1.85, 7.35, lp.z);
    group.add(halo);
  }

  // 6. 日本の横型信号機（交差点の左右に配置・青／赤がゆっくり切り替わる）
  const signalHeads = [];
  function addTrafficLight(x, z, armDir) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 6.2, 8), poleMat);
    pole.position.set(x, 3.1, z);
    group.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.11, 0.11), poleMat);
    arm.position.set(x + armDir * 1.7, 5.7, z);
    group.add(arm);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.52, 0.36), poleMat);
    housing.position.set(x + armDir * 2.5, 5.7, z);
    group.add(housing);

    const greenMat = new THREE.MeshBasicMaterial({ color: 0x1ef5a6, toneMapped: false });
    const redMat = new THREE.MeshBasicMaterial({ color: 0xff2b4a, toneMapped: false });

    const greenLens = new THREE.Mesh(new THREE.CircleGeometry(0.15, 12), greenMat);
    greenLens.position.set(x + armDir * 2.5 - 0.44, 5.7, z + 0.19);
    group.add(greenLens);

    const redLens = new THREE.Mesh(new THREE.CircleGeometry(0.15, 12), redMat);
    redLens.position.set(x + armDir * 2.5 + 0.44, 5.7, z + 0.19);
    group.add(redLens);

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x1ef5a6,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    glow.scale.set(2.8, 2.8, 1);
    glow.position.set(x + armDir * 2.5 - 0.44, 5.7, z + 0.25);
    group.add(glow);

    signalHeads.push({ greenMat, redMat, glow, baseX: x + armDir * 2.5, y: 5.7, z: z + 0.25 });
  }
  addTrafficLight(-12.2, -16.8, 1);
  addTrafficLight(12.2, -16.8, -1);

  // 7. 交差点角のガードレール（日本らしい白い金属パイプ）
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x9aa6b8,
    roughness: 0.35,
    metalness: 0.65,
  });
  function addGuardrail(x, z, len, rotY = 0) {
    const g = new THREE.Group();
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.08), railMat);
    topBar.position.y = 0.82;
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.06), railMat);
    midBar.position.y = 0.46;
    g.add(topBar, midBar);
    const posts = Math.max(2, Math.floor(len / 1.8));
    for (let i = 0; i <= posts; i++) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 6), railMat);
      p.position.set(-len / 2 + (len * i) / posts, 0.42, 0);
      g.add(p);
    }
    g.position.set(x, 0.24, z);
    g.rotation.y = rotY;
    group.add(g);
  }
  addGuardrail(-12.3, 9.5, 8.0, Math.PI / 2);
  addGuardrail(12.3, 9.5, 8.0, Math.PI / 2);
  addGuardrail(-12.3, -29.0, 9.0, Math.PI / 2);
  addGuardrail(12.3, -29.0, 9.0, Math.PI / 2);

  // 8. シーン照明（控えめな環境光 + 都市のシアン／マゼンタ／暖色の補助光）
  const hemi = new THREE.HemisphereLight(0x45608c, 0x0e1320, 0.95);
  group.add(hemi);

  const cyanLight = new THREE.PointLight(0x4de8ff, 48, 60, 1.6);
  cyanLight.position.set(-14, 11, -14);
  group.add(cyanLight);

  const magentaLight = new THREE.PointLight(0xff4fd8, 42, 60, 1.6);
  magentaLight.position.set(14, 11, -14);
  group.add(magentaLight);

  const warmLight = new THREE.PointLight(0xffd29e, 34, 52, 1.6);
  warmLight.position.set(0, 9, -2);
  group.add(warmLight);

  return {
    group,
    update(time) {
      // 航空障害灯のゆっくりした点滅
      for (const b of beacons) {
        const pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(time * 2.1 + b.phase), 3);
        b.spr.material.opacity = pulse;
      }

      // 信号機のサイクル（18秒周期で青⇔赤）
      const isGreen = (time % 18) < 11;
      for (const s of signalHeads) {
        s.greenMat.color.setHex(isGreen ? 0x1ef5a6 : 0x07261c);
        s.redMat.color.setHex(isGreen ? 0x2b080e : 0xff2b4a);
        s.glow.material.color.setHex(isGreen ? 0x1ef5a6 : 0xff2b4a);
        s.glow.position.x = isGreen ? s.baseX - 0.44 : s.baseX + 0.44;
      }
    },
  };
}
