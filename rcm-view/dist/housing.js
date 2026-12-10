/* V3.17 housing in millimetres, reconstructed from the concentric arcs,
   quadrant planes and matching bolt centres on the original print plates. */
(() => {
  'use strict';
  const T = window.THREE;
  const rotation = (x, y, z) => new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(...x), new T.Vector3(...y), new T.Vector3(...z))
  );
  const front = rotation([0,0,1], [1,0,0], [0,1,0]);
  const rear = rotation([0,0,1], [-1,0,0], [0,-1,0]);
  const flat = new T.Quaternion();
  const target = rotation([1,0,0], [0,0,-1], [0,1,0]);
  // Print origin offset in assembly coordinates, followed by explosion offset.
  const placements = {
    S01: [front, [-128,-1,-128],        [0,-115,0]],
    S02: [front, [-211.075,10.3,-44.925],[-104,-42,94]],
    S03: [front, [-211.075,10.3,-218.075],[-104,-42,-94]],
    S04: [front, [-44.925,10.3,-218.075],[104,-42,-94]],
    S05: [front, [-44.925,10.3,-44.925],[104,-42,94]],
    S06: [rear, [44.925,250,-44.925],   [-104,52,94]],
    S07: [rear, [44.925,311,-193],      [-104,52,-94]],
    S08: [rear, [211.075,311,-193],     [104,52,-94]],
    S09: [rear, [211.075,250,-44.925],  [104,52,94]],
    S10: [target, [-123.5,-2,128],      [0,-163,0]],
    M01: [front, [-128,311,-85],        [-34,112,24]],
    // The second identical tie has no confirmed mounting hole pair on this
    // revision. The viewer shows it as a loose item only in the exploded view.
    M02: [front, [-128,311,-85],        [34,112,50]],
    C01: [flat, [-128,170,-180],        [0,47,-38]],
    C02: [flat, [-128,195,-87],         [0,97,6]]
  };

  function place(meshes, explode = 0) {
    for (const [id, [orientation, offset, travel]] of Object.entries(placements)) {
      const mesh = meshes[id];
      if (!mesh) continue;
      mesh.quaternion.copy(orientation);
      mesh.position.set(offset[0]+travel[0]*explode, offset[1]+travel[1]*explode, offset[2]+travel[2]*explode);
    }
    if (meshes.M02) meshes.M02.userData.unplaced = true;
  }

  // The drive kit is absent from the print archive. This envelope uses its
  // documented disc diameters and face stations, without an inferred motor body.
  function makeTurntable() {
    const assembly = new T.Group();
    assembly.name = '金属转台（简化外形）';
    const rotor = new T.Group(), frame = new T.Group(), posts = new T.Group();
    assembly.add(rotor, frame, posts);
    const metal = (color) => new T.MeshStandardMaterial({color, metalness:.48, roughness:.43});
    const silver = metal(0xaebdc2), graphite = metal(0x5c6c72), bronze = metal(0xba9965);

    function disc(parent, radius, station, thickness, holes, material) {
      const outline = new T.Shape();
      outline.absarc(0,0,radius,0,2*Math.PI,false);
      for (const [x,z,r] of holes) {
        const hole = new T.Path();
        hole.absarc(x,-z,r,0,2*Math.PI,true);
        outline.holes.push(hole);
      }
      const plate = new T.Mesh(new T.ExtrudeGeometry(outline, {
        depth:thickness, bevelEnabled:false, curveSegments:48
      }), material);
      plate.rotation.x = -Math.PI/2;
      plate.position.y = station;
      parent.add(plate);
    }

    const originalScrews = [];
    for (const x of [-25.1025,25.1025]) for (const z of [-25.1025,25.1025]) {
      originalScrews.push([x,z,2.1]);
      const head = new T.Mesh(new T.CylinderGeometry(4,4,2.6,24), graphite);
      head.position.set(x,238.7,z);
      rotor.add(head);
    }
    const bracketHoles = [];
    for (const x of [-10,0]) for (const z of [-24.15,24.15]) bracketHoles.push([x,z,2.2]);
    disc(rotor,40,240,2,[...originalScrews,...bracketHoles], silver);
    disc(frame,60,252,2,[[0,0,43]], silver);
    disc(frame,51,254,14,[[0,0,37]], graphite);
    disc(frame,60,268,2,[[0,0,28]], silver);
    // Rear case mounting holes are on a 70 x 70 mm square (S07/S08).
    // Only the support spans are illustrated; thread and kit internals are unspecified.
    for (const x of [-35,35]) for (const z of [-35,35]) {
      const post = new T.Mesh(new T.CylinderGeometry(3.4,3.4,33,6), bronze);
      post.position.set(x,286.5,z); posts.add(post);
    }
    assembly.userData.sections = {rotor, frame, posts};
    return assembly;
  }

  function poseTurntable(assembly, azimuth = 0, explode = 0) {
    const {rotor, frame, posts} = assembly.userData.sections;
    rotor.rotation.y = azimuth;
    rotor.position.y = 12*explode;
    frame.position.y = 40*explode;
    posts.position.y = 64*explode;
  }
  window.RCMHousing = {place, makeTurntable, poseTurntable};
})();
