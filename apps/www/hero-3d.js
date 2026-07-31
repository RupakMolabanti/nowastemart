/**
 * Medium Three.js hero: floating near-expiry “packs” with pointer / tilt parallax.
 * Falls back silently if WebGL is unavailable or reduced-motion is preferred.
 */
import * as THREE from "three";

const GOLD = 0xd4af5a;
const GOLD_BRIGHT = 0xf0d78c;
const CREAM = 0xf4f1ea;
const DEEP = 0x060608;

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function createPackMaterial(color, metalness, roughness) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    envMapIntensity: 0.8,
  });
}

function buildScene(root) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(DEEP, 0.045);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
  camera.position.set(0, 0.35, 7.2);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  root.appendChild(renderer.domElement);

  const ambient = new THREE.AmbientLight(0x2a2620, 0.55);
  scene.add(ambient);

  const key = new THREE.DirectionalLight(CREAM, 1.15);
  key.position.set(4, 6, 5);
  scene.add(key);

  const rim = new THREE.DirectionalLight(GOLD_BRIGHT, 0.65);
  rim.position.set(-5, 2, -3);
  scene.add(rim);

  const goldPoint = new THREE.PointLight(GOLD, 2.2, 18, 2);
  goldPoint.position.set(2.5, 1.2, 3);
  scene.add(goldPoint);

  const group = new THREE.Group();
  scene.add(group);

  const mats = {
    gold: createPackMaterial(GOLD, 0.72, 0.28),
    bright: createPackMaterial(GOLD_BRIGHT, 0.55, 0.35),
    cream: createPackMaterial(CREAM, 0.12, 0.55),
    dark: createPackMaterial(0x1a1816, 0.35, 0.55),
  };

  /** Soft “grocery pack” primitives — abstract, on-brand, no heavy assets. */
  const items = [
    { geo: new THREE.BoxGeometry(1.15, 1.45, 0.55), mat: mats.dark, pos: [2.4, 0.2, -0.4], rot: [0.15, -0.4, 0.08] },
    { geo: new THREE.BoxGeometry(0.95, 0.7, 0.95), mat: mats.gold, pos: [3.5, -0.85, 0.6], rot: [0.2, 0.55, -0.1] },
    { geo: new THREE.CylinderGeometry(0.42, 0.42, 1.1, 28), mat: mats.bright, pos: [1.55, -1.1, 0.9], rot: [0.1, 0, 0.2] },
    { geo: new THREE.TorusGeometry(0.55, 0.14, 16, 48), mat: mats.gold, pos: [3.1, 1.15, -0.2], rot: [0.9, 0.2, 0.4] },
    { geo: new THREE.SphereGeometry(0.38, 28, 28), mat: mats.cream, pos: [4.2, 0.45, -0.8], rot: [0, 0, 0] },
    { geo: new THREE.BoxGeometry(0.7, 0.7, 0.7), mat: mats.bright, pos: [2.0, 1.35, 0.5], rot: [0.4, 0.7, 0.2] },
    { geo: new THREE.CylinderGeometry(0.28, 0.34, 0.85, 6), mat: mats.dark, pos: [4.0, -0.2, 1.1], rot: [0.3, 0.5, 0.1] },
  ];

  const meshes = items.map((item, i) => {
    const mesh = new THREE.Mesh(item.geo, item.mat);
    mesh.position.set(...item.pos);
    mesh.rotation.set(...item.rot);
    mesh.userData = {
      base: mesh.position.clone(),
      phase: i * 0.85,
      spin: 0.12 + (i % 3) * 0.05,
    };
    group.add(mesh);
    return mesh;
  });

  // Soft ground disc for depth cue (right side)
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(4.2, 48),
    new THREE.MeshStandardMaterial({
      color: 0x0c0b10,
      metalness: 0.2,
      roughness: 0.9,
      transparent: true,
      opacity: 0.55,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(2.8, -1.85, 0.2);
  group.add(floor);

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const tilt = { x: 0, y: 0 };

  function onPointer(e) {
    const rect = root.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointer.tx = nx;
    pointer.ty = ny;
  }

  function onLeave() {
    pointer.tx = 0;
    pointer.ty = 0;
  }

  const track = root.closest(".hero") || root;
  track.addEventListener("pointermove", onPointer, { passive: true });
  track.addEventListener("pointerleave", onLeave);

  let orientHandler = null;
  if (window.DeviceOrientationEvent && window.matchMedia("(pointer: coarse)").matches) {
    orientHandler = (e) => {
      const beta = e.beta ?? 0; // -180..180 front-back
      const gamma = e.gamma ?? 0; // -90..90 left-right
      tilt.x = Math.max(-1, Math.min(1, gamma / 35));
      tilt.y = Math.max(-1, Math.min(1, (beta - 45) / 40));
    };
    window.addEventListener("deviceorientation", orientHandler, { passive: true });
  }

  function resize() {
    const w = root.clientWidth || window.innerWidth;
    const h = root.clientHeight || window.innerHeight;
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  resize();
  window.addEventListener("resize", resize, { passive: true });

  let running = true;
  let raf = 0;
  const clock = new THREE.Clock();

  const io = new IntersectionObserver(
    (entries) => {
      running = entries.some((en) => en.isIntersecting);
      if (running && !raf) raf = requestAnimationFrame(tick);
    },
    { threshold: 0.05 }
  );
  io.observe(root);

  function tick() {
    raf = 0;
    if (!running) return;

    const t = clock.getElapsedTime();
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;

    const px = pointer.x * 0.7 + tilt.x * 0.45;
    const py = pointer.y * 0.5 + tilt.y * 0.35;

    group.rotation.y = px * 0.35;
    group.rotation.x = -py * 0.22;
    group.position.x = px * 0.25;
    group.position.y = -py * 0.15;

    for (const mesh of meshes) {
      const { base, phase, spin } = mesh.userData;
      mesh.position.y = base.y + Math.sin(t * 0.7 + phase) * 0.18;
      mesh.rotation.y += spin * 0.012;
      mesh.rotation.x += spin * 0.004;
    }

    goldPoint.intensity = 1.8 + Math.sin(t * 1.1) * 0.35;
    camera.lookAt(1.6 + px * 0.3, py * 0.15, 0);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  }

  raf = requestAnimationFrame(tick);

  return function dispose() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    io.disconnect();
    window.removeEventListener("resize", resize);
    track.removeEventListener("pointermove", onPointer);
    track.removeEventListener("pointerleave", onLeave);
    if (orientHandler) window.removeEventListener("deviceorientation", orientHandler);
    renderer.dispose();
    if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    group.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry?.dispose?.();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
        else obj.material?.dispose?.();
      }
    });
  };
}

export function initHero3d() {
  const root = document.getElementById("hero-3d");
  if (!root || prefersReducedMotion()) return null;

  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (!gl) return null;
    return buildScene(root);
  } catch {
    return null;
  }
}
