// Live 3D hero: glossy letter blocks float around a tilted ring.
// Built with three.js (MIT license). All textures are drawn in code.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const FACES = [
  ['#FF5B2E', '#FFF8EF'],
  ['#00BFA6', '#1C0F3A'],
  ['#FFC83D', '#1C0F3A'],
  ['#8B5CF6', '#FFF8EF'],
  ['#38BDF8', '#1C0F3A'],
  ['#F472B6', '#1C0F3A'],
];

function letterTexture(letter, bg, fg) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = bg;
  x.fillRect(0, 0, 256, 256);
  // soft inner frame so each face reads as a tile
  x.strokeStyle = 'rgba(28,15,58,0.22)';
  x.lineWidth = 10;
  x.strokeRect(5, 5, 246, 246);
  x.fillStyle = fg;
  x.font = '700 186px "Fredoka", "Arial Rounded MT Bold", Arial, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(letter, 128, 142);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Returns a stop() function, or null when WebGL is not available.
export function startHero(canvas) {
  if (!canvas) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) {
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120);
  camera.position.set(0, 0.3, 10.2);

  scene.add(new THREE.AmbientLight('#ffffff', 0.85));
  const key = new THREE.DirectionalLight('#fff4e0', 1.9);
  key.position.set(4, 6, 8);
  scene.add(key);
  const rimA = new THREE.PointLight('#FF5B2E', 60, 40);
  rimA.position.set(-6, -4, 5);
  scene.add(rimA);
  const rimB = new THREE.PointLight('#00BFA6', 50, 40);
  rimB.position.set(6, 4, 4);
  scene.add(rimB);
  const rimC = new THREE.PointLight('#FFC83D', 40, 40);
  rimC.position.set(0, 7, -4);
  scene.add(rimC);

  // Star dust
  const dustCount = 260;
  const dustGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 24;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 16;
    pos[i * 3 + 2] = -2 - Math.random() * 14;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: '#fff8ef', size: 0.07, transparent: true, opacity: 0.65, depthWrite: false }));
  scene.add(dust);

  // Letter blocks
  const group = new THREE.Group();
  group.rotation.x = 0.24;
  group.rotation.z = -0.1;
  scene.add(group);

  const words = ['S', 'E', 'N', 'S', 'E', 'A', 'B', 'L', 'E'];
  const cubes = [];
  const geo = new RoundedBoxGeometry(1.44, 1.44, 1.44, 4, 0.24);
  words.forEach((ch, i) => {
    const face = FACES[i % FACES.length];
    const tex = letterTexture(ch, face[0], face[1]);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.05 });
    const mesh = new THREE.Mesh(geo, mat);
    const a = (i / words.length) * Math.PI * 2;
    const radius = 3.15 + (i % 2) * 0.55;
    mesh.position.set(Math.cos(a) * radius, Math.sin(a * 2) * 0.85 + (i % 3 - 1) * 0.35, Math.sin(a) * radius * 0.55);
    mesh.rotation.set((i * 0.7) % Math.PI, (i * 1.3) % Math.PI, (i * 0.4) % Math.PI);
    const scale = i % 3 === 0 ? 1.16 : (i % 3 === 1 ? 0.86 : 1);
    mesh.scale.setScalar(scale);
    mesh.userData = { baseY: mesh.position.y, phase: i * 0.8, spin: (i % 2 ? 1 : -1) * (0.18 + (i % 4) * 0.05), base: scale };
    group.add(mesh);
    cubes.push(mesh);
  });

  // Centre orb
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.82, 48, 48),
    new THREE.MeshStandardMaterial({ color: '#FFC83D', roughness: 0.16, metalness: 0.25, emissive: '#FF9F1C', emissiveIntensity: 0.28 })
  );
  group.add(orb);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.5, 0.035, 16, 90),
    new THREE.MeshStandardMaterial({ color: '#FFF8EF', roughness: 0.4, metalness: 0.2 })
  );
  ring.rotation.x = Math.PI / 2.25;
  group.add(ring);

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    pointer.tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
    pointer.ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
  };
  window.addEventListener('pointermove', onMove, { passive: true });

  const resize = () => {
    const host = canvas.parentElement;
    const r = host ? host.getBoundingClientRect() : { width: 0, height: 0 };
    const w = Math.max(1, r.width);
    const hgt = Math.max(1, r.height);
    renderer.setSize(w, hgt, false);
    camera.aspect = w / hgt;
    camera.updateProjectionMatrix();
  };
  resize();
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement);
  }

  let visible = true;
  let io = null;
  if (typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; }, { threshold: 0.02 });
    io.observe(canvas);
  }

  let raf = 0;
  let stopped = false;
  const clock = new THREE.Clock();
  let t = 0;

  const frame = () => {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, clock.getDelta());
    if (!visible) return;
    t += dt;
    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;

    group.rotation.y = t * 0.16 + pointer.x * 0.45;
    group.rotation.x = 0.24 - pointer.y * 0.22;
    cubes.forEach((m) => {
      const d = m.userData;
      m.position.y = d.baseY + (reduceMotion ? 0 : Math.sin(t * 1.1 + d.phase) * 0.22);
      m.rotation.y += dt * d.spin;
      m.rotation.x += dt * d.spin * 0.35;
      const pulse = reduceMotion ? 1 : 1 + Math.sin(t * 1.6 + d.phase) * 0.035;
      m.scale.setScalar(d.base * pulse);
    });
    orb.position.y = reduceMotion ? 0 : Math.sin(t * 1.4) * 0.12;
    ring.rotation.z = t * 0.35;
    dust.rotation.y = t * 0.012;
    camera.position.x = pointer.x * 0.55;
    camera.position.y = 0.3 - pointer.y * 0.4;
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  };
  frame();

  return function stop() {
    stopped = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('pointermove', onMove);
    if (ro) ro.disconnect();
    if (io) io.disconnect();
    cubes.forEach((m) => { m.material.map.dispose(); m.material.dispose(); });
    geo.dispose();
    scene.traverse((o) => { if (o.geometry && o.geometry !== geo) o.geometry.dispose(); });
    renderer.dispose();
  };
}
