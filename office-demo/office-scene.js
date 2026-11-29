"use strict";

(() => {
  const desks = [
    { id: "all", name: "主担当", x: -2.84, z: -3.80, image: "lead", accent: "#81937d" },
    { id: "decision", name: "判断", x: 2.91, z: -3.80, image: "decision", accent: "#ae785b" },
    { id: "work", name: "作業", x: -2.84, z: .60, image: "work", accent: "#627c85" },
    { id: "verification", name: "検証", x: 2.91, z: .60, image: "verification", accent: "#8a7689" },
  ];
  const plan = typeof module !== "undefined" ? require("./office-floor-plan") : globalThis.officeFloorPlan;
  const { entry } = plan;
  const playerRadius = .19;
  const obstacles = [
    ...plan.partitionBounds, ...plan.furniture,
    ...desks.flatMap(({ x, z }) => [
      [x - 1.29, x + 1.29, z - .54, z + .54],
      [x + .20, x + 1.01, z + .46, z + 1.42],
    ]),
  ];

  function isFree(x, z) {
    if (!plan.withinFloor(x, z, playerRadius)) return false;
    return !obstacles.some(([minX, maxX, minZ, maxZ]) => {
      const dx = x - Math.max(minX, Math.min(x, maxX));
      const dz = z - Math.max(minZ, Math.min(z, maxZ));
      return dx * dx + dz * dz < playerRadius * playerRadius;
    });
  }

  function move(position, dx, dz, isBlocked) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .10));
    const xStep = dx / steps;
    const zStep = dz / steps;
    for (let step = 0; step < steps; step++) {
      if (isFree(position.x + xStep, position.z) && !isBlocked?.(position.x + xStep, position.z, position)) position.x += xStep;
      if (isFree(position.x, position.z + zStep) && !isBlocked?.(position.x, position.z + zStep, position)) position.z += zStep;
    }
  }

  function nearby(position) {
    let closest = null;
    let gap = 1.84;
    for (const desk of desks) {
      const distance = Math.hypot(desk.x - position.x, desk.z - position.z);
      if (distance < gap) {
        closest = desk;
        gap = distance;
      }
    }
    return closest;
  }

  function createWalkOffice({ canvas, focusDesk, onUnavailable, onMovement, onMotionChange, sensitivity = { drag: 1, arrows: 1 } }) {
    const T = globalThis.THREE;
    if (!T || !globalThis.buildOfficeArchitecture || !globalThis.createOfficeAvatar || !globalThis.createOfficeMotion) return null;
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    } catch {
      return null;
    }
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(53, 1, .072, 84);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const prompt = document.getElementById("office-near");
    const ray = new T.Raycaster();
    const cursor = new T.Vector2();
    const keys = new Set();
    const touch = new Set();
    const position = { x: entry.x, z: entry.z };
    const movementKeys = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]);
    let overview = true;
    let yaw = entry.yaw;
    let pitch = entry.pitch;
    let shade = false;
    let drag = null;
    let ready = true;
    let dirty = true;
    let previous = null;
    let currentHint = "";
    let lastRender = -Infinity;
    let lastAnimationWasEnabled = false;
    let motionEnabledByUser = true;
    const animationEnabled = () => motionEnabledByUser && !reduced.matches;
    const invalidate = () => { dirty = true; };
    const studio = globalThis.buildOfficeArchitecture(T, renderer, scene, desks, invalidate, plan);
    const motion = globalThis.createOfficeMotion(studio.avatars, isFree);

    function setPose() {
      camera.position.set(position.x, overview ? 2.38 : 1.65, position.z);
      camera.rotation.set(pitch, yaw, 0, "YXZ");
      canvas.dataset.x = position.x.toFixed(2);
      canvas.dataset.z = position.z.toFixed(2);
    }

    function clear() {
      keys.clear();
      touch.clear();
      if (drag && canvas.hasPointerCapture(drag.pointer)) canvas.releasePointerCapture(drag.pointer);
      drag = null;
      canvas.classList.remove("is-dragging");
    }

    function startWalk() {
      if (!overview) return;
      overview = false;
      onMovement?.();
      invalidate();
    }

    function reset() {
      clear();
      position.x = entry.x;
      position.z = entry.z;
      yaw = entry.yaw;
      pitch = entry.pitch;
      overview = true;
      invalidate();
    }

    function look(x, y, gain) {
      yaw -= x * .0038 * gain;
      pitch = Math.max(-1.13, Math.min(.84, pitch - y * .0038 * gain));
      invalidate();
    }

    function hitScreen(event) {
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return null;
      cursor.set((event.clientX - bounds.left) / bounds.width * 2 - 1, 1 - (event.clientY - bounds.top) / bounds.height * 2);
      ray.setFromCamera(cursor, camera);
      return ray.intersectObjects(studio.pickTargets, false)[0]?.object.userData.desk ?? null;
    }

    function resize() {
      if (!ready || !canvas.clientWidth || !canvas.clientHeight) return;
      const { clientWidth: width, clientHeight: height } = canvas;
      camera.aspect = width / height;
      camera.fov = width < height ? 63 : 53;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, width * height > 1350000 ? 1.18 : 1.5));
      renderer.setSize(width, height, false);
      invalidate();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    canvas.addEventListener("keydown", event => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
      if (event.code === "KeyE") {
        event.preventDefault();
        if (event.repeat) return;
        const desk = nearby(position);
        if (desk) focusDesk(desk.id);
      } else if (movementKeys.has(event.code)) {
        event.preventDefault();
        keys.add(event.code);
      }
    });
    window.addEventListener("keyup", event => keys.delete(event.code));
    canvas.addEventListener("blur", clear);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", () => { if (document.hidden) clear(); });
    function syncMotion() {
      onMotionChange?.(animationEnabled(), reduced.matches);
      invalidate();
    }
    reduced.addEventListener("change", syncMotion);

    canvas.addEventListener("pointerdown", event => {
      if (event.button !== 0 || drag) return;
      canvas.focus({ preventScroll: true });
      drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, distance: 0 };
      if (event.isTrusted) canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", event => {
      if (!drag) {
        canvas.classList.toggle("over-screen", !!hitScreen(event));
        return;
      }
      if (drag.pointer !== event.pointerId) return;
      const x = event.clientX - drag.x;
      const y = event.clientY - drag.y;
      drag.distance += Math.hypot(x, y);
      if (drag.distance >= 4) {
        canvas.classList.add("is-dragging");
        look(-x, -y, sensitivity.drag);
      }
      drag.x = event.clientX;
      drag.y = event.clientY;
    });
    function endDrag(event) {
      if (drag?.pointer !== event.pointerId) return null;
      const ended = drag;
      drag = null;
      canvas.classList.remove("is-dragging");
      return ended;
    }
    canvas.addEventListener("pointerup", event => {
      const ended = endDrag(event);
      if (!ended || ended.distance >= 4) return;
      const desk = hitScreen(event);
      if (desk) focusDesk(desk);
    });
    canvas.addEventListener("pointercancel", endDrag);
    canvas.addEventListener("lostpointercapture", endDrag);

    for (const button of document.querySelectorAll("[data-office-move]")) {
      const key = button.dataset.officeMove;
      button.addEventListener("pointerdown", event => {
        if (event.isTrusted) button.setPointerCapture(event.pointerId);
        touch.add(key);
      });
      for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
        button.addEventListener(event, () => touch.delete(key));
      }
      button.addEventListener("click", event => {
        if (event.detail !== 0) return;
        startWalk();
        step(Number(key === "KeyW") - Number(key === "KeyS"), Number(key === "KeyD") - Number(key === "KeyA"), .25);
      });
    }

    function step(forward, side, distance) {
      move(position, (-Math.sin(yaw) * forward + Math.cos(yaw) * side) * distance,
        (-Math.cos(yaw) * forward - Math.sin(yaw) * side) * distance, motion.blocks);
      invalidate();
    }

    function frame(now) {
      const dt = Math.min(.052, previous === null ? 0 : (now - previous) / 1000);
      previous = now;
      const has = key => Number(keys.has(key) || touch.has(key));
      const turn = has("ArrowRight") - has("ArrowLeft");
      const tilt = has("ArrowDown") - has("ArrowUp");
      if (turn || tilt) look(turn * 460 * dt, tilt * 390 * dt, sensitivity.arrows);
      const forward = has("KeyW") - has("KeyS");
      const side = has("KeyD") - has("KeyA");
      if (forward || side) {
        startWalk();
        step(forward, side, 2.46 * dt / (forward && side ? Math.SQRT2 : 1));
      }
      const idle = animationEnabled() && !document.hidden;
      if (idle && lastAnimationWasEnabled) motion.update(dt, position);
      lastAnimationWasEnabled = idle;
      if (!dirty && (!idle || now - lastRender < 32)) return;
      lastRender = now;
      setPose();
      const station = nearby(position);
      const hint = station ? station.name + "の机 · Eでノートを開く" : "";
      if (hint !== currentHint) {
        currentHint = hint;
        prompt.textContent = hint;
        prompt.hidden = !hint;
      }
      studio.updateReflections();
      renderer.render(scene, camera);
      dirty = false;
    }

    canvas.addEventListener("webglcontextlost", () => {
      ready = false;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      clear();
      onUnavailable();
    }, { once: true });
    resize();
    frame(performance.now());
    syncMotion();
    renderer.setAnimationLoop(frame);
    return {
      clear, reset,
      toggleMotion() {
        if (reduced.matches) return;
        motionEnabledByUser = !motionEnabledByUser;
        syncMotion();
      },
      walk() {
        startWalk();
        canvas.focus({ preventScroll: true });
      },
      toggleLight() {
        shade = !shade;
        studio.setLighting(shade);
        return shade;
      },
    };
  }

  if (typeof module !== "undefined") module.exports = { isFree, move, nearby, desks, entry };
  globalThis.createWalkOffice = createWalkOffice;
})();
