import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

/** Merge collider meshes into one static BVH. Feet position p, radius r, height h; lift = gap under the capsule (step height). */
export function buildCollider(meshes) {
  const pts = [], v = new THREE.Vector3(), surfaces = [];
  for (const m of meshes) {
    m.updateWorldMatrix(true, false);
    surfaces.push({ from: pts.length / 3, name: /_(wood|metal|concrete|sand|grass|tile)/i.exec(m.name)?.[1].toLowerCase() || 'concrete' });
    const g = m.geometry, at = g.attributes.position, ix = g.index;
    for (let i = 0; i < (ix ? ix.count : at.count); i++) {
      v.fromBufferAttribute(at, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld);
      pts.push(v.x, v.y, v.z);
    }
  }
  const bvh = new MeshBVH(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)));
  const seg = new THREE.Line3(), box = new THREE.Box3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  const OFF = [[0, 0]];
  for (let i = 0; i < 8; i++) OFF.push([Math.cos(i * Math.PI / 4) * 0.29, Math.sin(i * Math.PI / 4) * 0.29]);

  function cast(p, r, h, lift, onHit) {
    seg.start.set(p.x, p.y + lift + r, p.z);
    seg.end.set(p.x, Math.max(p.y + h - r, seg.start.y), p.z);
    box.makeEmpty().expandByPoint(seg.start).expandByPoint(seg.end).expandByScalar(r);
    return bvh.shapecast({
      intersectsBounds: (bb) => bb.intersectsBox(box),
      intersectsTriangle: (tri) => {
        const d = tri.closestPointToSegment(seg, a, b);
        if (d >= r - 1e-4) return false;
        n.subVectors(b, a);
        if (n.lengthSq() < 1e-10) tri.getNormal(n);
        return onHit(n.normalize(), r - d);
      },
    });
  }

  return {
    /** footstep surface under a point, from the collision mesh name */
    surfaceAt(p) {
      const hit = bvh.raycastFirst(new THREE.Ray(new THREE.Vector3(p.x, p.y + 0.5, p.z), new THREE.Vector3(0, -1, 0)), THREE.DoubleSide);
      return hit ? surfaces.findLast((s) => s.from <= hit.face.a).name : 'concrete';
    },
    raycast(origin, dir, far) {
      const hit = bvh.raycastFirst(new THREE.Ray(origin, dir), THREE.DoubleSide);
      return hit && hit.distance <= far ? hit : null;
    },
    blocked: (p, r, h, lift) => cast(p, r, h, lift, (_, depth) => depth > 0.01),
    /** Push p out of the geometry. In the air, floors and ceilings push vertically; everything else sideways. */
    push(p, r, h, lift, air) {
      const res = { floor: false, ceiling: false };
      cast(p, r, h, lift, (nn, depth) => {
        let x = 0, y = 0, z = 0;
        if (air && Math.abs(nn.y) >= 0.707) { y = depth / nn.y; if (nn.y > 0) res.floor = true; else res.ceiling = true; }
        else {
          const l2 = nn.x * nn.x + nn.z * nn.z;
          if (l2 < 0.01) return false;
          x = nn.x * depth / l2; z = nn.z * depth / l2;
        }
        p.x += x; p.y += y; p.z += z;
        for (const q of [seg.start, seg.end, box.min, box.max]) { q.x += x; q.y += y; q.z += z; }
        return false;
      });
      return res;
    },
    /** Highest walkable (≤45°) surface within ±step of the feet, or null. */
    ground(p, step) {
      let best = null;
      for (const [dx, dz] of OFF) {
        ray.origin.set(p.x + dx, p.y + step + 0.01, p.z + dz);
        const hit = bvh.raycastFirst(ray, THREE.DoubleSide);
        if (hit && hit.distance <= 2 * step + 0.02 && Math.abs(hit.face.normal.y) >= 0.707 && (best === null || hit.point.y > best)) best = hit.point.y;
      }
      return best;
    },
  };
}
