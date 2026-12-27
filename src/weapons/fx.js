import * as THREE from 'three';

/** Pooled effects: muzzle flash, tracers, bullet decals (≤64), impact sparks. */
export function createFx(scene, camera) {
  const flash = new THREE.Mesh(new THREE.CircleGeometry(0.06, 6), new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  flash.visible = false; camera.add(flash);
  const tracers = Array.from({ length: 16 }, () => {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.7 }));
    l.visible = false; l.frustumCulled = false; scene.add(l); return { l, t: 0 };
  });
  const dGeo = new THREE.CircleGeometry(0.035, 8), dMat = new THREE.MeshBasicMaterial({ color: 0x111111, polygonOffset: true, polygonOffsetFactor: -2 });
  const decals = [], N = 96, pos = new Float32Array(N * 3).fill(-999), vel = Array.from({ length: N }, () => ({ v: new THREE.Vector3(), t: 0 }));
  const sGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sparks = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0xffb040, size: 0.05 }));
  sparks.frustumCulled = false; scene.add(sparks);
  let ti = 0, di = 0, si = 0, ft = 0;
  return {
    decals,
    muzzle(local) { flash.position.copy(local); flash.rotation.z = (ft += 1) * 2.4; flash.visible = true; flash.userData.t = 0.05; },
    tracer(from, to) {
      const s = tracers[ti++ % tracers.length], a = s.l.geometry.attributes.position;
      a.setXYZ(0, from.x, from.y, from.z); a.setXYZ(1, to.x, to.y, to.z); a.needsUpdate = true;
      s.l.visible = true; s.t = 0.06;
    },
    impact(point, normal, decal = true) {
      if (decal) {
        const i = di++ % 64;
        if (!decals[i]) scene.add(decals[i] = new THREE.Mesh(dGeo, dMat));
        decals[i].position.copy(point).addScaledVector(normal, 0.004);
        decals[i].lookAt(point.clone().add(normal));
      }
      for (let k = 0; k < 6; k++) {
        const i = si++ % N;
        point.toArray(pos, i * 3);
        vel[i].v.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(2).addScaledVector(normal, 1.5);   // cosmetic only
        vel[i].t = 0.25;
      }
    },
    update(dt) {
      if (flash.visible && (flash.userData.t -= dt) <= 0) flash.visible = false;
      for (const s of tracers) if (s.l.visible && (s.t -= dt) <= 0) s.l.visible = false;
      for (let i = 0; i < N; i++) {
        const p = vel[i];
        if (p.t <= 0) continue;
        p.t -= dt; p.v.y -= 9 * dt;
        if (p.t <= 0) pos.fill(-999, i * 3, i * 3 + 3);
        else { pos[i * 3] += p.v.x * dt; pos[i * 3 + 1] += p.v.y * dt; pos[i * 3 + 2] += p.v.z * dt; }
      }
      sGeo.attributes.position.needsUpdate = true;
    },
  };
}
