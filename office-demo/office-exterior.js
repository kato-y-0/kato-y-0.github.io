"use strict";

globalThis.createOfficeExterior = function (T, scene, planting, random) {
  const cube = new T.BoxGeometry(1, 1, 1);
  const batches = new Map();
  const transform = new T.Object3D();
  const standard = (color, roughness, metalness = 0) =>
    new T.MeshStandardMaterial({ color, roughness, metalness });

  // All dimensions, including the floor-to-floor heights and glazing bays, are in metres.
  function block(surface, x, y, z, width, height, depth, yaw = 0, tint = 0xffffff) {
    transform.position.set(x, y, z);
    transform.scale.set(width, height, depth);
    transform.rotation.set(0, yaw, 0);
    transform.updateMatrix();
    if (!batches.has(surface)) batches.set(surface, []);
    batches.get(surface).push([transform.matrix.clone(), tint]);
  }
  function addBatches(castShadow) {
    const color = new T.Color();
    for (const [surface, parts] of batches) {
      const mesh = new T.InstancedMesh(cube,surface,parts.length);
      parts.forEach(([matrix,tint],i) => {
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,color.set(tint));
      });
      mesh.receiveShadow = true;
      mesh.castShadow = castShadow && !surface.transparent;
      scene.add(mesh);
    }
    batches.clear();
  }

  const aggregate = document.createElement("canvas");
  aggregate.width = aggregate.height = 128;
  const brush = aggregate.getContext("2d");
  const grains = brush.createImageData(128, 128);
  for (let i = 0; i < grains.data.length; i += 4) {
    const gray = 192 + Math.floor(random() * 55);
    grains.data.set([gray, gray, gray, 255], i);
  }
  brush.putImageData(grains, 0, 0);
  const grit = new T.CanvasTexture(aggregate);
  grit.colorSpace = T.SRGBColorSpace;
  const stone = new T.MeshStandardMaterial({ map: grit, roughness: .93 });
  const roof = standard(0x686664, .91);
  const frame = standard(0x343a3a, .58, .22);
  const galvanized = standard(0x878b87, .51, .45);
  const blinds = standard(0x938c7c, .87);
  const glazing = standard(0x969eaa, .135, .76);
  const occupied = glazing.clone();
  occupied.emissive.set(0xf9c697);
  const railing = new T.MeshPhysicalMaterial({ color: 0xaabfba, roughness: .12, metalness: .13,
    transparent: true, opacity: .15, depthWrite: false });

  function wallFinish(brick) {
    const tile = document.createElement("canvas");
    tile.width = 512;
    tile.height = 256;
    const ctx = tile.getContext("2d");
    ctx.fillStyle = brick ? "#989086" : "#8d8e89";
    ctx.fillRect(0,0,512,256);
    const rows = brick ? 16 : 2, columns = brick ? 10 : 3;
    const h = 256/rows, w = 512/columns;
    for (let j=0;j<rows;j++) {
      for (let i=-1;i<columns;i++) {
        const left = (i + (j%2)*.5)*w, top = j*h;
        const gray = Math.floor((brick ? 160 : 193) + random()*(brick ? 65 : 22));
        const coat = ctx.createLinearGradient(0,top,0,top+h);
        coat.addColorStop(0,`rgb(${gray-11},${gray-13},${gray-14})`);
        coat.addColorStop(.24,`rgb(${gray+4},${gray+2},${gray})`);
        coat.addColorStop(1,`rgb(${gray},${gray},${gray-2})`);
        ctx.fillStyle = coat;
        ctx.fillRect(left+1,top+1,w-1.6,h-1.6);
      }
    }
    ctx.globalAlpha = .17;
    ctx.drawImage(aggregate,0,0,512,256);
    const map = new T.CanvasTexture(tile);
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    return new T.MeshStandardMaterial({map, vertexColors:true, roughness:.91});
  }
  const brickwork = wallFinish(true), cladding = wallFinish(false);
  const bandStone = cladding.clone();
  const equipment = standard(0x9a9790,.63,.36);
  const airIntake = standard(0x384042,.79,.18);
  const weatheredCap = standard(0x746f63,.65,.42);

  // The indoor haze was hiding most of the contrast between glass and masonry
  // at the far end of the street. Match that block to the photographed horizon.
  for (const surface of [brickwork, cladding, bandStone, roof, frame, galvanized, stone,
    glazing, occupied, blinds, equipment, airIntake, weatheredCap]) {
    surface.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace("#include <fog_vertex>",
        "#include <fog_vertex>\n#ifdef USE_FOG\n vFogDepth *= 0.48;\n#endif");
    };
  }

  // The source regions are in pixels of the bundled 3072 × 1536 city photograph.
  // Use real mineral deposits, roof seams and dark glazing as the base materials.
  function photoPatch(photo, x, y, w, h, gain, repeat = false) {
    const tile = document.createElement("canvas");
    tile.width = w;
    tile.height = h;
    const ctx = tile.getContext("2d");
    ctx.drawImage(photo,x,y,w,h,0,0,w,h);
    const pixels = ctx.getImageData(0,0,w,h);
    for (let i=0;i<pixels.data.length;i+=4) {
      for (let c=0;c<3;c++) pixels.data[i+c] = Math.min(255,pixels.data[i+c]*gain);
    }
    ctx.putImageData(pixels,0,0);
    const map = new T.CanvasTexture(tile);
    map.colorSpace = T.SRGBColorSpace;
    if (repeat) map.wrapS = map.wrapT = T.MirroredRepeatWrapping;
    return map;
  }
  const heading = 1.80;
  const paneUniforms = {
    cityPhoto:{value:null}, rooms:{value:null}, night:{value:0}, ready:{value:0}, heading:{value:heading}
  };
  // Each pane has its own curvature and a room behind it. The reflected ray
  // uses world coordinates, so the skyline continues across adjacent panes.
  const streetGlass = new T.ShaderMaterial({
    uniforms:paneUniforms,
    vertexShader:`
      varying vec2 paneUV;
      varying vec3 worldPoint, facing, across;
      varying float paneSeed;
      void main() {
        mat4 world = modelMatrix * instanceMatrix;
        paneUV = uv;
        worldPoint = (world*vec4(position,1.)).xyz;
        paneSeed = fract(sin(dot(world[3].xyz,vec3(17.1,3.71,8.43)))*1527.8);
        facing = normalize(world[2].xyz);
        across = normalize(world[0].xyz);
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPoint,1.);
      }`,
    fragmentShader:`
      #include <common>
      varying vec2 paneUV;
      varying vec3 worldPoint, facing, across;
      varying float paneSeed;
      uniform sampler2D cityPhoto, rooms;
      uniform float night, ready, heading;
      void main() {
        float seed = paneSeed;
        vec2 p = paneUV-.5;
        vec3 n = normalize(facing + across*(p.x*.028+(seed-.5)*.046)
          + vec3(0.,p.y*.025+(fract(seed*7.)-.5)*.037,0.));
        vec3 view = normalize(cameraPosition-worldPoint);
        vec3 ray = reflect(-view,n);
        // A nearby street wall in the reflection has finite distance. Its roof
        // crosses the upper panes while its windows appear in the lower rows.
        vec3 reflectedStreet = normalize(ray*48. + vec3(0.,worldPoint.y-1.65,0.));
        vec2 skyUV = equirectUv(reflectedStreet);
        skyUV.x = fract(skyUV.x+heading/(2.*PI));
        vec3 reflected = texture2D(cityPhoto,skyUV).rgb;
        vec2 roomUV = vec2((floor(seed*4.) + clamp(paneUV.x + dot(view,across)*.09,.01,.99))*.25,paneUV.y);
        vec3 interior = texture2D(rooms,roomUV).rgb;
        float grazing = 1.-clamp(dot(view,n),0.,1.);
        float glass = .28+.17*seed+.38*pow(grazing,2.);
        float lit = step(.74,seed);
        vec3 roomLight = mix(vec3(.40,.37,.33),vec3(1.16,.81,.51),lit);
        vec3 daytime = interior*(.38+.39*seed) + reflected*glass;
        vec3 afterDark = reflected*.17 + roomLight*(.035+lit*(.14+.58*interior.r));
        vec3 color = mix(daytime,afterDark,night);
        color = mix(vec3(.073,.086,.09),color,ready);
        color = mix(color,mix(vec3(.25,.25,.23),vec3(.055,.070,.090),night),.055);
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });

  function building({ x, z, w, d, top, stories, type, masonry, yaw }) {
    const step = type === "brick" ? 3.05 : 3.32;
    const base = top - stories * step, height = top - base;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    function part(mat, u, y, v, width, h, depth, tint, angle = 0) {
      block(mat, x + c*u + s*v, y, z - s*u + c*v, width, h, depth, yaw + angle, tint);
    }
    part(stone, 0, base + height/2, 0, w-.52, height, d-.52, masonry);
    const positions = [], colors = [], uv = [];
    const finish = new T.Color(masonry);
    const brick = type === "brick";
    const ribbon = type === "ribbon";
    for (let face = 0; face < 4; face++) {
      const a = Math.PI/2 * face, nx = Math.sin(a), nz = Math.cos(a);
      const span = face % 2 ? d : w, edge = (face % 2 ? w : d)/2;
      const bays = Math.max(2, Math.round((span - 1) / (type === "ribbon" ? 2.02 : 2.65)));
      const pitch = (span - .76) / bays;
      function panel(mat, u, y, offset, width, h, depth, tint) {
        part(mat, u*nz + (edge+offset)*nx, y, -u*nx + (edge+offset)*nz, width, h, depth, tint, a);
      }
      function quad(points, shade = 1) {
        for (const i of [0,1,2,0,2,3]) {
          const [u,y,out] = points[i];
          positions.push(u*nz+(edge+out)*nx,y,-u*nx+(edge+out)*nz);
          let value = shade;
          if (ribbon) {
            // Broad uneven exposure and runoff below the coping survive at entry-view scale.
            const exposure = .5+.5*Math.sin(u*.86+face*1.8+Math.sin(y*.47));
            const runoff = Math.exp(-Math.max(0,top-y)*.16)*(.15+.19*exposure);
            value *= (.78+.20*exposure-runoff) * (face===3 ? .80 : 1);
          }
          colors.push(finish.r*value,finish.g*value,finish.b*value);
          uv.push(u/(brick ? 2.4 : ribbon ? 7.3 : 4.5),y/(brick ? 1.23 : ribbon ? 1.40 : 1.65));
        }
      }
      function wall(left,right,bottom,upper) {
        const sections = ribbon ? Math.max(1,Math.ceil((right-left)/1.10)) : 1;
        for (let i=0;i<sections;i++) {
          const lo = left+(right-left)*i/sections, hi = left+(right-left)*(i+1)/sections;
          quad([[lo,bottom,0],[hi,bottom,0],[hi,upper,0],[lo,upper,0]]);
        }
      }
      for (let floor = 0; floor < stories; floor++) {
        const y = top - floor*step - step*.49;
        const windowH = type === "brick" ? 1.64 : 2.02;
        const upper = y+windowH/2, bottom = y-windowH/2;
        wall(-span/2,span/2,upper,top-floor*step);
        wall(-span/2,span/2,top-(floor+1)*step,bottom);
        let previous = -span/2;
        for (let i=0; i<bays; i++) {
          const u = (i - (bays-1)/2)*pitch;
          const width = pitch * (ribbon ? (i%4===0 ? .78 : .94) : brick ? .64 : .82);
          const left = u-width/2, right = u+width/2, inset = -.18;
          wall(previous,left,bottom,upper);
          previous = right;
          quad([[left,bottom,0],[left,bottom,inset],[left,upper,inset],[left,upper,0]],.63);
          quad([[right,bottom,inset],[right,bottom,0],[right,upper,0],[right,upper,inset]],.69);
          quad([[left,upper,0],[left,upper,inset],[right,upper,inset],[right,upper,0]],.58);
          quad([[left,bottom,inset],[left,bottom,0],[right,bottom,0],[right,bottom,inset]],.87);
          const lit = random() < .17;
          const tint = [0xa9aeaa,0xc6cac4,0x7e9092,0x939b99][Math.floor(random()*4)];
          panel(frame,u,y,inset,width+.02,windowH+.02,.043);
          panel(ribbon ? streetGlass : lit ? occupied : glazing,u,y,inset+.036,width-.084,windowH-.10,.018,tint);
          panel(frame,u-.07*width,y,inset+.064,.052,windowH,.032);
          if (ribbon) {
            panel(frame,u,y+.52,inset+.058,width-.07,.046,.028);
            if (i%4===0) panel(weatheredCap,left-.054,y,.035,.09,step,.14);
          }
          if (random() < .33) {
            const drop = .12 + random()*.52;
            panel(blinds,u,y+(windowH-drop)/2,inset+.052,width-.10,drop,.012);
          }
          if (type !== "ribbon") panel(stone,u,y-windowH/2-.085,.095,width+.26,.105,.28,masonry);
        }
        wall(previous,span/2,bottom,upper);
        if (ribbon) {
          panel(frame,0,bottom-.13,.04,span+.11,.105,.22,0x928b84);
          panel(weatheredCap,0,bottom-.051,.10,span+.25,.058,.29);
        } else if (type === "stone" && floor % 2 === 0) {
          panel(stone,0,y-step*.46,.055,span+.12,.19,.16,masonry);
        }
      }
      panel(ribbon ? weatheredCap : stone,0,top+.18,0,span+.14,.38,.19,masonry);
      panel(galvanized,0,top+.385,0,span+.20,.055,.24);
    }
    const skin = new T.BufferGeometry();
    skin.setAttribute("position", new T.Float32BufferAttribute(positions,3));
    skin.setAttribute("color", new T.Float32BufferAttribute(colors,3));
    skin.setAttribute("uv", new T.Float32BufferAttribute(uv,2));
    skin.computeVertexNormals();
    const elevations = new T.Mesh(skin,brick ? brickwork : ribbon ? bandStone : cladding);
    elevations.position.set(x,0,z);
    elevations.rotation.y = yaw;
    scene.add(elevations);
    part(roof,0,top+.018,0,w-.16,.035,d-.16);
    const penthouse = ribbon ? 2.18 : brick ? 2.1 : 1.38;
    part(ribbon ? equipment : stone,-w*.18,top+penthouse/2,-d*.16,w*.31,penthouse,d*.34,ribbon ? 0xb6aa9b : masonry);
    part(roof,-w*.18,top+penthouse+.03,-d*.16,w*.32,.07,d*.35);
    for (let i=0; i<(type==="ribbon" ? 3 : 2); i++) {
      const u = w*.20, v = (i-.6)*1.65;
      part(ribbon ? equipment : galvanized,u,top+.45,v,1.13,.81,1.32);
      for (let j=0;j<5;j++) part(frame,u,top+.24+j*.089,v+.668,.86,.027,.024);
    }
    if (ribbon) {
      const u = -w*.18, v = -d*.16 + d*.17;
      part(airIntake,u,top+1.16,v+.045,3.45,1.28,.11);
      for (let j=0;j<8;j++) part(weatheredCap,u,top+.62+j*.151,v+.11,3.42,.055,.16);
      part(airIntake,u,top+2.11,v+.13,4.08,.10,.36);
      const west = u-w*.155;
      part(airIntake,west-.03,top+1.15,-d*.16,.08,1.25,3.8);
      for (let j=0;j<8;j++) part(weatheredCap,west-.09,top+.62+j*.15,-d*.16,.17,.055,3.75);
      part(equipment,u+.55,top+.42,d*.19,1.15,.63,d*.38,0xa49b91);
      for (let j=0;j<4;j++) part(weatheredCap,u+.55,top+.46,d*(.08+j*.082),1.18,.67,.036);

      const roofHardware = new T.Group();
      roofHardware.position.set(x,top,z);
      roofHardware.rotation.y = yaw;
      scene.add(roofHardware);
      const stack = new T.CylinderGeometry(.23,.23,1,20);
      const hood = new T.ConeGeometry(.38,.22,20);
      for (const [offset,h] of [[0,1.12],[1.10,.82]]) {
        const pipe = new T.Mesh(stack,equipment);
        pipe.position.set(u+offset,penthouse+h/2,-d*.16);
        pipe.scale.y = h;
        roofHardware.add(pipe);
        const cap = new T.Mesh(hood,weatheredCap);
        cap.position.copy(pipe.position);
        cap.position.y = penthouse+h+.11;
        roofHardware.add(cap);
      }
    }
  }

  const neighbors = [
    {x:-23,z:-40,w:14,d:12,top:3.7,stories:7,type:"brick",masonry:0x896f60,yaw:.05},
    {x:-5,z:-54,w:17,d:13,top:-1.6,stories:6,type:"stone",masonry:0xa69e8f,yaw:-.035},
    {x:10,z:-36,w:12,d:10,top:-4.7,stories:6,type:"brick",masonry:0x856d60,yaw:.06},
    {x:36,z:-49,w:14,d:16,top:2.5,stories:7,type:"ribbon",masonry:0xb7a498,yaw:-.045},
    {x:40,z:-8,w:14,d:12,top:-2.8,stories:6,type:"stone",masonry:0xa19a8e,yaw:.09},
    {x:46,z:17,w:16,d:11,top:4.4,stories:8,type:"brick",masonry:0x8f7968,yaw:.085},
  ];
  neighbors.forEach(building);
  addBatches(false);

  // Each terrace run uses whole pavers and cut ends, with the slabs meeting at a butt joint.
  function paving(x0, x1, z0, z1) {
    block(roof,(x0+x1)/2,-.15,(z0+z1)/2,x1-x0,.23,z1-z0);
    const paved = [0xb4aea2,0xb0aaa0,0xa7a49a,0xb8b2a7,0xaaa79d];
    for (let row=0, z=z0; z<z1-.01; z+=.61,row++) {
      for (let x=x0-(row%2)*.45; x<x1-.01; x+=.90) {
        const left=Math.max(x,x0), right=Math.min(x+.90,x1), end=Math.min(z+.61,z1);
        if (right-left < .015) continue;
        block(stone,(left+right)/2,-.028,(z+end)/2,right-left-.009,.025,end-z-.009,0,
          paved[Math.floor(random()*paved.length)]);
      }
    }
  }
  paving(-.67,11.94,-9.20,-7.04);
  paving(9.45,11.94,-7.04,7.50);
  function rail(x,z,length,yaw,count) {
    const pitch = length/count, dx=Math.cos(yaw), dz=-Math.sin(yaw);
    block(galvanized,x,1.03,z,length,.042,.049,yaw);
    for (let i=0;i<count;i++) {
      const u=(i+.5-count/2)*pitch;
      block(railing,x+dx*u,.54,z+dz*u,pitch-.022,.92,.018,yaw);
      for (const k of [-.33,.33]) {
        const offset=u+k*pitch;
        block(galvanized,x+dx*offset,.087,z+dz*offset,.092,.19,.074,yaw);
      }
    }
  }
  rail(5.63,-9.15,12.52,0,8);
  rail(11.89,-.85,16.60,Math.PI/2,10);

  const soil = standard(0x474137,.98);
  const shadowTile = document.createElement("canvas");
  shadowTile.width = shadowTile.height = 64;
  const paint = shadowTile.getContext("2d");
  const contact = paint.createImageData(64,64);
  for (let y=0;y<64;y++) for (let x=0;x<64;x++) {
    const dx = Math.max(0,Math.abs((x+.5)/32-1)-.67)/.33;
    const dy = Math.max(0,Math.abs((y+.5)/32-1)-.84)/.16;
    contact.data.set([44,37,31,Math.round(103*Math.max(0,1-Math.hypot(dx,dy))**2)],(y*64+x)*4);
  }
  paint.putImageData(contact,0,0);
  const contactMap = new T.CanvasTexture(shadowTile);
  contactMap.colorSpace = T.SRGBColorSpace;
  const shade = new T.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false});
  const shadowPlane = new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  function planter(x,z,length,width,height,yaw,mix,tint) {
    const shadow = new T.Mesh(shadowPlane,shade);
    shadow.position.set(x,-.013,z);
    shadow.scale.set(width+.32,1,length+.34);
    shadow.rotation.y = yaw;
    scene.add(shadow);
    block(frame,x,.037,z,width-.10,.105,length-.12,yaw);
    block(stone,x,height/2+.03,z,width,height-.06,length,yaw,tint);
    block(soil,x,height+.002,z,width-.061,.013,length-.067,yaw);
    const group = new T.Group();
    group.position.set(x,height,z);
    group.rotation.y = yaw;
    scene.add(group);
    planting.terrace(group,length,width,mix);
  }
  planter(11.10,-6.73,1.94,.64,.46,.015,"grass",0x897e70);
  planter(11.22,-3.97,2.34,.69,.53,-.012,"shrub",0x847b70);
  planter(11.05,-.70,1.73,.60,.43,.025,"grass",0x92877a);
  planter(11.23,2.22,2.47,.66,.54,0,"shrub",0x837c70);
  planter(10.96,4.82,1.32,.58,.40,-.03,"herb",0x93887b);
  planter(2.18,-8.57,2.17,.62,.42,Math.PI/2,"grass",0x8b8276);
  planter(6.05,-8.54,2.58,.68,.47,Math.PI/2,"herb",0x847e72);

  addBatches(true);

  // Intersect the view ray with a distant, level city ring. Fade to an infinite sky
  // above the roofs so clouds never slide sideways when the visitor walks.
  const backdrop = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: {
      photo: {value:null}, brightness: {value:1}, heading: {value:heading}
    },
    vertexShader: `varying vec3 ray;
      void main() {
        ray = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `#include <common>
      varying vec3 ray;
      uniform sampler2D photo;
      uniform float brightness;
      uniform float heading;
      void main() {
        vec3 dir = normalize(ray);
        vec3 eye = cameraPosition - vec3(3., 1.65, -2.);
        float radius = 145.;
        float a = max(dot(dir.xz,dir.xz), .00001);
        float b = dot(eye.xz,dir.xz);
        float t = (-b + sqrt(max(0., b*b + a*(radius*radius-dot(eye.xz,eye.xz))))) / a;
        vec3 hit = eye + dir*t;
        vec3 city = normalize(hit + vec3(0.,3.8,0.));
        vec3 projected = normalize(mix(city, dir, smoothstep(.12,.42,dir.y)));
        vec2 uv = equirectUv(projected);
        uv.x = fract(uv.x + heading / (2. * PI));
        gl_FragColor = vec4(texture2D(photo,uv).rgb * brightness,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sky = new T.Mesh(cube,backdrop);
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  sky.visible = false;
  scene.add(sky);
  return function setExteriorLight(evening, daylight, nightPhoto, reflection) {
    const panorama = evening ? nightPhoto : daylight;
    sky.visible = !!panorama;
    backdrop.uniforms.photo.value = panorama;
    backdrop.uniforms.brightness.value = evening ? .14 : 1.08;
    // Take material samples from the original daylight photo only. Switching to
    // the night grade reuses them and changes the reflection and interior light.
    if (daylight && !paneUniforms.rooms.value) {
      const source = daylight.image;
      paneUniforms.rooms.value = photoPatch(source,1332,803,105,24,2.1);
      bandStone.map = photoPatch(source,1528,844,135,25,2.45,true);
      bandStone.needsUpdate = true;
      equipment.map = photoPatch(source,816,933,82,36,1.78,true);
      equipment.roughnessMap = grit;
      equipment.needsUpdate = true;
      paneUniforms.ready.value = 1;
    }
    paneUniforms.cityPhoto.value = panorama;
    paneUniforms.night.value = evening ? 1 : 0;
    for (const surface of [glazing, occupied, railing]) {
      if (surface.envMap !== reflection) {
        surface.envMap = reflection;
        surface.needsUpdate = true;
      }
      surface.envMapRotation.y = heading;
      surface.envMapIntensity = evening ? .28 : 1.35;
    }
    occupied.emissiveIntensity = evening ? .74 : .012;
  };
};
