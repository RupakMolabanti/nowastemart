/**
 * Cinematic particle hero (agency-site style): gold-core orb of drifting
 * particles that react to the cursor and orbit on drag. Brand-aligned for NoWasteMart.
 * Three.js is loaded lazily from the CDN so first paint does not wait on it.
 */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const GOLD = 0xd4af5a;
const GOLD_BRIGHT = 0xf0d78c;
const CREAM = 0xf4f1ea;
const DEEP = 0x060608;

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isMobile() {
  return window.matchMedia("(max-width: 720px), (pointer: coarse)").matches;
}

function buildScene(mount, hintEl) {
  const mobile = isMobile();
  // Keep particle counts modest — Basic client devices and the marketing CDN path
  // were spending seconds compiling a 5k-particle scene before the page felt ready.
  const count = mobile ? 700 : 1600;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(DEEP, 0.055);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 0.15, 6.2);

  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.1 : 1.35));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  mount.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0x1a1814, 0.35));
  const key = new THREE.DirectionalLight(CREAM, 0.55);
  key.position.set(-3, 4, 5);
  scene.add(key);

  const root = new THREE.Group();
  // Bias orb to the right so copy on the left stays clear
  root.position.set(mobile ? 0.15 : 1.55, 0.05, 0);
  scene.add(root);

  // Glowing core
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 32, 32),
    new THREE.MeshBasicMaterial({
      color: GOLD_BRIGHT,
      transparent: true,
      opacity: 0.95,
    })
  );
  root.add(core);

  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 32, 32),
    new THREE.MeshBasicMaterial({
      color: GOLD,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    })
  );
  root.add(halo);

  const softGlow = new THREE.PointLight(GOLD_BRIGHT, 3.2, 12, 2);
  softGlow.position.set(0, 0, 0);
  root.add(softGlow);

  // Particle shell — organic sphere with slight noise
  const positions = new Float32Array(count * 3);
  const base = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  const cGold = new THREE.Color(GOLD);
  const cBright = new THREE.Color(GOLD_BRIGHT);
  const cCream = new THREE.Color(CREAM);

  for (let i = 0; i < count; i++) {
    // Fibonacci-ish sphere distribution with radius jitter
    const t = i / count;
    const y = 1 - 2 * t;
    const radius = Math.sqrt(1 - y * y);
    const theta = i * 2.399963;
    const r = 1.55 + (Math.random() - 0.5) * 0.55 + Math.sin(t * 12) * 0.08;
    const x = Math.cos(theta) * radius * r;
    const z = Math.sin(theta) * radius * r;
    const yy = y * r * 1.05;

    base[i * 3] = x;
    base[i * 3 + 1] = yy;
    base[i * 3 + 2] = z;
    positions[i * 3] = x;
    positions[i * 3 + 1] = yy;
    positions[i * 3 + 2] = z;
    phases[i] = Math.random() * Math.PI * 2;
    sizes[i] = 0.6 + Math.random() * 1.4;

    const mix = Math.random();
    const col = mix > 0.72 ? cBright : mix > 0.35 ? cGold : cCream;
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

  // Soft circular particle via canvas texture
  const sprite = document.createElement("canvas");
  sprite.width = 64;
  sprite.height = 64;
  const ctx = sprite.getContext("2d");
  const grd = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.35, "rgba(255,255,255,0.55)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(sprite);

  const points = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: mobile ? 0.045 : 0.038,
      map: tex,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    })
  );
  root.add(points);

  // Outer sparse drift field
  const outerCount = mobile ? 80 : 180;
  const outerPos = new Float32Array(outerCount * 3);
  for (let i = 0; i < outerCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    const rr = 2.6 + Math.random() * 2.2;
    outerPos[i * 3] = rr * Math.sin(phi) * Math.cos(theta);
    outerPos[i * 3 + 1] = rr * Math.sin(phi) * Math.sin(theta);
    outerPos[i * 3 + 2] = rr * Math.cos(phi);
  }
  const outerGeo = new THREE.BufferGeometry();
  outerGeo.setAttribute("position", new THREE.BufferAttribute(outerPos, 3));
  const outer = new THREE.Points(
    outerGeo,
    new THREE.PointsMaterial({
      color: GOLD,
      size: 0.02,
      map: tex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    })
  );
  root.add(outer);

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const orbit = { yaw: 0.35, pitch: 0.12, tyaw: 0.35, tpitch: 0.12 };
  const drag = { active: false, lx: 0, ly: 0, moved: false };

  const track = mount.closest(".hero") || mount;

  function onMove(e) {
    const rect = track.getBoundingClientRect();
    pointer.tx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    pointer.ty = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);

    if (drag.active) {
      const dx = e.clientX - drag.lx;
      const dy = e.clientY - drag.ly;
      drag.lx = e.clientX;
      drag.ly = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
      orbit.tyaw += dx * 0.005;
      orbit.tpitch += dy * 0.004;
      orbit.tpitch = Math.max(-0.55, Math.min(0.55, orbit.tpitch));
    }
  }

  function onDown(e) {
    if (e.target.closest && e.target.closest(".hero-inner, a, button")) return;
    drag.active = true;
    drag.moved = false;
    drag.lx = e.clientX;
    drag.ly = e.clientY;
    mount.setPointerCapture?.(e.pointerId);
  }

  function onUp() {
    drag.active = false;
  }

  function onLeave() {
    pointer.tx *= 0.4;
    pointer.ty *= 0.4;
    drag.active = false;
  }

  track.addEventListener("pointermove", onMove, { passive: true });
  track.addEventListener("pointerdown", onDown);
  track.addEventListener("pointerup", onUp);
  track.addEventListener("pointercancel", onUp);
  track.addEventListener("pointerleave", onLeave);

  if (hintEl) {
    hintEl.hidden = false;
    hintEl.textContent = "Drag to orbit · move to disturb the field";
    const fade = function () {
      hintEl.classList.add("is-faded");
    };
    track.addEventListener("pointerdown", fade, { once: true });
  }

  function resize() {
    const w = mount.clientWidth || window.innerWidth;
    const h = mount.clientHeight || window.innerHeight;
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  resize();
  window.addEventListener("resize", resize, { passive: true });

  let running = true;
  let raf = 0;
  const clock = new THREE.Clock();
  const mouse3 = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  const io = new IntersectionObserver(
    function (entries) {
      running = entries.some(function (en) {
        return en.isIntersecting;
      });
      if (running && !raf) raf = requestAnimationFrame(tick);
    },
    { threshold: 0.04 }
  );
  io.observe(mount);

  function tick() {
    raf = 0;
    if (!running) return;
    const t = clock.getElapsedTime();

    pointer.x += (pointer.tx - pointer.x) * 0.07;
    pointer.y += (pointer.ty - pointer.y) * 0.07;
    orbit.yaw += (orbit.tyaw - orbit.yaw) * 0.08;
    orbit.pitch += (orbit.tpitch - orbit.pitch) * 0.08;

    if (!drag.active) {
      orbit.tyaw += 0.0012;
    }

    root.rotation.y = orbit.yaw;
    root.rotation.x = orbit.pitch;

    // Cursor influence in local space (approx)
    mouse3.set(pointer.x * 2.2 - root.position.x * 0.3, pointer.y * 1.6, 1.2);

    const posAttr = geo.getAttribute("position");
    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      const bx = base[ix];
      const by = base[ix + 1];
      const bz = base[ix + 2];
      const breath = 1 + Math.sin(t * 0.8 + phases[i]) * 0.035;
      let px = bx * breath;
      let py = by * breath;
      let pz = bz * breath;

      // Drift filament
      py += Math.sin(t * 0.55 + phases[i]) * 0.04;
      px += Math.cos(t * 0.35 + phases[i] * 0.7) * 0.025;

      tmp.set(px, py, pz);
      const d = tmp.distanceTo(mouse3);
      if (d < 1.35) {
        const f = (1.35 - d) / 1.35;
        const push = f * f * 0.55;
        tmp.sub(mouse3).normalize().multiplyScalar(push);
        px += tmp.x;
        py += tmp.y;
        pz += tmp.z;
      }

      posAttr.array[ix] = px;
      posAttr.array[ix + 1] = py;
      posAttr.array[ix + 2] = pz;
    }
    posAttr.needsUpdate = true;

    // Outer field slow spin
    outer.rotation.y = t * 0.04;
    outer.rotation.x = Math.sin(t * 0.2) * 0.08;

    const pulse = 0.85 + Math.sin(t * 1.4) * 0.15;
    core.scale.setScalar(pulse);
    halo.scale.setScalar(0.95 + Math.sin(t * 1.1) * 0.08);
    softGlow.intensity = 2.6 + Math.sin(t * 1.3) * 0.7;

    camera.position.x = pointer.x * 0.15;
    camera.position.y = 0.15 + pointer.y * 0.1;
    camera.lookAt(root.position.x * 0.55, 0, 0);

    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  }
  raf = requestAnimationFrame(tick);

  return function dispose() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    io.disconnect();
    window.removeEventListener("resize", resize);
    track.removeEventListener("pointermove", onMove);
    track.removeEventListener("pointerdown", onDown);
    track.removeEventListener("pointerup", onUp);
    track.removeEventListener("pointercancel", onUp);
    track.removeEventListener("pointerleave", onLeave);
    tex.dispose();
    geo.dispose();
    outerGeo.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode) {
      renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
  };
}

export function initHero3d() {
  const root = document.getElementById("hero-3d");
  if (!root || prefersReducedMotion()) return null;
  const hintEl = document.getElementById("hero-hint");
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl") || probe.getContext("experimental-webgl");
    if (!gl) return null;
    return buildScene(root, hintEl);
  } catch (err) {
    return null;
  }
}