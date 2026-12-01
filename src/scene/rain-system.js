import * as THREE from 'three';

/**
 * GPU完結の3D雨筋パーティクル（1ドローコール / InstancedBufferGeometry）
 * Y軸ビルボード + 風の傾き + 距離フェード + 都市光の微細なきらめき
 */
export function createRainSystem({ count = 2600, areaWidth = 54, areaHeight = 36, areaDepth = 80 } = {}) {
  const baseGeo = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseGeo.index;
  geo.attributes.position = baseGeo.attributes.position;
  geo.attributes.uv = baseGeo.attributes.uv;

  const offsets = new Float32Array(count * 3);
  const params = new Float32Array(count * 4); // speed, length, width, phase/tint

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const i4 = i * 4;
    offsets[i3 + 0] = (Math.random() - 0.5) * areaWidth;
    offsets[i3 + 1] = Math.random() * areaHeight;
    offsets[i3 + 2] = 18 - Math.random() * areaDepth;

    const speed = 22 + Math.random() * 18;
    const len = 0.85 + Math.random() * 1.35;
    const width = 0.016 + Math.random() * 0.018;
    const tint = Math.random();

    params[i4 + 0] = speed;
    params[i4 + 1] = len;
    params[i4 + 2] = width;
    params[i4 + 3] = tint;
  }

  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  geo.setAttribute('aParams', new THREE.InstancedBufferAttribute(params, 4));
  geo.instanceCount = count;

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uBoxHeight: { value: areaHeight },
      uWind: { value: new THREE.Vector2(-0.11, 0.0) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec4 aParams;

      uniform float uTime;
      uniform float uBoxHeight;
      uniform vec2 uWind;

      varying vec2 vUv;
      varying float vAlpha;
      varying float vTint;

      void main() {
        vUv = uv;
        vTint = aParams.w;

        float speed = aParams.x;
        float len = aParams.y;
        float width = aParams.z;

        // GPU上でループ落下
        float fall = mod(aOffset.y - uTime * speed, uBoxHeight);
        vec3 center = vec3(
          aOffset.x + uWind.x * (uBoxHeight - fall) * 0.65,
          fall,
          aOffset.z
        );

        // カメラ方向を向く横幅ベクトル（Y軸ビルボード）
        vec3 toCam = cameraPosition - center;
        float dist = length(toCam);
        vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + vec3(0.0001, 0.0, 0.0));
        vec3 up = normalize(vec3(uWind.x, 1.0, uWind.y));

        vec3 worldPos = center
          + right * (position.x * width)
          + up * (position.y * len);

        // カメラ至近・遠方を自然にフェード
        float nearFade = smoothstep(1.8, 5.5, dist);
        float farFade = 1.0 - smoothstep(28.0, 74.0, dist);
        float groundFade = smoothstep(0.0, 1.2, fall);
        vAlpha = nearFade * farFade * groundFade;

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying float vAlpha;
      varying float vTint;

      void main() {
        // 細くシャープな雨筋 + 上下フェード
        float horiz = 1.0 - abs(vUv.x - 0.5) * 2.0;
        horiz = pow(clamp(horiz, 0.0, 1.0), 1.8);

        float vert = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.12, vUv.y);

        // 街のネオン光をほのかに帯びた雨粒色
        vec3 coolRain = vec3(0.62, 0.80, 1.0);
        vec3 warmRain = vec3(0.95, 0.86, 0.98);
        vec3 col = mix(coolRain, warmRain, smoothstep(0.6, 0.95, vTint));

        float alpha = horiz * vert * vAlpha * 0.36;
        if (alpha < 0.005) discard;

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;

  return {
    mesh,
    update(time) {
      material.uniforms.uTime.value = time;
    },
    dispose() {
      baseGeo.dispose();
      geo.dispose();
      material.dispose();
    },
  };
}
