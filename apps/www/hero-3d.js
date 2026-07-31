/**
 * Heavy Three.js hero: walkable grocery aisle, clickable near-expiry deals,
 * gold dust, pointer-look. Quality scales down on mobile / reduced motion skip.
 */
import * as THREE from "three";

const GOLD = 0xd4af5a;
const GOLD_BRIGHT = 0xf0d78c;
const CREAM = 0xf4f1ea;
const DEEP = 0x060608;
const SHELF = 0x141218;
const DEAL_LABELS = [
  "Dairy · 40% off today",
  "Bakery · bake tonight",
  "Produce · ripe & ready",
  "Pantry · best before soon",
  "Deli · evening special",
  "Frozen · clear the freezer",
];

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isMobile() {
  return window.matchMedia("(max-width: 720px), (pointer: coarse)").matches;
}

function mat(color, metalness, roughness, opts) {
  return new THREE.MeshStandardMaterial(
    Object.assign(
      {
        color: color,
        metalness: metalness,
        roughness: roughness,
      },
      opts || {}
    )
  );
}

function buildAisle(scene, quality) {
  const root = new THREE.Group();
  scene.add(root);

  const mats = {
    gold: mat(GOLD, 0.75, 0.28),
    bright: mat(GOLD_BRIGHT, 0.55, 0.32),
    cream: mat(CREAM, 0.1, 0.5),
    dark: mat(0x1c1a18, 0.3, 0.55),
    shelf: mat(SHELF, 0.25, 0.7),
    floor: mat(0x0c0b10, 0.15, 0.92, { transparent: true, opacity: 0.9 }),
  };

  // Floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 28), mats.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 4);
  root.add(floor);

  // Soft gold aisle stripe
  const stripe = new THREE.Mesh(
    new THREE.PlaneGeometry(0.35, 26),
    mat(GOLD, 0.6, 0.4, { transparent: true, opacity: 0.35 })
  );
  stripe.rotation.x = -Math.PI / 2;
  stripe.position.set(0, 0.02, 4);
  root.add(stripe);

  const deals = [];
  const shelfCount = quality === "high" ? 5 : 3;
  const packsPerShelf = quality === "high" ? 5 : 3;

  function addShelfRow(x, zStart) {
    for (let s = 0; s < shelfCount; s++) {
      const z = zStart + s * 3.4;
      const unit = new THREE.Group();
      unit.position.set(x, 0, z);

      // upright + shelves
      const upright = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.2, 1.6), mats.shelf);
      upright.position.set(0, 1.6, 0);
      unit.add(upright);

      for (let y = 0; y < 3; y++) {
        const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.55), mats.shelf);
        board.position.set(x > 0 ? -0.7 : 0.7, 0.55 + y * 0.95, 0);
        unit.add(board);

        for (let p = 0; p < packsPerShelf; p++) {
          const kind = (s + y + p) % 4;
          let geo;
          if (kind === 0) geo = new THREE.BoxGeometry(0.28, 0.42, 0.22);
          else if (kind === 1) geo = new THREE.CylinderGeometry(0.12, 0.12, 0.38, 16);
          else if (kind === 2) geo = new THREE.BoxGeometry(0.34, 0.24, 0.28);
          else geo = new THREE.SphereGeometry(0.14, 16, 16);

          const isDeal = (s + y * 2 + p) % 3 === 0;
          const packMat = isDeal ? mats.gold : kind === 3 ? mats.cream : kind === 1 ? mats.bright : mats.dark;
          const pack = new THREE.Mesh(geo, packMat.clone());
          const side = x > 0 ? -1 : 1;
          pack.position.set(side * (0.35 + (p % 3) * 0.32), 0.55 + y * 0.95 + 0.28, -0.45 + Math.floor(p / 3) * 0.45);
          pack.rotation.y = (Math.random() - 0.5) * 0.25;
          pack.userData = {
            deal: isDeal,
            label: DEAL_LABELS[(s + y + p) % DEAL_LABELS.length],
            baseScale: 1,
            pulse: Math.random() * Math.PI * 2,
          };
          if (isDeal) {
            pack.userData.emissive = pack.material;
            pack.material.emissive = new THREE.Color(GOLD);
            pack.material.emissiveIntensity = 0.25;
            deals.push(pack);
          }
          unit.add(pack);
        }
      }

      // price tag hanging on end
      const tag = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.04), mats.bright);
      tag.position.set(x > 0 ? -1.1 : 1.1, 2.4, 0);
      unit.add(tag);

      root.add(unit);
    }
  }

  addShelfRow(-2.6, -2);
  addShelfRow(2.6, -1);

  // End-cap display
  const endCap = new THREE.Group();
  endCap.position.set(0, 0, 14);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 0.35, 24), mats.shelf);
  pedestal.position.y = 0.18;
  endCap.add(pedestal);
  const heroPack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.5), mats.gold.clone());
  heroPack.position.y = 1.0;
  heroPack.material.emissive = new THREE.Color(GOLD_BRIGHT);
  heroPack.material.emissiveIntensity = 0.35;
  heroPack.userData = {
    deal: true,
    label: "Featured · save before it expires",
    baseScale: 1,
    pulse: 0,
    emissive: heroPack.material,
  };
  deals.push(heroPack);
  endCap.add(heroPack);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.04, 12, 48), mats.bright);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.4;
  endCap.add(ring);
  root.add(endCap);

  // Ceiling light bars
  if (quality === "high") {
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, 0.06, 0.2),
        mat(CREAM, 0.1, 0.4, { emissive: CREAM, emissiveIntensity: 0.45 })
      );
      bar.position.set(0, 3.4, i * 3.5);
      root.add(bar);
      const light = new THREE.PointLight(CREAM, 0.55, 8, 2);
      light.position.set(0, 3.1, i * 3.5);
      root.add(light);
    }
  }

  // Gold dust particles
  const dustCount = quality === "high" ? 180 : 70;
  const dustGeo = new THREE.BufferGeometry();
  const positions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 8;
    positions[i * 3 + 1] = Math.random() * 3.2;
    positions[i * 3 + 2] = Math.random() * 18 - 2;
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      color: GOLD_BRIGHT,
      size: 0.035,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  root.add(dust);

  return { root: root, deals: deals, dust: dust, endCap: endCap };
}

