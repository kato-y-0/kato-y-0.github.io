"use strict";

// Static furniture is also visible on layer 1. Look up from the floor to find
// its lowest surface, then soften the resulting occlusion in two passes.
globalThis.bakeOfficeContactShadows = function (T, renderer, scene, plan) {
  const { west, east, north, south } = plan.bounds;
  const width = east - west, depth = south - north;
  const centerX = (east + west) / 2, centerZ = (south + north) / 2;
  const camera = new T.OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, .003, .90);
  camera.position.set(centerX, -.035, centerZ);
  camera.up.set(0, 0, 1);
  camera.lookAt(centerX, 1, centerZ);
  camera.layers.set(1);
  const density = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `varying float height;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        height = world.y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `varying float height;
      void main() { gl_FragColor = vec4(vec3(exp(-5.0 * max(height, 0.0))), 1.0); }`,
  });
  const field = new T.WebGLRenderTarget(1024, Math.round(1024 * depth / width));
  const scratch = new T.WebGLRenderTarget(field.width, field.height, { depthBuffer: false });
  const blur = new T.ShaderMaterial({
    uniforms: { source: { value: field.texture }, stepUV: { value: new T.Vector2() } },
    depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 coord;
      void main() { coord = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `varying vec2 coord;
      uniform sampler2D source;
      uniform vec2 stepUV;
      void main() {
        float total = 0.0;
        float weight = 0.0;
        for (int i = -4; i <= 4; i++) {
          float f = float(i);
          float w = exp(-f*f/5.0);
          total += texture2D(source, coord + stepUV*f).r*w;
          weight += w;
        }
        gl_FragColor = vec4(vec3(total/weight), 1.0);
      }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), blur);
  quad.frustumCulled = false;
  const pass = new T.Scene();
  pass.add(quad);
  const screenCamera = new T.Camera();
  const previousTarget = renderer.getRenderTarget(), previousMaterial = scene.overrideMaterial;
  const previousBackground = scene.background;
  try {
    scene.background = new T.Color(0);
    scene.overrideMaterial = density;
    renderer.setRenderTarget(field);
    renderer.render(scene, camera);
    blur.uniforms.stepUV.value.set(1.35 / field.width, 0);
    renderer.setRenderTarget(scratch);
    renderer.render(pass, screenCamera);
    blur.uniforms.source.value = scratch.texture;
    blur.uniforms.stepUV.value.set(0, 1.35 / field.height);
    renderer.setRenderTarget(field);
    renderer.render(pass, screenCamera);
  } finally {
    renderer.setRenderTarget(previousTarget);
    scene.overrideMaterial = previousMaterial;
    scene.background = previousBackground;
    scratch.dispose();
    density.dispose();
    blur.dispose();
    quad.geometry.dispose();
  }
  const receiver = new T.Mesh(new T.PlaneGeometry(width, depth), new T.MeshBasicMaterial({
    color: 0x372e29, alphaMap: field.texture, transparent: true, opacity: .61,
    depthWrite: false, side: T.DoubleSide, toneMapped: false,
  }));
  receiver.rotation.x = Math.PI / 2;
  receiver.position.set(centerX, .012, centerZ);
  scene.add(receiver);
};
