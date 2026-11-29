"use strict";

globalThis.createOfficePlanting = function (T, scene, random) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ink = canvas.getContext("2d");
  const wash = ink.createLinearGradient(0, 0, 128, 28);
  for (const [stop, color] of [[0,"#78935b"],[.47,"#b6bf81"],[.50,"#d2d197"],[.53,"#9fa865"],[1,"#7f9b66"]]) {
    wash.addColorStop(stop, color);
  }
  ink.fillStyle = wash;
  ink.fillRect(0, 0, 128, 256);
  ink.strokeStyle = "rgba(216,224,163,.48)";
  for (let y = 18; y < 257; y += 14) {
    for (const side of [-1, 1]) {
      ink.beginPath();
      ink.moveTo(64, y);
      ink.quadraticCurveTo(64 + side * 32, y - 7, 64 + side * 64, y - 34);
      ink.lineWidth = 1.4;
      ink.stroke();
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const foliage = new T.MeshStandardMaterial({ map, roughness: .53, side: T.DoubleSide });
  const bark = new T.MeshStandardMaterial({ color: 0x5c5842, roughness: .96 });
  const earth = new T.MeshStandardMaterial({ color: 0x403c2f, roughness: 1 });
  const stoneware = new T.MeshStandardMaterial({ color: 0xc8bca6, roughness: .81 });
  const planter = new T.LatheGeometry([[.001,0],[.163,0],[.175,.013],[.178,.039],[.214,.095],
    [.245,.43],[.244,.487],[.239,.503],[.222,.503],[.216,.488],[.212,.45]].map(([r,y])=>new T.Vector2(r,y)), 48);
  const soil = new T.CylinderGeometry(.218, .218, .013, 40);
  const twig = new T.CylinderGeometry(.65, 1, 1, 8);
  const up = new T.Vector3(0,1,0);

  function leafBlade(narrow, acrossSegments = narrow ? 4 : 8, lengthSegments = narrow ? 12 : 18) {
    const leaf = new T.PlaneGeometry(1, 1, acrossSegments, lengthSegments);
    const vertices = leaf.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const across = vertices.getX(i) * 2, t = vertices.getY(i) + .5;
      const bulge = Math.pow(Math.max(0, Math.sin(Math.PI * t)), narrow ? .65 : .88);
      vertices.setXYZ(i, across * .5 * bulge * (1.17 - .38*t),
        t - (narrow ? .97 : .56)*t*t, t*t*.83 + bulge*(.10*Math.abs(across) + .025*Math.sin(t*16)*across));
    }
    leaf.computeVertexNormals();
    return leaf;
  }
  const oval = leafBlade(false), lance = leafBlade(true), smallLeaf = leafBlade(false,2,5);
  function stem(parent, a, b, radius) {
    const delta = b.clone().sub(a);
    const part = new T.Mesh(twig, bark);
    part.scale.set(radius, delta.length(), radius);
    part.position.copy(a).lerp(b,.5);
    part.quaternion.setFromUnitVectors(up,delta.normalize());
    part.castShadow = true;
    parent.add(part);
  }
  function leaves(parent, geometry, poses) {
    const batch = new T.InstancedMesh(geometry, foliage, poses.length);
    const node = new T.Object3D(), color = new T.Color();
    poses.forEach(({ x,y,z,heading,tilt,width,length,tint }, i) => {
      node.position.set(x,y,z);
      node.rotation.set(tilt,heading,.09*Math.sin(i), "YXZ");
      node.scale.set(width,length,length);
      node.updateMatrix();
      batch.setMatrixAt(i,node.matrix);
      if (tint !== undefined) color.set(tint);
      else color.setHSL(.20 + random()*.055, .26 + random()*.2, .32 + random()*.25, T.SRGBColorSpace);
      batch.setColorAt(i,color);
    });
    batch.castShadow = batch.receiveShadow = true;
    parent.add(batch);
  }
  function indoor(x,z,scale,cane) {
    const group = new T.Group();
    group.position.set(x,0,z);
    group.scale.setScalar(scale);
    scene.add(group);
    const pot = new T.Mesh(planter,stoneware);
    pot.castShadow = pot.receiveShadow = true;
    group.add(pot);
    const dirt = new T.Mesh(soil,earth);
    dirt.position.y = .468;
    group.add(dirt);
    const poses = [];
    for (let j = 0; j < 3; j++) {
      const angle = j*2.40 + .5;
      const base = new T.Vector3(.074*Math.sin(angle), .47, .074*Math.cos(angle));
      const crown = new T.Vector3(.19*Math.sin(angle), .95 + j*.23, .19*Math.cos(angle));
      stem(group,base,crown,cane ? .021 : .015);
      const count = cane ? 18 : 10;
      for (let k = 0; k < count; k++) {
        const heading = angle + k*2.40 + random()*.32;
        const t = k/(count-1);
        const root = base.clone().lerp(crown, cane ? .88+.12*t : .28+.72*t);
        if (!cane) {
          const joint = root.clone().add(new T.Vector3(.14*Math.sin(heading),.076,.14*Math.cos(heading)));
          stem(group,root,joint,.005);
          root.copy(joint);
        }
        poses.push({ x: root.x, y: root.y, z: root.z, heading,
          tilt: cane ? -.1-.92*t : -.28+random()*.52,
          width: cane ? .048+random()*.021 : .112+random()*.06,
          length: cane ? .52+random()*.17 : .29+random()*.15 });
      }
    }
    leaves(group,cane ? lance : oval,poses);
  }
  const seedHead = new T.SphereGeometry(1,8,6);
  const straw = new T.MeshStandardMaterial({color:0xa3926f,roughness:.89});
  function terrace(group,length,width,mix) {
    const grass = [], shrub = [], stems = [], heads = [];
    const pose = new T.Object3D();
    const greens = mix === "herb" ? [0x849888,0x9ca897,0x778974] : [0x586c4c,0x758760,0x929e72];
    const reeds = [0xaca264,0x8a945d,0xabb17a,0xc2ad72,0x899273];
    const count = Math.round(length*7);
    function segment(a,b,r) {
      const delta = b.clone().sub(a);
      pose.position.copy(a).lerp(b,.5);
      pose.scale.set(r,delta.length(),r);
      pose.quaternion.setFromUnitVectors(up,delta.normalize());
      pose.updateMatrix();
      stems.push(pose.matrix.clone());
    }
    for (let i=0;i<count;i++) {
      const z = ((i+.5)/count-.5)*(length-.18);
      const x = (random()-.5)*(width-.14);
      const patch = .68 + .32*Math.sin(i*.57+.4) + random()*.24;
      const root = new T.Vector3(x,.007,z);
      if (mix === "grass" || i%5 === 0) {
        for (let j=0;j<15;j++) grass.push({x,y:.007,z,heading:j*2.4+random()*.49,
          tilt:-.10-random()*1.05,width:.012+random()*.023,length:(.28+random()*.46)*patch,
          tint:reeds[Math.floor(random()*reeds.length)]});
        for (let j=0;j<(i%3===0 ? 2 : 1);j++) {
          const tip = root.clone().add(new T.Vector3((random()-.5)*.24,(.48+random()*.39)*patch,(random()-.5)*.22));
          segment(root,tip,.004);
          pose.position.copy(tip);
          pose.scale.set(.014,.057+random()*.040,.011);
          pose.updateMatrix();
          heads.push(pose.matrix.clone());
        }
      } else {
        for (let j=0;j<4;j++) {
          const a = random()*Math.PI*2;
          const reach = .12+random()*.14;
          const tip = root.clone().add(new T.Vector3(Math.sin(a)*reach,
            (mix==="herb" ? .19+random()*.21 : .37+random()*.40)*patch,Math.cos(a)*reach));
          segment(root,tip,.006);
          for (let k=1;k<=7;k++) {
            const joint = root.clone().lerp(tip,.20+.80*k/7);
            for (const side of [0, Math.PI]) shrub.push({x:joint.x,y:joint.y,z:joint.z,
              heading:a+k*1.37+side,tilt:-.44+random()*.58,width:.024+random()*.039,
              length:.075+random()*.104,tint:greens[Math.floor(random()*greens.length)]});
          }
        }
      }
    }
    // Shoots root just inside the rim, cross it and hang over the outer face.
    if (mix !== "grass") {
      const trails = Math.floor(length*4);
      for (let i=0;i<trails;i++) {
        const side = i%3===0 ? 1 : -1;
        const z = (random()-.5)*(length-.22);
        const a = new T.Vector3(side*(width/2-.07),.02,z);
        const b = new T.Vector3(side*(width/2+.027),.055,z+.035);
        const c = new T.Vector3(side*(width/2+.065),-.12-random()*.21,z+random()*.16);
        segment(a,b,.004);
        segment(b,c,.003);
        for (let k=0;k<12;k++) {
          const joint = b.clone().lerp(c,k/11);
          shrub.push({x:joint.x,y:joint.y,z:joint.z,heading:side*1.53+(k%2 ? .95 : -.95),
            tilt:.55+random()*.54,width:.034+random()*.026,length:.072+random()*.047,
            tint:greens[k%greens.length]});
        }
      }
    }
    if (grass.length) leaves(group,lance,grass);
    if (shrub.length) leaves(group,smallLeaf,shrub);
    for (const [matrices,geometry,surface] of [[stems,twig,bark],[heads,seedHead,straw]]) {
      if (!matrices.length) continue;
      const batch = new T.InstancedMesh(geometry,surface,matrices.length);
      matrices.forEach((matrix,i)=>batch.setMatrixAt(i,matrix));
      batch.castShadow = batch.receiveShadow = true;
      group.add(batch);
    }
  }
  return { indoor, terrace };
};
