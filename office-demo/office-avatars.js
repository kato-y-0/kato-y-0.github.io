"use strict";

(() => {
  // Front contours traced by height from the original art, with a separate side profile.
  // Sections store Y, half width, half depth and the horizontal shift of the silhouette.
  const models = {
    lead: {
      tones: [0xf6a37c, 0xd87161, 0xffbd8d], power: .94,
      eyes: [[.013,.418,.018,.035],[.167,.437,.017,.034]], feet: [-.072,.174],
      sections: [[.062,.001,.001,.027],[.089,.156,.105,.020],[.123,.279,.155,.010],
        [.182,.323,.207,.003],[.244,.319,.227,.001],[.329,.285,.226,-.010],[.419,.251,.199,-.021],
        [.510,.213,.172,-.020],[.604,.159,.142,-.035],[.677,.101,.100,-.064],[.724,.001,.001,-.082]],
    },
    decision: {
      tones: [0xf8d592, 0xaa90bf, 0xffe7b1], power: .90,
      eyes: [[-.119,.360,.018,.035],[.023,.337,.018,.034]], feet: [-.156,.090],
      sections: [[.050,.001,.001,.015],[.083,.155,.107,.007],[.124,.257,.156,-.014],
        [.185,.310,.193,-.006],[.240,.324,.221,.013],[.295,.295,.231,.010],[.365,.263,.223,-.012],
        [.424,.238,.195,-.032],[.481,.190,.177,-.038],[.543,.144,.135,-.030],
        [.586,.083,.089,-.047],[.611,.001,.001,-.070]],
    },
    work: {
      tones: [0xa8d6ca, 0x4a8995, 0xf6b45b], power: .74,
      eyes: [[-.082,.356,.018,.035],[.070,.386,.018,.034]], feet: [-.171,.166],
      sections: [[.054,.001,.001,.019],[.072,.169,.103,.009],[.106,.288,.161,.005],
        [.157,.339,.193,.007],[.251,.362,.228,.006],[.339,.348,.232,.019],[.410,.316,.208,.049],
        [.477,.258,.180,.075],[.528,.176,.126,.098],[.550,.001,.001,.102]],
    },
    verification: {
      tones: [0xb1ace6, 0x9183c5, 0xe3ddf7], power: .91,
      eyes: [[-.139,.371,.019,.034],[.001,.350,.019,.035]], feet: [-.164,.118],
      sections: [[.049,.001,.001,.016],[.072,.178,.116,.013],[.123,.270,.155,-.008],
        [.192,.321,.198,-.012],[.268,.335,.221,-.009],[.350,.307,.219,.006],[.423,.268,.194,.036],
        [.485,.226,.171,.059],[.547,.158,.130,.074],[.592,.088,.091,.101],[.630,.001,.001,.112]],
    },
  };

  const interpolate = (a, b, t) => a + (b - a) * t;
  const smooth = value => { const t = Math.max(0, Math.min(value, 1)); return t * t * (3 - 2 * t); };
  const signedPower = (value, power) => Math.sign(value) * Math.abs(value) ** power;
  const oval = (x, y, cx, cy, rx, ry, angle) => {
    const dx = x - cx, dy = y - cy;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    return 1 - Math.hypot((dx * cos + dy * sin) / rx, (-dx * sin + dy * cos) / ry);
  };

  function createOfficeAvatar(T, id) {
    const model = models[id];
    const tones = model.tones.map(hex => new T.Color(hex));
    const root = new T.Group();
    root.name = "Avatar " + id;
    root.userData.avatar = id;
    const torso = new T.Group();
    root.add(torso);
    const orb = new T.SphereGeometry(1, 24, 16);
    const material = (color, options = {}) => {
      const surface = new T.MeshStandardMaterial({ color, roughness: .79, ...options });
      surface.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vFeltPosition;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFeltPosition = position;");
        shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vFeltPosition;")
          .replace("#include <color_fragment>", `#include <color_fragment>
            vec3 feltCell = floor(vFeltPosition * ${options.vertexColors ? "220.0" : "44.0"});
            float felt = fract(sin(dot(feltCell, vec3(12.9898, 78.233, 41.73))) * 4375.245);
            diffuseColor.rgb *= 0.977 + felt * 0.046;`);
        shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>",
          "outgoingLight = mix(outgoingLight, diffuseColor.rgb, .50);\n#include <opaque_fragment>");
      };
      return surface;
    };
    const skin = material(model.tones[0], { emissive: model.tones[0], emissiveIntensity: .045 });
    const contrast = material(model.tones[1], { emissive: model.tones[1], emissiveIntensity: .037 });
    const highlight = material(model.tones[2], { emissive: model.tones[2], emissiveIntensity: .04 });
    const eyeMaterial = material(0x42392f, { roughness: .92 });
    const yMin = model.sections[0][0];
    const yMax = model.sections.at(-1)[0];

    function profile(y) {
      const s = model.sections;
      let index = 0;
      while (index < s.length - 2 && y > s[index + 1][0]) index++;
      const a = s[index];
      const b = s[index + 1];
      const previous = s[Math.max(0, index - 1)];
      const next = s[Math.min(s.length - 1, index + 2)];
      const span = b[0] - a[0];
      const u = Math.max(0, Math.min((y - a[0]) / span, 1));
      const u2 = u * u, u3 = u2 * u;
      const value = field => {
        const left = (b[field] - previous[field]) / (b[0] - previous[0]) * span;
        const right = (next[field] - a[field]) / (next[0] - a[0]) * span;
        return (2 * u3 - 3 * u2 + 1) * a[field] + (u3 - 2 * u2 + u) * left +
          (-2 * u3 + 3 * u2) * b[field] + (u3 - u2) * right;
      };
      return [Math.max(.001, value(1)), Math.max(.001, value(2)), value(3)];
    }

    function front(x, y) {
      const [width, depth, center] = profile(y);
      const side = Math.min(.9995, Math.abs(x - center) / width) ** (2 / model.power);
      return depth * (1 - side) ** (model.power / 2);
    }

    function marking(x, y, z) {
      if (id === "lead") {
        const hood = smooth((y - (.553 + .32 * x - .76 * x * x) - z * .10) / .023);
        const back = (1 - smooth((z + .16 + x * .31) / .18)) * .91;
        const hem = smooth((.17 - y + Math.abs(x) * .23) / .08);
        return Math.max(hood, back, hem * (1 - smooth((z + .01) / .21)));
      }
      if (id === "work") {
        const edge = .126 + .105 * smooth((x + .149) / .16) + .166 * smooth((x - .04) / .247)
          - .057 * smooth((x - .300) / .076) - .055 * (1 - smooth((z + .16) / .25));
        const startsAt = -.103 + 3.6 * (y - .109) ** 2;
        return smooth((edge - y + .010) / .034) * smooth((x - startsAt + .020) / .050) * smooth((z + .177) / .14);
      }
      const left = oval(x, y, -.253, .111, .126, .136, .48);
      const right = oval(x, y, .262, .106, .133, .137, -.67);
      const broadPatch = Math.max(left, right) + (id === "verification" ? .105 : .042);
      return smooth((broadPatch + .019) / .092) * smooth((z + .168) / .106);
    }

    function sculpt() {
      const positions = [];
      const colors = [];
      const indices = [];
      const steps = 81, rings = 112;
      const color = new T.Color();
      for (let row = 0; row <= steps; row++) {
        const y = interpolate(yMin, yMax, row / steps);
        const [width, depth, center] = profile(y);
        for (let col = 0; col < rings; col++) {
          const angle = col * Math.PI * 2 / rings;
          const x = center + width * signedPower(Math.sin(angle), model.power);
          const z = depth * signedPower(Math.cos(angle), model.power);
          positions.push(x, y, z);
          color.copy(tones[0]).lerp(tones[1], marking(x, y, z));
          color.multiplyScalar(.925 + .084 * smooth((y - yMin) / (yMax - yMin)) + .025 * Math.cos(angle + .67));
          colors.push(color.r, color.g, color.b);
          if (row === steps) continue;
          const i = row * rings + col;
          const j = row * rings + (col + 1) % rings;
          indices.push(i, j, i + rings, j, j + rings, i + rings);
        }
      }
      const firstCap = positions.length / 3;
      positions.push(model.sections[0][3], yMin, 0, model.sections.at(-1)[3], yMax, 0);
      for (const color of [tones[0], tones[0]]) colors.push(color.r, color.g, color.b);
      for (let i = 0; i < rings; i++) {
        const j = (i + 1) % rings;
        indices.push(firstCap, j, i, firstCap + 1, steps * rings + i, steps * rings + j);
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return geometry;
    }

    function mesh(geometry, surface, parent) {
      const object = new T.Mesh(geometry, surface);
      parent.add(object);
      object.receiveShadow = true;
      return object;
    }

    function pod(parent, surface, x, y, z, a, b, c) {
      const object = mesh(orb, surface, parent);
      object.position.set(x, y, z);
      object.scale.set(a, b, c);
      return object;
    }

    function tube(parent, surface, samples, radii, closed = false) {
      const path = new T.CatmullRomCurve3(samples.map(coords => new T.Vector3(...coords)), closed);
      const steps = 45;
      const frames = path.computeFrenetFrames(steps, closed);
      const points = [];
      const triangles = [];
      const sides = 17;
      for (let step = 0; step <= steps; step++) {
        const t = step / steps;
        const center = path.getPointAt(t);
        const section = Math.min(radii.length - 2, Math.floor(t * (radii.length - 1)));
        const radius = interpolate(radii[section], radii[section + 1], t * (radii.length - 1) - section);
        for (let side = 0; side <= sides; side++) {
          const angle = side * Math.PI * 2 / sides;
          const point = center.clone().addScaledVector(frames.normals[step], radius * Math.cos(angle))
            .addScaledVector(frames.binormals[step], radius * Math.sin(angle));
          points.push(point.x, point.y, point.z);
          if (step >= steps || side >= sides) continue;
          const i = step * (sides + 1) + side, j = i + sides + 1;
          triangles.push(i, i + 1, j, i + 1, j + 1, j);
        }
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
      geometry.setIndex(triangles);
      geometry.computeVertexNormals();
      // Finish the circumference seam so the curled tips read as a continuous surface.
      const normal = geometry.getAttribute("normal");
      for (let i = 0; i <= steps; i++) {
        const a = i * (sides + 1), b = a + sides;
        const n = new T.Vector3().fromBufferAttribute(normal, a).add(new T.Vector3().fromBufferAttribute(normal, b)).normalize();
        normal.setXYZ(a, n.x, n.y, n.z); normal.setXYZ(b, n.x, n.y, n.z);
      }
      return mesh(geometry, surface, parent);
    }

    function tile(parent, surface, x, y, z, width, height, depth, rotation) {
      const shape = new T.Shape();
      const a = width / 2, b = height / 2, r = Math.min(a, b) * .28;
      shape.moveTo(-a + r, -b); shape.lineTo(a - r, -b); shape.quadraticCurveTo(a, -b, a, -b + r);
      shape.lineTo(a, b - r); shape.quadraticCurveTo(a, b, a - r, b); shape.lineTo(-a + r, b);
      shape.quadraticCurveTo(-a, b, -a, b - r); shape.lineTo(-a, -b + r); shape.quadraticCurveTo(-a, -b, -a + r, -b);
      const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSegments: 4, bevelSize: .011, bevelThickness: .012, curveSegments: 8 });
      geometry.translate(0, 0, -depth / 2);
      const object = mesh(geometry, surface, parent);
      object.position.set(x, y, z);
      object.rotation.set(.045, x * 1.35, rotation);
      return object;
    }

    function capePanel(outline, centerX, centerY, surface, offset, fullness) {
      const segments = 54;
      const layers = 12;
      const positions = [];
      const indices = [];
      for (let ring = 0; ring <= layers; ring++) {
        const t = ring / layers;
        for (let line = 0; line <= segments; line++) {
          const pt = outline.getPointAt(line / segments);
          const x = interpolate(centerX, pt.x, t);
          const y = interpolate(centerY, pt.y, t);
          positions.push(x, y, front(x, y) + offset + Math.cos(t * Math.PI / 2) * fullness);
          const i = ring * (segments + 1) + line;
          const j = i + segments + 1;
          if (ring < layers && line < segments) indices.push(i, j, i + 1, i + 1, j, j + 1);
        }
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return mesh(geometry, surface, torso);
    }

    mesh(sculpt(), material(0xffffff, { vertexColors: true, emissive: 0x9f9186, emissiveIntensity: .054 }), torso);
    const eyes = model.eyes.map(([x, y, width, height]) => {
      const eye = pod(torso, eyeMaterial, x, y, front(x, y) + .008, width, height, .0108);
      const slope = (front(x - .009, y) - front(x + .009, y)) / .018;
      eye.rotation.set(-.075, Math.atan(slope), id === "verification" || id === "decision" ? -.27 : .046);
      return { eye, height };
    });

    if (id === "lead") {
      tube(torso, contrast, [[-.090,.565,-.011],[-.106,.665,-.031],[-.061,.744,-.028],
        [.023,.791,-.019],[.109,.798,-.011],[.159,.758,-.004],[.142,.699,.002]],
      [.126,.118,.101,.075,.072,.068,.019]);
      tube(torso, highlight, [[.034,.568,.124],[.013,.610,.152],[-.006,.691,.126],
        [.022,.756,.095],[.101,.781,.078],[.146,.738,.077],[.141,.682,.076],[.109,.668,.075]],
      [.007,.037,.065,.079,.073,.060,.031,.010]);
      const farFold = new T.Shape();
      farFold.moveTo(.139,.263);
      farFold.bezierCurveTo(.196,.300,.244,.322,.253,.375);
      farFold.bezierCurveTo(.292,.309,.341,.211,.312,.147);
      farFold.bezierCurveTo(.271,.122,.235,.149,.201,.184);
      farFold.bezierCurveTo(.163,.220,.146,.244,.139,.263);
      const lowerFold = new T.Shape();
      lowerFold.moveTo(.141,.266);
      lowerFold.bezierCurveTo(.092,.196,.057,.126,-.063,.101);
      lowerFold.bezierCurveTo(-.151,.077,-.231,.091,-.258,.128);
      lowerFold.bezierCurveTo(-.210,.199,-.073,.242,.141,.266);
      const nearFold = new T.Shape();
      nearFold.moveTo(.144,.266);
      nearFold.bezierCurveTo(.055,.298,-.099,.346,-.183,.313);
      nearFold.bezierCurveTo(-.289,.273,-.329,.202,-.328,.162);
      nearFold.bezierCurveTo(-.290,.079,-.154,.140,-.055,.180);
      nearFold.bezierCurveTo(.011,.206,.046,.243,.144,.266);
      capePanel(farFold, .249,.228, material(0xd77a69, { side: T.DoubleSide }), .009, .022);
      capePanel(lowerFold, -.098,.164, material(0xd97963, { side: T.DoubleSide }), .006, .016);
      capePanel(nearFold, -.115,.239, material(0xe38573, { side: T.DoubleSide }), .024, .024);
      const x = .139, y = .271;
      const brooch = pod(torso, material(0xffdda2), x, y, front(x, y) + .030, .054, .034, .021);
      brooch.rotation.set(-.07, .23, .10);
    } else if (id === "decision") {
      const dark = tile(torso, contrast, .057, .574, .125, .169, .153, .058, .66);
      dark.rotation.x = -.21;
      tile(torso, highlight, .006, .496, .194, .111, .094, .033, .67);
    } else if (id === "work") {
      const lower = pod(torso, contrast, -.240, .489, -.023, .142, .068, .077);
      lower.rotation.set(-.08, -.14, .34);
      const upper = pod(torso, contrast, -.173, .562, -.039, .146, .064, .076);
      upper.rotation.set(.14, -.16, -.52);
      const x = .226, y = .217;
      tile(torso, highlight, x, y, front(x, y) + .014, .107, .108, .026, .80);
    } else {
      tube(torso, skin, [[.110,.600,.014],[.084,.678,.004],[.121,.728,-.004],[.174,.750,-.006],
        [.225,.739,-.004],[.256,.702,.001],[.248,.661,.012],[.211,.636,.013],[.156,.641,.013]],
      [.054,.045,.046,.049,.049,.046,.040,.035,.045,.054], true);
      const x = .102, y = .386;
      const patch = pod(torso, highlight, x, y, front(x, y) + .008, .046, .064, .013);
      patch.rotation.set(-.08, .22, -.60);
    }

    const pawColor = id === "lead" || id === "work" ? skin : contrast;
    const arms = [-1,1].map(side => ({
      side,
      limb: pod(torso, id === "lead" || id === "verification" ? contrast : skin, 0, 0, 0, .045, .10, .047),
      tip: pod(torso, pawColor, 0, 0, 0, .042, .037, .049),
    }));
    const feet = model.feet.map((x, index) => ({
      x, side: index === 0 ? -1 : 1,
      stub: pod(root, skin, 0, 0, 0, .052, .089, .056),
      tip: pod(root, skin, 0, 0, 0, .072, .049, .083),
    }));
    const up = new T.Vector3(0, 1, 0);
    const a = new T.Vector3();
    const b = new T.Vector3();
    const direction = new T.Vector3();

    function join(object, start, end, width, depth) {
      direction.subVectors(end, start);
      object.position.copy(start).addScaledVector(direction, .5);
      object.scale.set(width, direction.length() * .5 + .021, depth);
      object.quaternion.setFromUnitVectors(up, direction.normalize());
    }

    function pose({ sit = 1, activity = 0, walk = 0, backstep = 0, stride = 0, glance = 0, transition = 0,
      speak = 0, nod = 0, relax = 0, time = 0 } = {}) {
      const breath = .006 * Math.sin(time * 2.35);
      const rocking = Math.sin(stride * 4 * Math.PI);
      const shoulder = .302;
      torso.position.y = sit * .409 - (1 - sit) * .016 + relax * .042 + transition * .040 +
        walk * .016 * (1 - Math.cos(stride * 4 * Math.PI)) + breath;
      torso.rotation.set(sit * -.085 + walk * .095 + transition * .19 + nod * .13 - relax * .14 -
        speak * .025 * Math.sin(time * 8.5), glance, walk * Math.sin(stride * 2 * Math.PI) * .047 + speak * .038);
      const blink = time > 0 ? (time + model.eyes[0][1] * 3) % 5.15 : 1;
      const eyeOpening = blink < .15 ? .11 + .89 * Math.sin(Math.PI * blink / .15) : 1;
      for (const { eye, height } of eyes) eye.scale.y = height * eyeOpening;
      for (const { side, limb, tip } of arms) {
        const type = activity * (.5 + .5 * Math.cos(time * 8.2 + side * 2.5));
        const swing = Math.sin(stride * Math.PI * 2 + (side > 0 ? Math.PI : 0)) * walk;
        const gesture = speak * (side > 0 ? 1 : .34) * (.71 + Math.sin(time * 8.7 + side * .7) * .29);
        a.set(side * .218, shoulder + .071, .032);
        b.set(side * (interpolate(.221, .128, sit) + gesture * .045 + relax * .043),
          shoulder - .125 + sit * (.239 - .026 * type) + gesture * .123 - relax * .169,
          .082 + sit * .304 - swing * .12 + gesture * .117 - relax * .185);
        join(limb, a, b, id === "lead" ? .056 : .053, .047);
        tip.position.copy(b);
        tip.rotation.x = sit * -.28;
      }
      for (const { x, side, stub, tip } of feet) {
        const phase = (stride + (side > 0 ? .5 : 0)) % 1;
        const stance = .59;
        const air = phase < stance ? 0 : (phase - stance) / (1 - stance);
        const horizontal = phase < stance ? interpolate(.120, -.120, phase / stance) : interpolate(-.120, .120, smooth(air));
        const lift = Math.sin(air * Math.PI) * .064;
        a.set(x * .88, .132 + torso.position.y, .035);
        b.set(x, .048 + sit * .293 + relax * .232 + lift * walk,
          .061 + sit * .161 + relax * .092 + horizontal * walk * (1 - 2 * backstep));
        join(stub, a, b, .051, .057);
        tip.position.copy(b);
        tip.rotation.x = walk * .18 * Math.sin(air * Math.PI) + sit * .15 + .015 * rocking;
      }
    }
    pose();
    return { root, pose };
  }
  globalThis.createOfficeAvatar = createOfficeAvatar;
})();