function buildScene(mount, tipEl, hintEl) {
  const quality = isMobile() ? "low" : "high";
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(DEEP, quality === "high" ? 0.038 : 0.05);
  scene.background = null;

  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 60);
  camera.position.set(0, 1.55, -1.2);

  const renderer = new THREE.WebGLRenderer({
    antialias: quality === "high",
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === "high" ? 1.75 : 1.25));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  mount.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0x2a2620, 0.45));
  const key = new THREE.DirectionalLight(CREAM, 1.05);
  key.position.set(3, 8, 2);
  scene.add(key);
  const rim = new THREE.DirectionalLight(GOLD, 0.55);
  rim.position.set(-4, 3, -2);
  scene.add(rim);
  const goldFill = new THREE.PointLight(GOLD, 1.4, 20, 2);
  goldFill.position.set(0, 2.2, 2);
  scene.add(goldFill);

  const aisle = buildAisle(scene, quality);

  // Camera walk state
  const state = {
    z: -1.2,
    yaw: 0,
    pitch: -0.05,
    targetYaw: 0,
    targetPitch: -0.05,
    dragging: false,
    moved: false,
    lastX: 0,
    lastY: 0,
    selected: null,
  };

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function setTip(deal) {
    if (!tipEl) return;
    if (!deal) {
      tipEl.hidden = true;
      tipEl.textContent = "";
      return;
    }
    tipEl.hidden = false;
    tipEl.textContent = deal.userData.label || "Near-expiry deal";
  }

  function selectDeal(mesh) {
    if (state.selected && state.selected !== mesh) {
      state.selected.scale.setScalar(state.selected.userData.baseScale || 1);
      if (state.selected.userData.emissive) state.selected.userData.emissive.emissiveIntensity = 0.25;
    }
    state.selected = mesh || null;
    if (mesh) {
      mesh.scale.setScalar(1.18);
      if (mesh.userData.emissive) mesh.userData.emissive.emissiveIntensity = 0.7;
    }
    setTip(mesh);
  }

  function onPointerDown(e) {
    if (e.target.closest && e.target.closest(".hero-inner, .hero-tip, a, button")) return;
    state.dragging = true;
    state.moved = false;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    mount.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e) {
    const rect = mount.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    pointerNdc.y = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);

    if (state.dragging) {
      const dx = e.clientX - state.lastX;
      const dy = e.clientY - state.lastY;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 3) state.moved = true;
      state.targetYaw -= dx * 0.0045;
      state.targetPitch -= dy * 0.0035;
      state.targetPitch = Math.max(-0.45, Math.min(0.35, state.targetPitch));
      state.targetYaw = Math.max(-0.85, Math.min(0.85, state.targetYaw));
    }
  }

  function onPointerUp(e) {
    const wasDrag = state.dragging;
    const wasClick = wasDrag && !state.moved;
    state.dragging = false;
    if (!wasClick) return;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(aisle.deals, false);
    if (hits.length) selectDeal(hits[0].object);
    else selectDeal(null);
  }

  function onWheel(e) {
    e.preventDefault();
    state.z += e.deltaY * 0.0045;
    state.z = Math.max(-1.5, Math.min(12.5, state.z));
  }

  let touchDist = 0;
  function onTouchStart(e) {
    if (e.touches.length === 2) {
      const a = e.touches[0];
      const b = e.touches[1];
      touchDist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    }
  }
  function onTouchMove(e) {
    if (e.touches.length === 2) {
      const a = e.touches[0];
      const b = e.touches[1];
      const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      state.z += (touchDist - d) * 0.02;
      state.z = Math.max(-1.5, Math.min(12.5, state.z));
      touchDist = d;
    }
  }

  const track = mount.closest(".hero") || mount;
  track.addEventListener("pointerdown", onPointerDown);
  track.addEventListener("pointermove", onPointerMove, { passive: true });
  track.addEventListener("pointerup", onPointerUp);
  track.addEventListener("pointercancel", function () {
    state.dragging = false;
  });
  track.addEventListener("wheel", onWheel, { passive: false });
  track.addEventListener("touchstart", onTouchStart, { passive: true });
  track.addEventListener("touchmove", onTouchMove, { passive: true });

  if (hintEl) {
    hintEl.hidden = false;
    const hide = function () {
      hintEl.classList.add("is-faded");
    };
    track.addEventListener("pointerdown", hide, { once: true });
    track.addEventListener("wheel", hide, { once: true });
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

    state.yaw += (state.targetYaw - state.yaw) * 0.08;
    state.pitch += (state.targetPitch - state.pitch) * 0.08;

    camera.position.x = Math.sin(state.yaw) * 0.35;
    camera.position.y = 1.55 + state.pitch * 0.2;
    camera.position.z = state.z;
    camera.rotation.order = "YXZ";
    camera.rotation.y = state.yaw;
    camera.rotation.x = state.pitch;

    // Idle drift when not dragging
    if (!state.dragging) {
      state.targetYaw += Math.sin(t * 0.25) * 0.00035;
      state.z += Math.sin(t * 0.15) * 0.0012;
      state.z = Math.max(-1.5, Math.min(12.5, state.z));
    }

    for (let i = 0; i < aisle.deals.length; i++) {
      const d = aisle.deals[i];
      if (d === state.selected) continue;
      const pulse = 0.22 + Math.sin(t * 2.2 + d.userData.pulse) * 0.12;
      if (d.userData.emissive) d.userData.emissive.emissiveIntensity = pulse;
    }

    if (aisle.endCap) aisle.endCap.rotation.y = Math.sin(t * 0.4) * 0.12;

    const pos = aisle.dust.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) + 0.003 + (i % 5) * 0.0004;
      if (y > 3.2) y = 0.1;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;

    goldFill.intensity = 1.2 + Math.sin(t * 1.05) * 0.25;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  }
  raf = requestAnimationFrame(tick);

  return function dispose() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    io.disconnect();
    window.removeEventListener("resize", resize);
    track.removeEventListener("pointerdown", onPointerDown);
    track.removeEventListener("pointermove", onPointerMove);
    track.removeEventListener("pointerup", onPointerUp);
    track.removeEventListener("wheel", onWheel);
    track.removeEventListener("touchstart", onTouchStart);
    track.removeEventListener("touchmove", onTouchMove);
    renderer.dispose();
    if (renderer.domElement.parentNode) {
      renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
  };
}

export function initHero3d() {
  const root = document.getElementById("hero-3d");
  if (!root || prefersReducedMotion()) return null;
  const tipEl = document.getElementById("hero-tip");
  const hintEl = document.getElementById("hero-hint");

  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl") || probe.getContext("experimental-webgl");
    if (!gl) return null;
    return buildScene(root, tipEl, hintEl);
  } catch (err) {
    return null;
  }
}