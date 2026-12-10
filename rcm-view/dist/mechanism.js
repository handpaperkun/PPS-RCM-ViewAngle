/* All coordinates are in mm in the azimuth rotor's local frame. Place the raw
   3MF vertices directly; they include their original offsets on the print bed. */
(() => {
  'use strict';
  const T = window.THREE;
  const vec = (x, y, z) => new T.Vector3(x, y, z);
  const up = vec(0, 0, 1), down = vec(0, 0, -1);
  const span = Math.hypot(30, 50);
  const crossLink = vec(30 / span, -50 / span, 0);
  const crossSide = vec(-crossLink.y, crossLink.x, 0);
  const assemblyBasis = new T.Matrix4();
  const offsets = {
    '01':[0, 20, -30], '02':[-28, 20, 40],
    '03':[-28, 0, -15], '04':[12, 0, 28],
    '05':[18, 12, -58], '06':[-18, -12, -82],
    '07':[20, -16, 18], '08':[24, -25, 43], '09':[26, -42, 73],
    '11':[24, -5, 44], '12':[26, 12, 76]
  };
  function displaced(p, offset, amount) {
    return p.clone().addScaledVector(vec(...offset), amount);
  }
  function locate(mesh, source, target, x, y, z) {
    if (!mesh) return;
    mesh.quaternion.setFromRotationMatrix(assemblyBasis.makeBasis(x, y, z));
    mesh.position.copy(target).sub(source.clone().applyQuaternion(mesh.quaternion));
  }
  function update(meshes, theta, explode = 0) {
    const direction = vec(Math.sin(theta), Math.cos(theta), 0);
    const side = vec(-direction.y, direction.x, 0);
    const reverseSide = side.clone().negate();
    const atRadius = distance => direction.clone().multiplyScalar(distance);
    const lensFront = atRadius(100);
    // Seven parallel pin axes. Points lie at the mid-plane of each bearing pair.
    const O = vec(-60, 100, -27), A = vec(-30, 50, -38.9);
    const joints = {O, A,
      F: O.clone().add(atRadius(60)), B: O.clone().add(atRadius(100)),
      C: A.clone().add(atRadius(100)), E:lensFront.clone(), H:atRadius(60)};
    for (const id of ['F', 'B', 'E', 'H']) joints[id].z = -38.9;
    for (const [id, shift] of [['01', [-171,10.85,-93]], ['02', [-177,20.5,-33.1]]]) {
      if (!meshes[id]) continue;
      meshes[id].quaternion.identity();
      meshes[id].position.copy(displaced(vec(...shift), offsets[id], explode));
    }
    function set(id, source, target, x, y, z) {
      locate(meshes[id], vec(...source), displaced(target, offsets[id], explode), x, y, z);
    }
    const zAt = (p, z) => vec(p.x, p.y, z);
    // 03 prints horn face upward. In the machine that face looks down at the servo.
    set('03', [79,128,0], zAt(O,-32.8), direction,reverseSide,down);
    set('04', [78,128,0], zAt(A,-45), direction,side,up);
    set('05', [128-span,128,0], zAt(joints.B,-57.3), crossLink,crossSide,up);
    set('06', [128-span,128,0], zAt(joints.F,-57.3), crossLink,crossSide,up);
    set('07', [90,128,0], zAt(joints.H,-45), direction,side,up);
    // Collar bores are coaxial with the measured lens. The lower saddles were
    // printed on an end face, while the two caps were printed upside down.
    set('08', [123.1,128,0], atRadius(102), down,side,direction);
    set('11', [123.1,128,0], atRadius(116), down,side,direction);
    set('09', [122,128,8.5], atRadius(102), direction,reverseSide,down);
    set('12', [121.45,128,8.5], atRadius(116), direction,reverseSide,down);
    if (meshes.hardware) {
      const {lens, servo, horn, pins} = meshes.hardware.userData;
      lens.position.copy(displaced(lensFront,[26,-30,57],explode));
      lens.quaternion.setFromUnitVectors(vec(0,1,0), direction);
      servo.position.copy(displaced(zAt(O,-93),[-34,0,-77],explode));
      horn.position.copy(displaced(zAt(O,-61),[-30,0,-43],explode));
      horn.rotation.z = -theta;
      for (const [id, pin] of Object.entries(pins)) {
        const groupId = {O:'02',A:'04',F:'03',B:'03',C:'04',E:'07',H:'07'}[id];
        pin.position.copy(displaced(joints[id], offsets[groupId], explode));
        // Axial separation reveals two bearings and the three printed spacers.
        for (const child of pin.children) {
          child.position.z = child.userData.z + child.userData.travel * explode;
        }
      }
    }
    return {direction, lensFront, joints};
  }

  function createHardware() {
    const group = new T.Group();
    const material = (color, metalness = .56) =>
      new T.MeshStandardMaterial({color, metalness, roughness: .39});
    const steel=material(0xb9c7ce), dark=material(0x435157),
      glass=material(0x419aab,.36), spacer=material(0xbaad91,.12);
    const metallicBody=material(0x768487), servoBody=material(0x455458,.23);
    function cylinder(parent, r, length, y, mat, sides=32) {
      const piece=new T.Mesh(new T.CylinderGeometry(r,r,length,sides),mat);
      piece.position.y=y; parent.add(piece);
      return piece;
    }
    function zCylinder(parent, radius, height, x, y, z, mat, sides) {
      const mesh=cylinder(parent,radius,height,0,mat,sides);
      mesh.rotation.x=Math.PI/2;mesh.position.set(x,y,z);
      return mesh;
    }
    const lens=new T.Group(), servo=new T.Group(), horn=new T.Group();
    // A–B, B–C, C–D and D–E use the V3.14 measured station lengths.
    cylinder(lens,4.9,7,3.5,metallicBody);
    cylinder(lens,6.05/Math.cos(Math.PI/6),4.15,9.075,steel,6);
    cylinder(lens,5,7.30,14.80,dark);
    cylinder(lens,3.5,8.25,22.575,steel);
    cylinder(lens,3.6,.16,-.01,glass);
    // Servo body height is illustrative. Ear pitch and horn contact plane are
    // set from the print interfaces. The drive shaft is 10 mm off body centre.
    const body=new T.Mesh(new T.BoxGeometry(39.6,19.6,32),servoBody);
    body.position.set(-10,0,-1);servo.add(body);
    const face=new T.Mesh(new T.BoxGeometry(39.6,19.6,4),dark);
    face.position.set(-10,0,17);servo.add(face);
    for (const x of [-34.75,14.75]) {
      const ear=new T.Mesh(new T.BoxGeometry(9,19.8,2.2),metallicBody);
      ear.position.set(x,0,13.6);servo.add(ear);
      for(const y of [-5,5]) zCylinder(servo,2.5,1.4,x,y,15.4,steel);
    }
    zCylinder(servo,6.2,10,0,0,24,dark);
    zCylinder(horn,13.5,2.6,0,0,-1.3,steel);
    zCylinder(horn,5.8,3.2,0,0,-4.2,metallicBody);
    const pins={};
    function annulus(outer,inner,thickness) {
      const outline=new T.Shape();outline.absarc(0,0,outer,0,2*Math.PI,false);
      const hole=new T.Path();hole.absarc(0,0,inner,0,2*Math.PI,true);outline.holes.push(hole);
      const geo=new T.ExtrudeGeometry(outline,{depth:thickness,bevelEnabled:false,curveSegments:20});
      geo.translate(0,0,-thickness/2);
      return geo;
    }
    const bearingGeo=annulus(8,2.5,5), sideGeo=annulus(3.5,2.6,1);
    const separatorGeo=annulus(3.5,2.6,2);
    for (const id of ['O','A','F','B','C','E','H']) {
      const pin = new T.Group();pins[id]=pin;group.add(pin);
      function add(piece,z,travel) {
        piece.position.z=z;piece.userData={z,travel};pin.add(piece);
      }
      for(const sign of [-1,1]) {
        add(new T.Mesh(bearingGeo,steel),sign*3.5,sign*5);
        add(new T.Mesh(sideGeo,spacer),sign*6.5,sign*10);
      }
      add(new T.Mesh(separatorGeo,spacer),0,0);
      const axle=zCylinder(pin,2.5,25,0,0,0,dark);
      add(axle,-5.9,-22);
      add(zCylinder(pin,4.2,3,0,0,0,steel),-19.9,-22);
      add(zCylinder(pin,1.98,7.2,0,0,0,dark),10.2,-22);
      add(zCylinder(pin,3.5/Math.cos(Math.PI/6),3.2,0,0,0,steel,6),8.6,16);
    }
    group.add(lens,servo,horn);group.userData={lens,servo,horn,pins};
    return group;
  }
  window.RCM = {update, createHardware};
})();
