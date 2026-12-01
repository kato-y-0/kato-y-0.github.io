import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

/**
 * 濡れたアスファルト路面（リアルタイム平面反射 + 水たまり + 雨粒波紋 + 横断歩道）
 */
export function createWetRoad({ width = 90, length = 180, fogColor = 0x070c18, fogDensity = 0.0145, quality = 1.0 } = {}) {
  const group = new THREE.Group();

  const customShader = {
    name: 'WetJapaneseRoadShader',
    uniforms: {
      color: { value: null },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(fogColor) },
      uFogDensity: { value: fogDensity },
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      void main() {
        vUv = textureMatrix * vec4(position, 1.0);
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        vec4 mvPosition = viewMatrix * worldPosition;
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec4 vUv;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      // 複数セルの同心円波紋（雨粒が水たまりに落ちる表現）
      vec2 rainRipples(vec2 xz, float time) {
        vec2 grad = vec2(0.0);
        for (int layer = 0; layer < 2; layer++) {
          float scale = layer == 0 ? 0.85 : 1.55;
          vec2 p = xz * scale + vec2(float(layer) * 17.3, float(layer) * 9.1);
          vec2 cell = floor(p);
          vec2 local = fract(p) - 0.5;

          float rnd = hash21(cell);
          float phase = fract(time * (0.75 + rnd * 0.65) + rnd * 6.2831);
          vec2 center = (vec2(hash21(cell + 1.7), hash21(cell + 3.1)) - 0.5) * 0.52;
          vec2 d = local - center;
          float dist = length(d);

          float radius = phase * 0.48;
          float ring = exp(-abs(dist - radius) * 28.0) * sin((dist - radius) * 52.0);
          float fade = (1.0 - phase) * smoothstep(0.0, 0.08, phase);
          grad += normalize(d + 0.0001) * ring * fade * (layer == 0 ? 1.0 : 0.65);
        }
        return grad;
      }

      void main() {
        vec2 xz = vWorldPos.xz;

        // アスファルト粒子と水たまりマスク
        float grain = noise(xz * 8.5) * 0.6 + noise(xz * 24.0) * 0.4;
        float puddleNoise = fbm(xz * 0.14 + vec2(3.1, -2.4));
        float puddle = smoothstep(0.43, 0.64, puddleNoise);

        // 雨粒波紋による反射歪み
        vec2 ripple = rainRipples(xz, uTime);
        float microRough = (grain - 0.5) * mix(0.022, 0.004, puddle);
        vec2 distort = ripple * mix(0.005, 0.024, puddle) + vec2(microRough, microRough * 1.4);

        vec2 projUv = vUv.xy / max(vUv.w, 0.0001);
        vec2 reflUv = clamp(projUv + distort, vec2(0.002), vec2(0.998));

        // わずかな縦ブラー（濡れ路面の縦長反射感）
        vec3 refl = texture2D(tDiffuse, reflUv).rgb * 0.52;
        refl += texture2D(tDiffuse, clamp(reflUv + vec2(0.0, 0.006), vec2(0.002), vec2(0.998))).rgb * 0.24;
        refl += texture2D(tDiffuse, clamp(reflUv - vec2(0.0, 0.006), vec2(0.002), vec2(0.998))).rgb * 0.24;

        // フレネル（視線が浅いほど鏡面反射が強い）
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 3.0);
        float reflStrength = mix(0.28, 0.92, puddle) * mix(0.45, 1.18, fresnel);

        // ベースアスファルト色
        vec3 asphalt = vec3(0.024, 0.030, 0.044) * (0.75 + grain * 0.5);

        // 日本の交差点の路面標示（横断歩道・停止線・中央線）
        float wx = xz.x;
        float wz = xz.y;
        float roadMask = smoothstep(12.2, 11.8, abs(wx));
        float paint = 0.0;
        vec3 paintColor = vec3(0.68, 0.72, 0.78);

        // 手前の横断歩道（z = -2.5 .. +3.5）
        if (wz > -3.2 && wz < 3.6 && abs(wx) < 10.6) {
          float stripe = smoothstep(0.42, 0.48, fract(wx * 0.65));
          float endFade = smoothstep(-3.2, -2.9, wz) * smoothstep(3.6, 3.3, wz);
          paint = max(paint, stripe * endFade * 0.75);
        }
        // 奥の横断歩道（z = -22.5 .. -17.0）
        if (wz > -22.8 && wz < -17.2 && abs(wx) < 10.6) {
          float stripe = smoothstep(0.42, 0.48, fract(wx * 0.65));
          float endFade = smoothstep(-22.8, -22.4, wz) * smoothstep(-17.2, -17.6, wz);
          paint = max(paint, stripe * endFade * 0.7);
        }
        // 左右交差道路の横断歩道（x = ±12.8 .. ±17.2）
        if (abs(wx) > 12.6 && abs(wx) < 17.4 && wz > -16.2 && wz < -3.8) {
          float stripe = smoothstep(0.42, 0.48, fract(wz * 0.65));
          paint = max(paint, stripe * 0.65);
        }
        // 停止線
        float stopLine = smoothstep(0.28, 0.08, abs(wz - 5.2)) * smoothstep(10.5, 9.8, abs(wx)) * step(0.3, wx);
        paint = max(paint, stopLine * 0.7);

        // 縦大通りの中央オレンジ線（交差点外）
        float isAvenue = step(4.5, wz) + step(wz, -24.0);
        float centerLine = smoothstep(0.18, 0.06, abs(wx)) * min(isAvenue, 1.0);
        if (centerLine > 0.01) {
          paintColor = mix(paintColor, vec3(0.82, 0.52, 0.14), centerLine);
          paint = max(paint, centerLine * 0.72);
        }

        // 車線の白破線
        float laneLine = (smoothstep(0.12, 0.04, abs(abs(wx) - 5.2))) * step(0.45, fract(wz * 0.16)) * min(isAvenue, 1.0);
        paint = max(paint, laneLine * 0.55);

        // 掠れ表現（アスファルト粒子で白線を少し削る）
        paint *= (0.68 + grain * 0.35) * (1.0 - puddle * 0.35);

        // 歩道エリア（左右外側）の少し明るいタイル感
        float sidewalk = smoothstep(11.8, 12.2, abs(wx)) * (step(4.2, wz) + step(wz, -23.5));
        float tileGrid = smoothstep(0.92, 0.98, max(fract(wx * 1.2), fract(wz * 1.2)));
        vec3 surface = mix(asphalt, vec3(0.048, 0.055, 0.072) + tileGrid * 0.015, min(sidewalk, 1.0));
        surface = mix(surface, paintColor * 0.42, paint * roadMask);

        // 水たまり波紋の微細なハイライト
        float rippleSpec = clamp(length(ripple) * 0.9, 0.0, 1.0) * puddle * 0.14;

        vec3 finalCol = surface + refl * reflStrength + vec3(0.55, 0.78, 1.0) * rippleSpec;

        // 指数フォグ（シーンの FogExp2 と一致）
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        finalCol = mix(finalCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  };

  const texW = Math.round(Math.min(window.innerWidth, 1280) * 0.5 * quality);
  const texH = Math.round(Math.min(window.innerHeight, 720) * 0.5 * quality);

  const geo = new THREE.PlaneGeometry(width, length);
  const reflector = new Reflector(geo, {
    clipBias: 0.003,
    textureWidth: Math.max(256, texW),
    textureHeight: Math.max(256, texH),
    color: 0xffffff,
    shader: customShader,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.set(0, 0, -45);
  group.add(reflector);

  // 歩道の縁石（交差点の4隅ブロック）
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x1a202d,
    roughness: 0.35,
    metalness: 0.15,
  });

  const curbSpecs = [
    { x: -24, z: 22, w: 24, d: 35 },
    { x: 24, z: 22, w: 24, d: 35 },
    { x: -24, z: -72, w: 24, d: 96 },
    { x: 24, z: -72, w: 24, d: 96 },
  ];
  for (const c of curbSpecs) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(c.w, 0.24, c.d), curbMat);
    mesh.position.set(c.x, 0.12, c.z);
    group.add(mesh);
  }

  return {
    group,
    reflector,
    update(time) {
      reflector.material.uniforms.uTime.value = time;
    },
    resize(w, h, q = quality) {
      const rt = reflector.getRenderTarget();
      if (rt) {
        rt.setSize(
          Math.max(256, Math.round(Math.min(w, 1280) * 0.5 * q)),
          Math.max(256, Math.round(Math.min(h, 720) * 0.5 * q))
        );
      }
    },
  };
}
