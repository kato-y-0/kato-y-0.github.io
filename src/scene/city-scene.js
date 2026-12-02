import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createWetRoad } from './wet-road.js';
import { createJapanStreet } from './japan-street.js';
import { createRainSystem } from './rain-system.js';

/**
 * 雨の現代日本の夜の街シーン（Three.js + Bloom + リアルタイム濡れ路面反射）
 */
export function createCityScene(canvas, { onParallax } = {}) {
  const isMobile = window.matchMedia('(max-width: 760px)').matches;
  const quality = isMobile ? 0.72 : 1.0;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobile,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const fogColor = 0x070d1b;
  const fogDensity = 0.0145;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(fogColor);
  scene.fog = new THREE.FogExp2(fogColor, fogDensity);

  const camera = new THREE.PerspectiveCamera(
    isMobile ? 60 : 50,
    window.innerWidth / window.innerHeight,
    0.2,
    280
  );
  const baseCamPos = new THREE.Vector3(0, 0.88, 13.8);
  const baseLookAt = new THREE.Vector3(0, 8.6, -36);
  camera.position.copy(baseCamPos);
  camera.lookAt(baseLookAt);

  // シーン要素構築
  const street = createJapanStreet();
  scene.add(street.group);

  const wetRoad = createWetRoad({
    width: 96,
    length: 190,
    fogColor,
    fogDensity,
    quality,
  });
  scene.add(wetRoad.group);

  const rain = createRainSystem({
    count: isMobile ? 1500 : 2800,
    areaWidth: 56,
    areaHeight: 36,
    areaDepth: 84,
  });
  scene.add(rain.mesh);

  // ポストプロセス（UnrealBloomPass + OutputPass）
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.58, // strength
    0.52, // radius
    0.72  // threshold
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  // 状態管理
  let motionEnabled = true;
  let sectionFocus = null;
  let rafId = null;
  let elapsed = 0;
  let lastNow = performance.now();

  const pointerTarget = { x: 0, y: 0 };
  const pointerSmooth = { x: 0, y: 0 };
  const focusOffset = { x: 0, y: 0, z: 0 };
  const focusTarget = { x: 0, y: 0, z: 0 };

  const sectionCameraBias = {
    about: { x: -1.1, y: 0.25, z: -2.4 },
    games: { x: 0.0, y: -0.1, z: -2.8 },
    wishlist: { x: 1.1, y: 0.3, z: -2.4 },
  };

  function handlePointerMove(e) {
    if (!motionEnabled) return;
    pointerTarget.x = (e.clientX / window.innerWidth - 0.5) * 2;
    pointerTarget.y = (e.clientY / window.innerHeight - 0.5) * 2;
  }

  function handlePointerLeave() {
    pointerTarget.x = 0;
    pointerTarget.y = 0;
  }

  function handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const mobile = w <= 760;
    camera.fov = mobile ? 60 : 50;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75));
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
    wetRoad.resize(w, h, mobile ? 0.72 : 1.0);
    if (!motionEnabled) renderFrame();
  }

  function renderFrame() {
    composer.render();
  }

  function tick(now) {
    rafId = requestAnimationFrame(tick);
    if (document.hidden) {
      lastNow = now;
      return;
    }

    const dt = Math.min((now - lastNow) / 1000, 0.05);
    lastNow = now;
    elapsed += dt;

    // ポインター追従とセクションフォーカス補間
    const lerpSpeed = 1 - Math.exp(-dt * 4.5);
    pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * lerpSpeed;
    pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * lerpSpeed;

    focusOffset.x += (focusTarget.x - focusOffset.x) * lerpSpeed;
    focusOffset.y += (focusTarget.y - focusOffset.y) * lerpSpeed;
    focusOffset.z += (focusTarget.z - focusOffset.z) * lerpSpeed;

    // 微細な手持ちカメラ風の呼吸感
    const swayX = Math.sin(elapsed * 0.42) * 0.22;
    const swayY = Math.cos(elapsed * 0.58) * 0.09;

    camera.position.set(
      baseCamPos.x + pointerSmooth.x * 1.1 + swayX + focusOffset.x,
      Math.max(0.45, baseCamPos.y - pointerSmooth.y * 0.22 + swayY * 0.7 + focusOffset.y),
      baseCamPos.z + focusOffset.z
    );
    camera.lookAt(
      baseLookAt.x + pointerSmooth.x * 2.1 + focusOffset.x * 0.6,
      baseLookAt.y - pointerSmooth.y * 1.2 + focusOffset.y * 0.5,
      baseLookAt.z
    );

    if (onParallax) {
      onParallax(pointerSmooth.x, pointerSmooth.y);
    }

    street.update(elapsed, dt);
    wetRoad.update(elapsed);
    rain.update(elapsed);

    renderFrame();
  }

  function start() {
    if (rafId !== null) return;
    lastNow = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      stop();
    } else if (motionEnabled) {
      start();
    }
  }

  window.addEventListener('pointermove', handlePointerMove, { passive: true });
  window.addEventListener('pointerleave', handlePointerLeave, { passive: true });
  window.addEventListener('resize', handleResize);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  // 初期フレーム描画
  wetRoad.update(0.4);
  rain.update(0.4);
  renderFrame();
  start();

  return {
    setMotionEnabled(enabled) {
      motionEnabled = Boolean(enabled);
      if (motionEnabled) {
        start();
      } else {
        stop();
        pointerTarget.x = 0;
        pointerTarget.y = 0;
        pointerSmooth.x = 0;
        pointerSmooth.y = 0;
        camera.position.copy(baseCamPos);
        camera.lookAt(baseLookAt);
        if (onParallax) onParallax(0, 0);
        renderFrame();
      }
    },
    setSectionFocus(id) {
      sectionFocus = id;
      const bias = id && sectionCameraBias[id] ? sectionCameraBias[id] : { x: 0, y: 0, z: 0 };
      focusTarget.x = bias.x;
      focusTarget.y = bias.y;
      focusTarget.z = bias.z;
      if (!motionEnabled) {
        camera.position.set(baseCamPos.x + bias.x, baseCamPos.y + bias.y, baseCamPos.z + bias.z);
        camera.lookAt(baseLookAt.x + bias.x * 0.6, baseLookAt.y + bias.y * 0.4, baseLookAt.z);
        renderFrame();
      }
    },
    dispose() {
      stop();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      rain.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}
