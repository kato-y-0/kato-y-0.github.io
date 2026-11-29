"use strict";

(() => {
  function buildOffice(T, renderer, scene, desks, invalidate, plan) {
    const images = globalThis.OFFICE_IMAGES ?? {};
    let loadingSurfaces = 0;
    const random = (() => {
      let seed = 1874;
      return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    })();
    const texture = (id, color, repeatX = 1, repeatY = 1, grade = null) => {
      if (!images[id]) return null;
      const result = new T.Texture();
      result.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
      result.wrapS = result.wrapT = T.RepeatWrapping;
      result.repeat.set(repeatX, repeatY);
      result.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const image = new Image();
      loadingSurfaces++;
      image.onerror = () => { loadingSurfaces--; invalidate(); };
      image.onload = () => {
        loadingSurfaces--;
        result.image = image;
        if (grade) {
          const toned = document.createElement("canvas");
          toned.width = image.naturalWidth;
          toned.height = image.naturalHeight;
          const context = toned.getContext("2d");
          context.drawImage(image, 0, 0);
          context.fillStyle = grade;
          context.fillRect(0, 0, toned.width, toned.height);
          result.image = toned;
        }
        result.needsUpdate = true;
        invalidate();
      };
      image.src = images[id];
      return result;
    };
    const material = (color, roughness = .65, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness });
    const woodMaps = {
      map: texture("woodColor", true), normalMap: texture("woodNormal", false),
      roughnessMap: texture("woodRoughness", false, 1, 1, "rgba(255,255,255,.32)"),
      normalScale: new T.Vector2(.28, .28),
    };
    const oak = new T.MeshStandardMaterial({ color: 0xe2cbb1, roughness: .79, ...woodMaps });
    const walnut = new T.MeshStandardMaterial({ color: 0xb3886c, roughness: .85, ...woodMaps });
    const plank = new T.MeshStandardMaterial({
      color: 0xf4ebd9, roughness: .95, ...woodMaps,
      map: texture("woodColor", true, 1, 1, "rgba(179,146,108,.52)"),
      roughnessMap: texture("woodRoughness", false, 1, 1, "rgba(255,255,255,.69)"),
      normalScale: new T.Vector2(.12, .12),
    });
    const plaster = new T.MeshStandardMaterial({
      color: 0xf1e9dc, roughness: .93, map: texture("plasterColor", true, 6, 3),
      normalMap: texture("plasterNormal", false, 6, 3), normalScale: new T.Vector2(.21, .21),
    });
    const slab = material(0xc3bbae, .83);
    const ceiling = material(0xf0e8d8, .93);
    const limestone = material(0xbeb9ac, .95);
    const sage = material(0x677c72, .86);
    const carpetImage = document.createElement("canvas");
    carpetImage.width = carpetImage.height = 96;
    const weave = carpetImage.getContext("2d");
    const threads = weave.createImageData(96, 96);
    for (let i = 0; i < 96 * 96; i++) {
      const y = Math.floor(i / 96), x = i % 96;
      const fiber = (Math.imul(x + 3, 1949) ^ Math.imul(y + 5, 8093)) >>> 3 & 31;
      const gray = 158 + fiber + ((x + (y >> 1)) % 3 === 0 ? 21 : 0);
      threads.data.set([gray, gray, gray, 255], i * 4);
    }
    weave.putImageData(threads, 0, 0);
    const carpetMap = new T.CanvasTexture(carpetImage);
    carpetMap.colorSpace = T.SRGBColorSpace;
    carpetMap.wrapS = carpetMap.wrapT = T.RepeatWrapping;
    carpetMap.repeat.set(3, 3);
    carpetMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const acoustic = new T.MeshStandardMaterial({ color: 0x8d9b91, roughness: .99, map: carpetMap });
    const shadowTrim = material(0x817667, .72);
    const metal = material(0x47453f, .41, .64);
    const black = material(0x282a27, .47, .34);
    const bronze = material(0x847058, .36, .74);
    const fabricTile = document.createElement("canvas");
    fabricTile.width = fabricTile.height = 128;
    const loom = fabricTile.getContext("2d");
    const yarn = loom.createImageData(128, 128);
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        const over = ((x >> 2) + (y >> 2)) % 2 === 0;
        const crossing = (over ? x : y) % 4;
        const grain = (Math.imul(x + 31, 1847) ^ Math.imul(y + 7, 997)) & 15;
        const light = [183, 206, 218, 196][crossing] + grain;
        yarn.data.set([light, light, light, 255], (x + y * 128) * 4);
      }
    }
    loom.putImageData(yarn, 0, 0);
    const fabricMap = new T.CanvasTexture(fabricTile);
    fabricMap.colorSpace = T.SRGBColorSpace;
    fabricMap.wrapS = fabricMap.wrapT = T.RepeatWrapping;
    fabricMap.repeat.set(5, 3);
    fabricMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const upholstery = (color, sheenColor) => new T.MeshPhysicalMaterial({
      color, roughness: .92, sheen: .70, sheenColor, sheenRoughness: .86,
      map: fabricMap, bumpMap: carpetMap, bumpScale: .0012,
    });
    const linen = upholstery(0xd5c2a4, 0xf1dfc3);
    const moss = material(0x71816a, .92);
    const chairFabric = upholstery(0x58635b, 0xadc1b6);
    const wool = material(0x9c967f, .97);
    const ceramic = material(0xc0aa86, .8);
    const paper = material(0xf0e6d5, .9);
    const accents = [0x807c5f, 0x9f6858, 0x505f65, 0xc6a579, 0x718174, 0x858080].map(c => material(c, .88));
    const bulbs = new T.MeshStandardMaterial({ color: 0xfff0cf, emissive: 0xffd49a, emissiveIntensity: .7, roughness: .58 });
    const glass = new T.MeshPhysicalMaterial({ color: 0xc6d9da, roughness: .18, metalness: .13, transparent: true, opacity: .115, depthWrite: false, side: T.DoubleSide });
    const interiorGlass = new T.MeshPhysicalMaterial({
      color: 0xb1ccc5, roughness: .22, metalness: .12, transparent: true, opacity: .19, depthWrite: false,
    });
    const frosting = new T.MeshBasicMaterial({ color: 0xf0eee4, opacity: .42, transparent: true, depthWrite: false });
    const unitBox = new T.BoxGeometry(1, 1, 1);
    const planting = globalThis.createOfficePlanting(T, scene, random);
    const rounded = new Map();
    const pickTargets = [];
    const avatars = [];

    let captureFurniture = false;
    function mesh(geometry, surface, x, y, z, parent = scene, shadow = true) {
      const object = new T.Mesh(geometry, surface);
      if (captureFurniture && shadow) object.layers.enable(1);
      object.position.set(x, y, z);
      object.castShadow = shadow;
      object.receiveShadow = true;
      parent.add(object);
      return object;
    }

    function box(surface, x, y, z, w, h, d, parent = scene, shadow = true) {
      const object = mesh(unitBox, surface, x, y, z, parent, shadow);
      object.scale.set(w, h, d);
      return object;
    }

    function smoothBevel(geometry) {
      const turns = new Map();
      const positions = geometry.getAttribute("position");
      const normals = geometry.getAttribute("normal");
      for (let i = 0; i < positions.count; i++) {
        const key = [positions.getX(i), positions.getY(i), positions.getZ(i)].map(value => Math.round(value * 100000)).join("/");
        if (!turns.has(key)) turns.set(key, []);
        turns.get(key).push(i);
      }
      const result = new Float32Array(normals.array.length);
      const adjacent = new T.Vector3();
      const facing = new T.Vector3();
      const sum = new T.Vector3();
      for (const vertices of turns.values()) {
        for (const index of vertices) {
          facing.fromBufferAttribute(normals, index);
          sum.set(0, 0, 0);
          for (const match of vertices) {
            adjacent.fromBufferAttribute(normals, match);
            const similarity = adjacent.dot(facing);
            if (similarity > .66) sum.addScaledVector(adjacent, similarity);
          }
          sum.normalize().toArray(result, index * 3);
        }
      }
      geometry.setAttribute("normal", new T.BufferAttribute(result, 3));
    }

    function soft(surface, x, y, z, w, h, d, radius, parent = scene) {
      const key = [w, h, d, radius].join("/");
      if (!rounded.has(key)) {
        const bevel = Math.min(.027, d * .19, radius * .32);
        const a = w / 2 - bevel;
        const b = h / 2 - bevel;
        const r = Math.min(radius, a, b);
        const shape = new T.Shape();
        shape.moveTo(-a + r, -b);
        shape.lineTo(a - r, -b); shape.quadraticCurveTo(a, -b, a, -b + r);
        shape.lineTo(a, b - r); shape.quadraticCurveTo(a, b, a - r, b);
        shape.lineTo(-a + r, b); shape.quadraticCurveTo(-a, b, -a, b - r);
        shape.lineTo(-a, -b + r); shape.quadraticCurveTo(-a, -b, -a + r, -b);
        const geometry = new T.ExtrudeGeometry(shape, { depth: d - bevel * 2, curveSegments: 7, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
        geometry.translate(0, 0, -(d - bevel * 2) / 2);
        smoothBevel(geometry);
        rounded.set(key, geometry);
      }
      return mesh(rounded.get(key), surface, x, y, z, parent);
    }

    function cylinder(surface, x, y, z, top, bottom, height, parent = scene, shadow = true) {
      return mesh(new T.CylinderGeometry(top, bottom, height, 22), surface, x, y, z, parent, shadow);
    }

    const shadowImage = document.createElement("canvas");
    shadowImage.width = shadowImage.height = 96;
    const shade = shadowImage.getContext("2d");
    const shading = shade.createRadialGradient(48, 48, 4, 48, 48, 48);
    shading.addColorStop(0, "rgba(47,35,23,0.58)");
    shading.addColorStop(.38, "rgba(47,35,23,0.36)");
    shading.addColorStop(1, "rgba(47,35,23,0)");
    shade.fillStyle = shading;
    shade.fillRect(0, 0, 96, 96);
    const shadowMap = new T.CanvasTexture(shadowImage);
    shadowMap.colorSpace = T.SRGBColorSpace;
    const decal = new T.MeshBasicMaterial({ map: shadowMap, transparent: true, opacity: .74, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const shadowPlane = new T.PlaneGeometry(1, 1);
    function contact(x, z, w, d, parent = scene) {
      const object = mesh(shadowPlane, decal, x, .014, z, parent, false);
      object.scale.set(w, d, 1);
      object.rotation.x = -Math.PI / 2;
      return object;
    }

    function buildFloor() {
      for (const [west, east, north, south] of plan.floorSections) {
        const x = (west + east) / 2, z = (north + south) / 2;
        box(shadowTrim, x, -.092, z, east - west, .105, south - north, scene, false);
        box(ceiling, x, 3.978, z, east - west, .244, south - north);
        const boards = [];
        const rows = Math.ceil((south - north) / .242);
        for (let row = 0; row < rows; row++) {
          const edge = north + row * .242;
          const rowEnd = Math.min(south, edge + .24);
          for (let start = west - (row % 3) * .781; start < east - .018; start += 2.362) {
            const a = Math.max(west, start), b = Math.min(east, start + 2.36);
            boards.push([(a + b) / 2, (edge + rowEnd) / 2, b - a, rowEnd - edge]);
          }
        }
        const floor = new T.InstancedMesh(unitBox, plank, boards.length);
        const pose = new T.Object3D();
        const color = new T.Color();
        boards.forEach(([x, z, width, depth], index) => {
          pose.position.set(x, -.041, z);
          pose.scale.set(width, .077, depth);
          pose.updateMatrix();
          floor.setMatrixAt(index, pose.matrix);
          floor.setColorAt(index, color.setScalar(.83 + random() * .17));
        });
        floor.receiveShadow = true;
        scene.add(floor);
      }
      // Change at the threshold from terrazzo to timber, and to carpet in the meeting room.
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 10; col++) {
          box(limestone, -8.994 + col * .872, .001, 5.037 + row * .564, .868, .010, .560, scene, false);
        }
      }
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 4; col++) {
          box(acoustic, 6.156 + col * .927, .002, -.758 + row * .920, .927, .012, .920, scene, false);
        }
      }
    }

    buildFloor();
    const { bounds, recess } = plan;
    const ceilingHeight = 3.86;
    function shellWall(x, z, width, depth, trimX, trimZ) {
      box(plaster, x, ceilingHeight / 2, z, width, ceilingHeight, depth);
      box(shadowTrim, x + trimX, .048, z + trimZ, width > depth ? width : .042, .096,
        depth > width ? depth : .042, scene, false);
    }
    shellWall(bounds.west - .11, 0, .22, 14.04, .129, 0);
    shellWall(-4.40, bounds.north - .11, 10.06, .22, 0, .129);
    shellWall((bounds.west + recess.x) / 2, bounds.south + .11, recess.x - bounds.west, .22, 0, -.129);
    shellWall(recess.x + .095, (recess.z + bounds.south) / 2, .19, bounds.south - recess.z + .22, -.114, 0);
    shellWall((recess.x + bounds.east) / 2, recess.z + .11, bounds.east - recess.x, .22, 0, -.129);
    box(walnut, -9.36, 1.90, -3.32, .12, 3.80, 5.9, scene, false);
    for (let index = 0; index < 31; index++) {
      box(oak, -9.26, 1.91, -6.13 + index * .176, .031, 3.78, .073);
    }
    for (const x of [-3.40, -.05, 3.96]) {
      box(ceiling, x, 3.774, -.69, .82, .16, 10.76, scene, false);
      box(black, x, 3.682, -.69, .098, .034, 10.39, scene, false);
      for (const z of [-4.11, -.64, 2.8]) box(bulbs, x, 3.663, z, .034, .010, 2.57, scene, false);
    }

    function windowWall() {
      const x = bounds.east, z = bounds.north, eastCenter = (z + recess.z) / 2;
      const sills = [.64, 2.86, 5.08, 7.30, x];
      const sides = [z, -4.57, -2.11, .34, 2.79, recess.z];
      box(slab, 5.03, .116, z, 8.8, .21, .38);
      box(slab, x, .116, eastCenter, .38, .21, recess.z - z);
      for (const px of sills) box(metal, px, 2.035, z, .074, 3.63, .13);
      for (const pz of sides) box(metal, x, 2.035, pz, .13, 3.63, .074);
      for (const y of [.25, 2.96, 3.81]) {
        box(metal, 5.03, y, z, 8.80, .080, .13);
        box(metal, x, y, eastCenter, .13, .080, recess.z - z);
      }
      box(glass, 5.03, 2.02, z - .014, 8.72, 3.55, .017, scene, false);
      box(glass, x + .014, 2.02, eastCenter, .018, 3.55, recess.z - z, scene, false);
      // Partially lowered venetian blinds in the two sunniest east-facing bays.
      const slats = new T.InstancedMesh(unitBox, material(0xc9c1ac, .58, .17), 21);
      const blade = new T.Object3D();
      let bladeIndex = 0;
      for (const [bay, count] of [[1, 9], [3, 12]]) {
        const center = (sides[bay] + sides[bay + 1]) / 2, span = sides[bay + 1] - sides[bay] - .11;
        box(metal, x - .14, 3.69, center, .10, .075, span);
        for (const end of [-1, 1]) {
          box(shadowTrim, x - .14, 3.65 - count * .034, center + end * span * .35, .006, count * .068, .008);
        }
        for (let row = 0; row < count; row++) {
          blade.position.set(x - .14, 3.62 - row * .068, center);
          blade.scale.set(.095, .009, span);
          blade.rotation.z = -.34;
          blade.updateMatrix();
          slats.setMatrixAt(bladeIndex++, blade.matrix);
        }
      }
      slats.castShadow = slats.receiveShadow = true;
      scene.add(slats);
    }

    windowWall();

    function sign(label, x, y, z, width, yaw = 0) {
      const graphic = document.createElement("canvas");
      graphic.width = 640;
      graphic.height = 144;
      const ink = graphic.getContext("2d");
      ink.fillStyle = "#293d37";
      ink.fillRect(0, 0, 640, 144);
      ink.fillStyle = "#a2b2a5";
      ink.fillRect(30, 39, 5, 66);
      ink.fillStyle = "#f4f0e7";
      ink.font = '500 53px "Yu Gothic UI", sans-serif';
      ink.textBaseline = "middle";
      ink.fillText(label, 61, 75);
      const map = new T.CanvasTexture(graphic);
      map.colorSpace = T.SRGBColorSpace;
      const surface = new T.MeshBasicMaterial({ map, toneMapped: false });
      box(metal, x - Math.sin(yaw) * .016, y, z - Math.cos(yaw) * .016, width, width * .225, .028, scene, false)
        .rotation.y = yaw;
      mesh(new T.PlaneGeometry(width, width * .225), surface, x, y, z, scene, false).rotation.y = yaw;
    }

    function partitions() {
      const head = 3.12;
      for (const { from, to, finish } of plan.partitions) {
        const alongX = from[0] !== to[0];
        const x = (from[0] + to[0]) / 2, z = (from[1] + to[1]) / 2;
        const length = alongX ? Math.abs(to[0] - from[0]) : Math.abs(to[1] - from[1]);
        const thickness = plan.wallThickness[finish];
        const group = new T.Group();
        group.position.set(x, 0, z);
        group.rotation.y = alongX ? 0 : Math.PI / 2;
        scene.add(group);
        if (finish === "glass") {
          const pane = box(interiorGlass, 0, (head + .09) / 2, 0, length, head - .09, .021, group, false);
          pickTargets.push(pane);
          for (const y of [.054, head]) box(metal, 0, y, 0, length + .054, .080, thickness, group, false);
          for (const y of [1.16, 1.23]) box(frosting, 0, y, 0, length, .036, .025, group, false);
          const panels = Math.ceil(length / 1.24);
          for (let i = 0; i <= panels; i++) {
            box(metal, length * (i / panels - .5), head / 2, 0, .044, head, thickness, group, false);
          }
        } else if (finish === "screen") {
          pickTargets.push(box(walnut, 0, .36, 0, length, .72, thickness, group, false));
          for (let i = .04; i < length; i += .138) {
            const slat = box(oak, i - length / 2, 1.93, 0, .049, 2.42, thickness, group);
            slat.rotation.y = .19;
            pickTargets.push(slat);
          }
          box(metal, 0, 3.145, 0, length + .034, .058, thickness, group, false);
        } else {
          const surface = finish === "oak" ? walnut : finish === "meeting" ? sage : plaster;
          pickTargets.push(box(surface, 0, head / 2, 0, length, head, thickness, group));
          box(shadowTrim, 0, .052, 0, length, .104, thickness + .023, group, false);
          if (finish === "oak") {
            for (let i = .05; i < length; i += .103) {
              box(oak, i - length / 2, head / 2, thickness / 2, .036, head, .026, group, false);
            }
          }
        }
        box(ceiling, 0, (ceilingHeight + head) / 2, 0, length, ceilingHeight - head, thickness, group, false);
      }
      // The lobby and meeting openings keep the same head height as their adjacent partitions.
      const { lobby, meetingDoor } = plan;
      const lobbyCenter = (lobby.west + lobby.east) / 2, lobbyWidth = lobby.east - lobby.west;
      box(ceiling, lobbyCenter, 3.525, lobby.z, lobbyWidth, .67, .22, scene, false);
      box(black, lobbyCenter, 3.173, lobby.z, lobbyWidth, .034, .23, scene, false);
      box(bulbs, lobbyCenter, 3.148, lobby.z + .01, lobbyWidth - .10, .015, .042, scene, false);
      const meetingCenter = (meetingDoor.north + meetingDoor.south) / 2, meetingWidth = meetingDoor.south - meetingDoor.north;
      box(ceiling, meetingDoor.x, 3.512, meetingCenter, .105, .70, meetingWidth, scene, false);
      box(metal, meetingDoor.x, 3.13, meetingCenter, .114, .066, meetingWidth, scene, false);
      sign("余白スタジオ", -2.035, 1.91, 4.896, 1.10);
      sign("ラウンジ", -4.548, 1.65, 3.64, .67, Math.PI / 2);
      sign("会議室", 5.628, 1.65, 2.00, .69, -Math.PI / 2);
    }
    partitions();

    const setExteriorLight = globalThis.createOfficeExterior(T, scene, planting, random);

    for (const [x, z, scale, cane] of [
      [-8.42, -5.8, 1.25, false], [8.86, 4.52, 1.13, true], [.11, -6.04, .94, true],
      [-8.61, 5.66, 1.26, false], [8.23, -6.03, 1.11, false],
    ]) {
      planting.indoor(x, z, scale, cane);
      contact(x, z, 1.35 * scale, 1.05 * scale);
    }

    function bookcase() {
      const x = -4.35;
      box(walnut, x, 1.84, -6.9, 6.7, 2.89, .20);
      box(oak, x, .39, -6.56, 6.7, .72, .59);
      for (const y of [.76, 1.55, 2.35, 3.13]) box(oak, x, y, -6.59, 6.68, .065, .63);
      for (const dx of [-3.33, -1.68, .03, 1.68, 3.33]) box(oak, x + dx, 1.94, -6.58, .068, 2.42, .62);
      for (let i = 0; i < 16; i++) {
        const bx = -7.51 + (i % 8) * .127 + (i >= 8 ? 3.31 : 0);
        const by = i >= 8 ? 1.584 : .797;
        const h = .20 + random() * .24;
        const book = box(accents[i % accents.length], bx, by + h / 2, -6.34, .095, h, .238);
        book.rotation.z = i === 7 ? .14 : 0;
      }
      const vase = new T.LatheGeometry([[.001,0],[.097,0],[.110,.017],[.144,.09],[.15,.16],
        [.139,.206],[.105,.25],[.060,.273],[.054,.31],[.056,.325],[.044,.325],[.042,.289]]
        .map(([r,y]) => new T.Vector2(r,y)), 40);
      mesh(vase, ceramic, -4.02, .793, -6.49);
      mesh(vase, sage, -2.30, 1.584, -6.49).scale.set(.80, 1.14, .80);
      let stackHeight = 1.584;
      for (const [i, thickness] of [.061, .049, .037].entries()) {
        const volume = new T.Group();
        volume.position.set(-5.32 + i * .012, stackHeight, -6.49);
        volume.rotation.y = [.07, -.045, .13][i];
        scene.add(volume);
        const width = .48 - i * .035, depth = .33 - i * .015;
        const cover = accents[[2, 3, 0][i]];
        box(paper, 0, thickness / 2, 0, width - .014, thickness - .010, depth - .012, volume);
        for (const y of [.003, thickness - .003]) box(cover, 0, y, 0, width, .006, depth, volume);
        box(cover, -width / 2 + .004, thickness / 2, 0, .008, thickness, depth, volume);
        stackHeight += thickness;
      }
      box(bulbs, x, 3.059, -6.43, 6.60, .017, .03, scene, false);
      for (const dx of [-2.48, -.82, .85, 2.5]) box(bronze, x + dx, .411, -6.24, .18, .018, .022, scene, false);
    }
    bookcase();

    function wallPrint({ x, y, z, w, h, yaw = 0, colors }) {
      const image = document.createElement("canvas");
      image.width = 900;
      image.height = 300;
      const brush = image.getContext("2d");
      brush.fillStyle = "#e0d6bd";
      brush.fillRect(0, 0, 900, 300);
      for (let index = 0; index < colors.length; index++) {
        brush.fillStyle = colors[index];
        brush.beginPath();
        brush.ellipse(215 + 134 * index, 188 - 16 * index, 169 - index * 11, 55 + index * 5, -.42 + .1 * index, 0, Math.PI * 2);
        brush.fill();
      }
      brush.globalAlpha = .12;
      brush.fillStyle = "#fff5dc";
      for (let line = 0; line < 55; line++) brush.fillRect(0, line * 6, 900, .75);
      const map = new T.CanvasTexture(image);
      map.colorSpace = T.SRGBColorSpace;
      box(walnut, x, y, z, w, h, .071).rotation.y = yaw;
      const print = mesh(new T.PlaneGeometry(w - .09, h - .07),
        new T.MeshStandardMaterial({ map, roughness: .92 }), x + .040 * Math.sin(yaw), y,
        z + .040 * Math.cos(yaw), scene, false);
      print.rotation.y = yaw;
    }
    wallPrint({ x: -4.34, y: 3.497, z: -6.996, w: 2.19, h: .58,
      colors: ["#a38b65", "#6e765c", "#a9a081", "#835e46", "#445849"] });
    wallPrint({ x: -9.402, y: 1.76, z: 2.21, w: 2.35, h: .76, yaw: Math.PI / 2,
      colors: ["#b5a17a", "#6b7f76", "#9b8661", "#546c59", "#8b705e"] });

    const coffee = new T.MeshPhysicalMaterial({ color: 0x352018, roughness: .22, clearcoat: .38 });
    const glaze = new T.MeshPhysicalMaterial({ color: 0xdcd5c4, roughness: .33, clearcoat: .42, clearcoatRoughness: .19 });
    const cupProfile = [[0,0],[.032,0],[.037,.006],[.043,.027],[.049,.093],
      [.049,.102],[.047,.105],[.044,.103],[.041,.088],[.033,.016],[0,.016]];
    const cupBody = new T.LatheGeometry(cupProfile.map(([r,h]) => new T.Vector2(r,h)), 36);
    const handleCurve = new T.CatmullRomCurve3([[.046,.083],[.068,.085],[.080,.067],
      [.077,.044],[.06,.029],[.040,.031]].map(([x,y]) => new T.Vector3(x,y,0)));
    const handleGeometry = new T.TubeGeometry(handleCurve, 20, .006, 8, false);
    function mug(x, base, z, yaw, parent = scene) {
      const cup = new T.Group();
      cup.position.set(x, base, z);
      cup.rotation.y = yaw;
      parent.add(cup);
      mesh(cupBody, glaze, 0, 0, 0, cup);
      mesh(handleGeometry, glaze, 0, 0, 0, cup);
      cylinder(coffee, 0, .085, 0, .0415, .0415, .002, cup, false);
    }

    function notebook(x, base, z, yaw, cover, parent = scene) {
      const book = new T.Group();
      book.position.set(x, base, z);
      book.rotation.y = yaw;
      parent.add(book);
      soft(cover, 0, .004, 0, .225, .008, .293, .012, book);
      box(paper, .001, .016, 0, .217, .018, .285, book);
      soft(cover, 0, .030, 0, .225, .008, .293, .012, book);
      box(chairFabric, .076, .035, 0, .009, .003, .293, book);
      box(cover, -.109, .017, 0, .009, .029, .292, book);
    }

    // A single rounded profile for the upholstered body and its sewn welt.
    const clothBody = new T.SphereGeometry(.5, 48, 28).toNonIndexed();
    const clothPosition = clothBody.attributes.position, clothNormal = clothBody.attributes.normal;
    const power = .42;
    const signedPower = (value, exponent) => Math.sign(value) * Math.pow(Math.abs(value), exponent);
    const normal = new T.Vector3();
    for (let i = 0; i < clothPosition.count; i++) {
      const coords = [clothPosition.getX(i), clothPosition.getY(i), clothPosition.getZ(i)]
        .map(value => signedPower(value * 2, power));
      clothPosition.setXYZ(i, ...coords.map(value => value * .5));
      normal.fromArray(coords.map(value => signedPower(value, 2 / power - 1))).normalize();
      clothNormal.setXYZ(i, normal.x, normal.y, normal.z);
    }
    // Map each cloth panel flat so the weave does not spiral around a sphere pole.
    const clothUv = clothBody.attributes.uv;
    for (let i = 0; i < clothPosition.count; i += 3) {
      normal.set(0, 0, 0);
      for (let j = i; j < i + 3; j++) {
        normal.x += clothNormal.getX(j);
        normal.y += clothNormal.getY(j);
        normal.z += clothNormal.getZ(j);
      }
      const { x, y, z } = normal;
      const top = Math.abs(y) >= Math.max(Math.abs(x), Math.abs(z));
      const side = Math.abs(x) > Math.abs(z);
      for (let j = i; j < i + 3; j++) {
        const u = top || !side ? clothPosition.getX(j) : clothPosition.getZ(j);
        const v = top ? clothPosition.getZ(j) : clothPosition.getY(j);
        clothUv.setXY(j, u + .5, v + .5);
      }
    }
    const weltShapes = new Map();
    function cushion(surface, trim, x, y, z, w, h, d, parent) {
      const group = new T.Group();
      parent.add(group);
      group.position.set(x,y,z);
      mesh(clothBody, surface, 0, 0, 0, group).scale.set(w,h,d);
      const key = [w,h,d].join("/");
      if (!weltShapes.has(key)) {
        const latitude = .46;
        const ring = Array.from({length: 64}, (_, i) => {
          const theta = 2 * Math.PI * i / 64;
          return new T.Vector3(.5*w*signedPower(Math.cos(latitude)*Math.cos(theta), power),
            .5*h*signedPower(Math.sin(latitude), power),
            .5*d*signedPower(Math.cos(latitude)*Math.sin(theta), power));
        });
        weltShapes.set(key, new T.TubeGeometry(new T.CatmullRomCurve3(ring, true), 128, .004, 6, true));
      }
      mesh(weltShapes.get(key), trim, 0, 0, 0, group);
      return group;
    }

    function lounge() {
      box(ceiling, -7.16, 3.65, 1.47, 3.63, .39, 4.63, scene, false);
      box(shadowTrim, -7.16, 3.44, -.58, 3.19, .027, .14, scene, false);
      box(bulbs, -7.16, 3.42, -.58, 2.97, .021, .05, scene, false);
      box(wool, -6.15, .001, 2.78, 4.06, .013, 3.4, scene, false);
      contact(-7.15, 2.57, 2.36, 3.4);
      const sofa = new T.Group();
      sofa.position.set(-7.7, 0, 2.25);
      sofa.rotation.y = Math.PI / 2;
      scene.add(sofa);
      soft(walnut, 0, .195, 0, 2.6, .17, .94, .07, sofa);
      for (const x of [-1.10, 1.10]) {
        for (const z of [-.32, .32]) cylinder(walnut, x, .062, z, .050, .037, .124, sofa);
      }
      for (const x of [-.66,.66]) {
        cushion(linen, ceramic, x, .388, .11, 1.22, .27, .79, sofa);
        const back = cushion(linen, ceramic, x, .674, -.357, 1.21, .21, .51, sofa);
        back.rotation.x = Math.PI / 2 - .12;
      }
      for (const x of [-1.28, 1.28]) soft(linen, x, .55, -.03, .14, .49, .90, .069, sofa);
      const pillow = cushion(chairFabric, moss, .68, .68, -.17, .415, .17, .37, sofa);
      pillow.rotation.set(Math.PI / 2 - .22, -.19, -.08, "ZYX");
      const tabletop = cylinder(walnut, -5.62, .39, 2.72, .68, .68, .064);
      tabletop.scale.z = .72;
      cylinder(bronze, -5.62, .197, 2.72, .104, .19, .36);
      mug(-5.78, .422, 2.65, .53);
      notebook(-5.37, .422, 2.86, -.28, moss);
    }
    captureFurniture = true;
    lounge();

    function meetingRoom() {
      const { table, chairs } = plan.meeting;
      box(ceiling, 7.55, 3.63, 1.96, 3.54, .45, 5.96, scene, false);
      box(black, table.x, 2.95, table.z, .37, .09, 1.82, scene, false);
      box(bulbs, table.x, 2.897, table.z, .31, .019, 1.74, scene, false);
      for (const z of [table.z - .76, table.z + .76]) {
        box(metal, table.x, 3.18, z, .010, .42, .010, scene, false);
        box(metal, table.x, .361, z, .73, .70, .105);
      }
      soft(oak, table.x, .746, table.z, table.width, .079, table.depth, .12);
      box(black, table.x, .79, table.z, .105, .016, .33, scene, false);
      box(paper, table.x - .34, .796, table.z + .66, .24, .017, .31).rotation.y = .21;
      mug(table.x + .24, .786, table.z - .34, 2.16);
      contact(table.x, table.z, 2.06, 2.70);
      for (const { x, z, yaw } of chairs) {
        const chair = new T.Group();
        chair.position.set(x, 0, z);
        chair.rotation.y = yaw;
        scene.add(chair);
        cushion(chairFabric, moss, 0, .462, .013, .47, .105, .48, chair);
        soft(chairFabric, 0, .738, -.219, .465, .40, .078, .09, chair).rotation.x = -.14;
        for (const dx of [-.164, .164]) {
          const stay = box(walnut, dx, .548, -.215, .038, .37, .038, chair);
          stay.rotation.x = -.14;
        }
        for (const dx of [-.19, .19]) {
          for (const dz of [-.184, .184]) {
            const leg = box(black, dx, .223, dz, .027, .445, .027, chair);
            leg.rotation.z = -Math.sign(dx) * .055;
          }
        }
        contact(x, z, .78, .78);
      }
      box(walnut, 7.59, 1.70, -1.097, 2.27, 1.16, .074);
      box(paper, 7.59, 1.70, -1.052, 2.16, 1.05, .05, scene, false);
      box(metal, 7.59, 1.114, -1.025, 2.26, .033, .118, scene, false);
      for (const [index, color] of accents.slice(0, 3).entries()) {
        box(color, 7.93 + index * .12, 1.141, -1.003, .086, .021, .021).rotation.y = index * .13;
      }
    }
    meetingRoom();

    function createScreen(desk) {
      const image = document.createElement("canvas");
      image.width = 768;
      image.height = 448;
      const ctx = image.getContext("2d");
      ctx.fillStyle = "#ede8db"; ctx.fillRect(0, 0, 768, 448);
      ctx.fillStyle = "#1d332e"; ctx.fillRect(0, 0, 768, 61);
      ctx.fillStyle = "#f5eee1"; ctx.font = "600 23px Segoe UI, sans-serif"; ctx.fillText("余白スタジオ", 35, 38);
      ctx.fillStyle = "#556351"; ctx.font = "500 26px Segoe UI, sans-serif"; ctx.fillText("開発ノート", 47, 137);
      ctx.fillStyle = "#202c28"; ctx.font = "650 64px Segoe UI, sans-serif"; ctx.fillText(desk.name, 44, 224);
      ctx.fillStyle = desk.accent; ctx.fillRect(46, 271, 74, 5);
      ctx.fillStyle = "#767b6a"; ctx.font = "500 25px Segoe UI, sans-serif"; ctx.fillText("ノートを開く", 47, 333);
      const map = new T.CanvasTexture(image);
      map.colorSpace = T.SRGBColorSpace;
      return new T.MeshBasicMaterial({ map, toneMapped: false });
    }

    const keyColor = material(0x3c413b, .77);
    const keyGeometry = new T.BoxGeometry(.024, .006, .024);
    function taskDesk(desk, index) {
      const { x, z } = desk;
      const group = new T.Group();
      group.position.set(x, 0, z);
      scene.add(group);
      contact(x, z + .29, 3.75, 2.96);
      soft(walnut, 0, .767, 0, 2.55, .085, 1.06, .035, group);
      box(black, 0, .697, 0, 2.33, .060, .82, group);
      for (const dx of [-1.13, 1.13]) {
        for (const dz of [-.41, .41]) {
          box(metal, dx, .368, dz, .048, .67, .051, group);
          cylinder(black, dx, .018, dz, .034, .040, .036, group);
        }
        box(metal, dx, .119, 0, .048, .048, .88, group);
      }
      soft(black, -.33, 1.267, -.235, .97, .562, .055, .044, group);
      box(metal, -.33, .945, -.264, .066, .30, .042, group);
      soft(metal, -.33, .823, -.248, .385, .021, .21, .02, group);
      const cable = new T.CatmullRomCurve3([[-.33, 1.13, -.275], [-.35, .93, -.29],
        [-.40, .832, -.34], [-.57, .824, -.376], [-.65, .817, -.38]].map(p => new T.Vector3(...p)));
      cylinder(black, -.65, .811, -.38, .032, .032, .006, group);
      mesh(new T.TubeGeometry(cable, 18, .005, 6, false), black, 0, 0, 0, group);
      const screen = mesh(new T.PlaneGeometry(.903, .489), createScreen(desk), -.33, 1.274, -.202, group, false);
      screen.userData.desk = desk.id;
      pickTargets.push(screen);
      soft(black, .53, .830, .196, .488, .023, .161, .022, group);
      const keys = new T.InstancedMesh(keyGeometry, keyColor, 70);
      const pose = new T.Object3D();
      for (let i = 0; i < 70; i++) {
        pose.position.set(.322 + i % 14 * .0315, .845, .141 + Math.floor(i / 14) * .024);
        pose.updateMatrix();
        keys.setMatrixAt(i, pose.matrix);
      }
      group.add(keys);
      soft(black, .833, .826, .199, .092, .033, .119, .03, group);
      notebook(-.95, .811, .145, .18, accents[(index + 3) % accents.length], group);
      mug(.99, .811, .288, index * 1.73, group);
      cylinder(bronze, .99, .820, -.36, .124, .124, .025, group);
      cylinder(bronze, 1.04, 1.035, -.36, .012, .012, .43, group);
      box(bronze, .91, 1.245, -.36, .25, .031, .031, group);
      const lamp = cylinder(metal, .775, 1.209, -.36, .055, .115, .098, group);
      lamp.rotation.z = -.17;
      cylinder(bulbs, .778, 1.165, -.36, .099, .104, .017, group, false);

      const chair = new T.Group();
      chair.position.set(.61, 0, .77);
      group.add(chair);
      cylinder(black, 0, .195, 0, .047, .047, .21, chair);
      cylinder(metal, 0, .345, 0, .029, .029, .15, chair);
      soft(black, 0, .395, .03, .24, .048, .26, .022, chair);
      box(metal, 0, .546, .249, .059, .29, .044, chair);
      for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * 2 / 5;
        const spoke = box(metal, Math.sin(angle) * .126, .103, Math.cos(angle) * .126, .030, .029, .30, chair);
        spoke.rotation.y = angle;
        const axle = new T.Group();
        axle.position.set(Math.sin(angle) * .26, .042, Math.cos(angle) * .26);
        axle.rotation.y = angle;
        chair.add(axle);
        box(metal, 0, .022, 0, .016, .057, .034, axle);
        for (const dx of [-.019, .019]) {
          cylinder(black, dx, 0, 0, .042, .042, .022, axle).rotation.z = Math.PI / 2;
        }
        contact(axle.position.x, axle.position.z, .16, .14, chair);
      }
      soft(chairFabric, 0, .466, 0, .57, .13, .53, .061, chair);
      const chairBack = soft(chairFabric, 0, .717, .236, .543, .51, .116, .105, chair);
      chairBack.rotation.x = -.15;
      for (const dx of [-.29,.29]) {
        box(black, dx, .56, .09, .022, .224, .033, chair);
        soft(black, dx, .683, .027, .046, .046, .29, .02, chair);
      }

      // This chair rolls back when its owner stands. Its caster shadows move with the chair.
      chair.traverse(object => object.layers.disable(1));
      const avatar = globalThis.createOfficeAvatar(T, desk.image);
      scene.add(avatar.root);
      avatars.push({ ...avatar, desk, chair, shadow: contact(x, z, .88, .73) });
    }

    desks.forEach(taskDesk);
    captureFurniture = false;
    globalThis.bakeOfficeContactShadows(T, renderer, scene, plan);
    const envScene = new T.Scene();
    envScene.background = new T.Color(0x838a91);
    const studio = (color, intensity, position, scale) => {
      const panel = new T.Mesh(unitBox, new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(intensity) }));
      panel.position.set(...position);
      panel.scale.set(...scale);
      envScene.add(panel);
    };
    studio(0xe7f2ff, 3.4, [5, 1.8, -1], [.12, 6.7, 9.2]);
    studio(0xffedd6, 1.8, [-2.8, 4.8, 0], [9, .12, 7]);
    studio(0xe2c4a7, .72, [-5, .3, 1], [.12, 5.0, 8]);
    const generator = new T.PMREMGenerator(renderer);
    const environment = generator.fromScene(envScene, .055, .1, 32, { size: 128 });
    scene.environment = environment.texture;
    generator.dispose();
    envScene.children.forEach(panel => panel.material.dispose());

    const sky = new T.HemisphereLight(0xe6f1ff, 0x9a7d5e, 1.37);
    const sun = new T.DirectionalLight(0xffebd3, 2.45);
    sun.position.set(12, 7.4, -16);
    sun.target.position.set(-1.6, .15, .8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { near: .7, far: 40, left: -12.4, right: 12.4, top: 8.7, bottom: -8.7 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = .010;
    sun.shadow.bias = -.00011;
    sun.shadow.radius = 2.6;
    const fill = new T.DirectionalLight(0xffd7ad, .45);
    fill.position.set(-4.7, 7.4, 4.8);
    scene.add(sky, sun, sun.target, fill);
    const practical = new T.PointLight(0xffca88, 14, 13, 1.65);
    practical.position.set(-5.9, 2.7, 1.2);
    const ceilingPractical = new T.PointLight(0xffd5a4, 18, 14.5, 1.62);
    ceilingPractical.position.set(2.8, 3.25, -1.7);
    const meetingPractical = new T.SpotLight(0xffe1ba, 8, 6.5, 1.04, .75, 2);
    meetingPractical.position.set(7.56, 2.75, .96);
    meetingPractical.target.position.set(7.56, .10, .96);
    meetingPractical.castShadow = true;
    meetingPractical.shadow.mapSize.set(512, 512);
    meetingPractical.shadow.normalBias = .009;
    scene.add(practical, ceilingPractical, meetingPractical, meetingPractical.target);

    const reflections = new Map();
    const reflective = [glass, interiorGlass, metal, bronze];
    const chairShadowPositions = avatars.map(({ chair }) => chair.position.z);
    let lightingMode = false;
    let panorama = null;
    let nightPanorama = null;
    let exteriorReflection = null;
    const cityImage = new Image();
    loadingSurfaces++;
    cityImage.onload = () => {
      panorama = new T.Texture(cityImage);
      panorama.wrapS = T.RepeatWrapping;
      panorama.colorSpace = T.SRGBColorSpace;
      panorama.needsUpdate = true;
      const night = document.createElement("canvas");
      night.width = 1536;
      night.height = 768;
      const dusk = night.getContext("2d");
      dusk.drawImage(cityImage, 0, 0, night.width, night.height);
      dusk.globalCompositeOperation = "multiply";
      dusk.fillStyle = "#819cce";
      dusk.fillRect(0, 0, night.width, night.height);
      nightPanorama = new T.CanvasTexture(night);
      nightPanorama.wrapS = T.RepeatWrapping;
      nightPanorama.colorSpace = T.SRGBColorSpace;
      const reflectionImage = document.createElement("canvas");
      reflectionImage.width = 512;
      reflectionImage.height = 256;
      reflectionImage.getContext("2d").drawImage(cityImage, 0, 0, 512, 256);
      const reflectionSource = new T.CanvasTexture(reflectionImage);
      reflectionSource.colorSpace = T.SRGBColorSpace;
      reflectionSource.mapping = T.EquirectangularReflectionMapping;
      // Finish the outdoor filter before the interior probe renders the windows.
      const filter = new T.PMREMGenerator(renderer);
      exteriorReflection = filter.fromEquirectangular(reflectionSource).texture;
      filter.dispose();
      reflectionSource.dispose();
      setExteriorLight(lightingMode, panorama, nightPanorama, exteriorReflection);
      loadingSurfaces--;
      invalidate();
    };
    cityImage.onerror = () => { loadingSurfaces--; invalidate(); };
    cityImage.src = globalThis.OFFICE_PANORAMA;
    let appliedMode = null;
    function updateReflections() {
      for (const [index, { chair }] of avatars.entries()) {
        if (Math.abs(chair.position.z - chairShadowPositions[index]) > .045) {
          chairShadowPositions[index] = chair.position.z;
          renderer.shadowMap.needsUpdate = true;
        }
      }
      if (loadingSurfaces || appliedMode === lightingMode) return;
      if (!reflections.has(lightingMode)) {
        const hidden = [];
        scene.traverse(object => {
          if (object.visible && (object.material === glass || object.material === interiorGlass ||
              object.userData.avatar || object.material === decal)) hidden.push(object);
        });
        const baker = new T.PMREMGenerator(renderer);
        try {
          for (const object of hidden) object.visible = false;
          // Sample beside the meeting-room glazing, with the exterior windows in view.
          for (const surface of reflective) surface.envMap = null;
          const capture = baker.fromScene(scene, .018, .09, 80, { size: 128, position: new T.Vector3(5.34, 1.67, 2.48) });
          reflections.set(lightingMode, capture);
        } finally {
          for (const object of hidden) object.visible = true;
          baker.dispose();
        }
      }
      for (const surface of reflective) {
        surface.envMap = reflections.get(lightingMode).texture;
        surface.envMapIntensity = surface === glass || surface === interiorGlass ? 1.35 : .85;
        surface.needsUpdate = true;
      }
      appliedMode = lightingMode;
    }

    function setLighting(evening) {
      lightingMode = evening;
      scene.background = new T.Color(evening ? 0x303f60 : 0xc5d6da);
      setExteriorLight(evening, panorama, nightPanorama, exteriorReflection);
      scene.fog = new T.FogExp2(evening ? 0x485264 : 0xa5a8aa, .010);
      scene.environmentIntensity = evening ? .28 : .52;
      renderer.toneMappingExposure = evening ? 1.08 : 1.07;
      sun.color.set(evening ? 0x90aadf : 0xffecd7);
      sun.intensity = evening ? .21 : 2.55;
      sky.color.set(evening ? 0xa4bdea : 0xe4f1ff);
      sky.intensity = evening ? .60 : 1.05;
      fill.color.set(evening ? 0xffbb78 : 0xffe0be);
      fill.intensity = evening ? .82 : .43;
      practical.intensity = evening ? 32 : 10;
      ceilingPractical.intensity = evening ? 37 : 12;
      meetingPractical.intensity = evening ? 17 : 5.5;
      bulbs.emissiveIntensity = evening ? 1.65 : .52;
      renderer.shadowMap.needsUpdate = true;
      invalidate();
    }
    setLighting(false);
    return { pickTargets, avatars, setLighting, updateReflections };
  }

  globalThis.buildOfficeArchitecture = buildOffice;
})();
