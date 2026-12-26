import * as THREE from 'three';

/** Placeholder 3D backdrop for the menu: a slowly orbiting camera around a few crates and walls. */
const BOXES = [ // x, z, width, height, depth, accent?
  [0, 0, 2.2, 1.6, 2.2, 1], [4, 2, 1.6, 1.6, 1.6, 0], [-4, 3, 1.6, 1.6, 1.6, 0], [-3, -4, 2.4, 2.4, 2.4, 0],
  [5, -3, 1.6, 1.6, 1.6, 0], [2, 6, 1.6, 1.6, 1.6, 0], [-6, -1, 1.6, 1.6, 1.6, 0], [7, 4, 1.6, 1.6, 1.6, 1],
  [8, 0, 0.5, 2.4, 10, 0], [-9, -2, 0.5, 2.4, 9, 0], [0, -9, 12, 2.4, 0.5, 0], [-7, 7, 8, 2.4, 0.5, 0],
];

export function createBackdrop() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0e14);
  scene.fog = new THREE.Fog(0x0b0e14, 16, 44);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 80);
  scene.add(new THREE.HemisphereLight(0x9db4ff, 0x20242e, 1.0));
  const sun = new THREE.DirectionalLight(0xffd9a0, 2.2);
  sun.position.set(-6, 9, 4);
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120),
    new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const unit = new THREE.BoxGeometry(1, 1, 1);
  const matGrey = new THREE.MeshStandardMaterial({ color: 0x3a4254, roughness: 0.9 });
  const matAccent = new THREE.MeshStandardMaterial({ color: 0xe8a020, roughness: 0.7 });
  for (const [x, z, w, h, d, accent] of BOXES) {
    const m = new THREE.Mesh(unit, accent ? matAccent : matGrey);
    m.scale.set(w, h, d);
    m.position.set(x, h / 2, z);
    scene.add(m);
  }

  let t = 0;
  function update(dt) {
    t += dt * 0.12;
    camera.position.set(Math.cos(t) * 14, 5.5 + Math.sin(t * 0.7) * 0.8, Math.sin(t) * 14);
    camera.lookAt(0, 1.2, 0);
    camera.translateX(-2.6); // push the scene to the right, away from the menu panel
  }
  function resize(aspect) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  update(0);
  return { scene, camera, update, resize };
}
