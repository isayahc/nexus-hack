// Factory Command — three.js renderer: low-poly factory floor.
// Reads simulation state; never writes it. Tile meshes are rebuilt only when
// a tile's type changes; machine animation and belt items derive from sim state.
window.SCRAP = window.SCRAP || {};

SCRAP.Render = (() => {
  const F = SCRAP.Factory;
  const TILE = 3;
  const COLOR = {
    floor: 0x2a2e35, floorEdge: 0x20242a, grid: 0x3a414c,
    belt: 0x1c2128, beltFrame: 0x2f3742, arrow: 0xf5c84b, arrowDead: 0x8a4a3a,
    press: 0x4a6f94, pressDark: 0x27323f, assembler: 0xd9a43a, assemblerDark: 0x3a3226,
    raw: 0x9aa4b0, frame: 0x2ab6d8, drone: 0xf5c84b,
    ok: 0x3ddc84, warn: 0xf5c84b, bad: 0xff5a4a, wall: 0x1a1d22, wallTop: 0x252a32,
  };
  const ITEM_COLOR = [COLOR.raw, COLOR.frame, COLOR.drone];

  function tileToWorld(x, y) {
    return [(x - (F.W - 1) / 2) * TILE, (y - (F.H - 1) / 2) * TILE];
  }
  function worldToTile(wx, wz) {
    const gx = Math.floor(wx / TILE + F.W / 2);
    const gy = Math.floor(wz / TILE + F.H / 2);
    if (!F.inBounds(gx, gy)) return null;
    return [gx, gy];
  }

  function create(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101216);
    scene.fog = new THREE.Fog(0x101216, 95, 190);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 400);

    scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x2a2620, 1.0));
    const sun = new THREE.DirectionalLight(0xfff0d8, 1.5);
    sun.position.set(-20, 50, 18);
    scene.add(sun);

    const lam = (c, o) => new THREE.MeshLambertMaterial({ color: c, ...(o || {}) });
    const basic = (c) => new THREE.MeshBasicMaterial({ color: c });
    function box(w, h, d, material, x, y, z) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      m.position.set(x || 0, y || 0, z || 0);
      return m;
    }

    // ================= FLOOR =================
    const floorW = F.W * TILE, floorD = F.H * TILE;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(floorW + 10, 0.6, floorD + 10), lam(COLOR.floorEdge));
    floor.position.y = -0.3;
    scene.add(floor);
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(floorW, floorD), lam(COLOR.floor));
    slab.rotation.x = -Math.PI / 2; slab.position.y = 0.002;
    scene.add(slab);
    // grid lines
    const gridMat = new THREE.MeshBasicMaterial({ color: COLOR.grid, transparent: true, opacity: 0.55 });
    for (let x = 0; x <= F.W; x++) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.045, floorD), gridMat);
      l.rotation.x = -Math.PI / 2;
      l.position.set(-floorW / 2 + x * TILE, 0.012, 0);
      scene.add(l);
    }
    for (let y = 0; y <= F.H; y++) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(floorW, 0.045), gridMat);
      l.rotation.x = -Math.PI / 2;
      l.position.set(0, 0.012, -floorD / 2 + y * TILE);
      scene.add(l);
    }

    // perimeter walls + props (visual only)
    const wallMat = lam(COLOR.wall), wallTop = lam(COLOR.wallTop);
    const HW = floorW / 2 + 5, HD = floorD / 2 + 5;
    for (const [x, z, w, d] of [[0, -HD, HW * 2, 2], [0, HD, HW * 2, 2], [-HW, 0, 2, HD * 2], [HW, 0, 2, HD * 2]]) {
      const wall = box(w, 3.4, d, wallMat, x, 1.7, z);
      scene.add(wall);
      const cap = box(w + 0.3, 0.3, d + 0.3, wallTop, x, 3.55, z);
      scene.add(cap);
    }
    // hazard stripes along the bottom wall
    for (let i = -9; i <= 9; i++) {
      const s = box(1.2, 0.06, 0.5, basic(i % 2 ? 0xf5c84b : 0x14161a), i * 3, 3.72, HD);
      scene.add(s);
    }
    // crates outside the buildable floor
    let seed = 4242;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const crateMat = [lam(0x6b5236), lam(0x7d5f3c), lam(0x4f4a42)];
    for (let i = 0; i < 14; i++) {
      const left = i < 7;
      const cx = (left ? -1 : 1) * (floorW / 2 + 2.5 + rnd() * 1.6);
      const cz = (rnd() - 0.5) * (floorD - 4);
      const s = 0.9 + rnd() * 0.9;
      const c = box(s, s, s, crateMat[i % 3], cx, s / 2, cz);
      c.rotation.y = rnd() * 0.5;
      scene.add(c);
    }

    // ================= TILE VIEWS =================
    const views = new Array(F.W * F.H).fill(null);
    const geoCache = {};
    const geo = (k, make) => geoCache[k] || (geoCache[k] = make());

    function makeView(world, i, x, y) {
      const t = world.tiles[i];
      const [wx, wz] = tileToWorld(x, y);
      const v = { type: t.type, group: null };
      if (t.type === F.EMPTY) { views[i] = v; return v; }
      const g = new THREE.Group();
      g.position.set(wx, 0, wz);

      if (t.type === F.BELT) {
        g.add(box(2.7, 0.14, 2.7, lam(COLOR.belt), 0, 0.09, 0));
        g.add(box(2.9, 0.08, 0.22, lam(COLOR.beltFrame), 0, 0.16, -1.36));
        g.add(box(2.9, 0.08, 0.22, lam(COLOR.beltFrame), 0, 0.16, 1.36));
        g.add(box(0.22, 0.08, 2.9, lam(COLOR.beltFrame), -1.36, 0.16, 0));
        g.add(box(0.22, 0.08, 2.9, lam(COLOR.beltFrame), 1.36, 0.16, 0));
        // direction arrow (rotates with flow)
        const arrow = new THREE.Group();
        const aMat = basic(COLOR.arrow);
        const shaft = box(0.9, 0.05, 0.3, aMat, 0, 0, 0);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.55, 4), aMat);
        tip.rotation.x = Math.PI / 2; tip.rotation.z = Math.PI / 4;
        tip.position.set(0, 0, 0.62);
        arrow.add(shaft, tip);
        arrow.position.y = 0.18;
        g.add(arrow);
        // item slot (shown when a sim item is on this belt)
        const item = box(0.95, 0.62, 0.95, basic(COLOR.raw), 0, 0.55, 0);
        item.visible = false;
        g.add(item);
        v.arrow = arrow; v.item = item; v.itemMat = item.material;
      } else if (t.type === F.PRESS) {
        g.add(box(2.5, 0.5, 2.5, lam(COLOR.pressDark), 0, 0.25, 0));
        g.add(box(2.1, 1.5, 2.1, lam(COLOR.press), 0, 1.25, 0));
        g.add(box(2.3, 0.25, 2.3, lam(COLOR.pressDark), 0, 2.1, 0));
        const ram = box(0.9, 1.0, 0.9, lam(0xd7dee6), 0, 2.6, 0);
        g.add(ram);
        v.ram = ram;
        v.light = box(0.5, 0.22, 0.5, basic(COLOR.warn), 1.0, 2.55, 1.0);
        g.add(v.light);
      } else if (t.type === F.ASSEMBLER) {
        g.add(box(2.6, 0.45, 2.6, lam(COLOR.assemblerDark), 0, 0.22, 0));
        g.add(box(2.2, 1.1, 2.2, lam(COLOR.assembler), 0, 1.0, 0));
        g.add(box(1.5, 0.35, 1.5, lam(COLOR.assemblerDark), 0, 1.72, 0));
        // rotating arm
        const arm = new THREE.Group();
        arm.add(box(1.7, 0.22, 0.3, lam(0xe9edf1), 0, 0, 0));
        arm.add(box(0.36, 0.3, 0.36, lam(0x2ab6d8), 0.85, 0, 0));
        arm.position.y = 2.0;
        g.add(arm);
        v.arm = arm;
        v.light = box(0.5, 0.22, 0.5, basic(COLOR.warn), 0.95, 1.95, 0.95);
        g.add(v.light);
      } else if (t.type === F.SOURCE) {
        g.add(box(2.6, 1.2, 2.6, lam(0x3a3f47), 0, 0.6, 0));
        g.add(box(1.6, 0.4, 1.6, lam(COLOR.raw), 0, 1.35, 0));
        g.add(box(0.9, 0.34, 0.9, lam(COLOR.raw), -0.2, 1.72, 0.15));
        g.add(box(0.9, 0.34, 0.9, lam(0x808b98), 0.25, 1.72, -0.2));
        const chute = box(0.9, 0.5, 1.0, lam(0x4a505a), 1.6, 0.75, 0);
        g.add(chute);
        v.light = box(0.4, 0.2, 0.4, basic(COLOR.frame), -1.0, 1.3, 1.0);
        g.add(v.light);
      } else if (t.type === F.SINK) {
        g.add(box(2.6, 0.4, 2.6, lam(0x2e333a), 0, 0.2, 0));
        g.add(box(2.2, 1.5, 2.2, lam(0x8a5a2a), 0, 1.15, 0));
        g.add(box(1.8, 0.5, 1.8, lam(0x5a3a1c), 0, 2.05, 0));
        const strip = box(2.25, 0.22, 2.25, basic(COLOR.drone), 0, 1.15, 0);
        strip.scale.set(1.002, 1, 1.002);
        g.add(strip);
        const chute = box(1.0, 0.5, 0.9, lam(0x4a505a), -1.55, 0.75, 0);
        g.add(chute);
        v.light = box(0.4, 0.2, 0.4, basic(COLOR.drone), -1.0, 2.35, 1.0);
        g.add(v.light);
      }

      scene.add(g);
      v.group = g;
      views[i] = v;
      return v;
    }

    // ================= FX =================
    const rings = [];
    const ringGeo = new THREE.RingGeometry(0.8, 1.0, 20);
    function ring(wx, wz, color, size) {
      let r = rings.find((f) => !f.active);
      if (!r) {
        r = { mesh: new THREE.Mesh(ringGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, side: THREE.DoubleSide })), active: false, t: 0 };
        r.mesh.rotation.x = -Math.PI / 2; r.mesh.renderOrder = 8;
        scene.add(r.mesh); rings.push(r);
      }
      r.active = true; r.t = 0; r.size = size || 1;
      r.mesh.visible = true;
      r.mesh.material.color.setHex(color);
      r.mesh.material.opacity = 0.9;
      r.mesh.position.set(wx, 0.2, wz);
    }
    const sparks = [];
    const sparkGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    function spark(wx, wz, color, n) {
      for (let i = 0; i < (n || 6); i++) {
        let p = sparks.find((s) => !s.active);
        if (!p) {
          p = { mesh: new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: 0xffffff })), active: false };
          scene.add(p.mesh); sparks.push(p);
        }
        p.active = true; p.t = 0; p.life = 0.45 + Math.random() * 0.3;
        p.mesh.visible = true;
        p.mesh.material.color.setHex(color);
        p.mesh.position.set(wx, 1.0, wz);
        p.vx = (Math.random() - 0.5) * 5; p.vz = (Math.random() - 0.5) * 5; p.vy = 2 + Math.random() * 3;
      }
    }

    // ================= CAMERA =================
    const cam = { tx: 0, tz: 0, yaw: 0, pitch: 0.92, dist: 66, tYaw: 0, tPitch: 0.92, tDist: 66 };
    function updateCamera(dt, panX, panZ, dYaw, dPitch, dZoom) {
      cam.tx += panX; cam.tz += panZ;
      cam.tx = Math.max(-floorW / 2, Math.min(floorW / 2, cam.tx));
      cam.tz = Math.max(-floorD / 2, Math.min(floorD / 2, cam.tz));
      cam.yaw += dYaw; cam.pitch = Math.max(0.5, Math.min(1.45, cam.pitch + dPitch));
      cam.dist = Math.max(18, Math.min(120, cam.dist * (1 + dZoom)));
      const k = 1 - Math.pow(0.0015, dt);
      cam.tYaw += (cam.yaw - cam.tYaw) * k;
      cam.tPitch += (cam.pitch - cam.tPitch) * k;
      cam.tDist += (cam.dist - cam.tDist) * k;
      const cy = cam.tDist * Math.cos(cam.tPitch);
      const cz = cam.tDist * Math.sin(cam.tPitch);
      camera.position.set(cam.tx + Math.sin(cam.tYaw) * cz, cy + 2, cam.tz + Math.cos(cam.tYaw) * cz);
      camera.lookAt(cam.tx, 0, cam.tz);
    }
    function panVector(forward, strafe) {
      const sin = Math.sin(cam.tYaw), cos = Math.cos(cam.tYaw);
      return [(-sin * forward - cos * strafe) * cam.tDist * 0.014, (-cos * forward + sin * strafe) * cam.tDist * 0.014];
    }

    const raycaster = new THREE.Raycaster();
    function groundPoint(px, py) {
      const rect = renderer.domElement.getBoundingClientRect();
      const nd = new THREE.Vector2(((px - rect.left) / rect.width) * 2 - 1, -((py - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(nd, camera);
      const t = -raycaster.ray.origin.y / raycaster.ray.direction.y;
      if (!isFinite(t) || t < 0) return null;
      return raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, t);
    }

    // ================= FRAME =================
    function frame(world, dt, events) {
      // rebuild views whose tile type changed
      for (let i = 0; i < F.W * F.H; i++) {
        const t = world.tiles[i];
        const v = views[i];
        if (!v || v.type !== t.type) {
          if (v && v.group) scene.remove(v.group);
          makeView(world, i, i % F.W, (i / F.W) | 0);
        }
      }

      const time = world.tick * F.DT;
      for (let i = 0; i < F.W * F.H; i++) {
        const t = world.tiles[i];
        const v = views[i];
        if (!v || !v.group) continue;
        const x = i % F.W, y = (i / F.W) | 0;

        if (t.type === F.BELT) {
          // arrow direction
          const rot = [0, -Math.PI / 2, Math.PI, Math.PI / 2][t.dir] ?? 0;   // E,S,W,N in world (-z = north)
          v.arrow.rotation.y = rot;
          v.arrow.children[0].material.color.setHex(t.dir >= 0 ? COLOR.arrow : COLOR.arrowDead);
          v.arrow.children[1].material.color.setHex(t.dir >= 0 ? COLOR.arrow : COLOR.arrowDead);
          v.arrow.visible = t.dir >= 0;
          if (t.item) {
            v.item.visible = true;
            v.itemMat.color.setHex(ITEM_COLOR[t.item.kind]);
            const [wx, wz] = tileToWorld(x, y);
            const dx = [1, 0, -1, 0][t.dir] || 0, dz = [0, 1, 0, -1][t.dir] || 0;
            const p = Math.min(t.item.prog, 1) * 0.75;
            v.item.position.set(wx + dx * p * TILE, 0.58, wz + dz * p * TILE);
          } else {
            v.item.visible = false;
          }
        } else if (t.type === F.PRESS) {
          const m = t.m;
          const st = m.jam > 0 ? 'jam' : m.state;
          v.light.material.color.setHex(st === 'work' ? COLOR.ok : st === 'jam' ? COLOR.bad : st === 'blocked' ? COLOR.warn : 0x6a5a2a);
          const bob = st === 'work' ? Math.abs(Math.sin(time * 6 + i)) * 0.35 : 0;
          v.ram.position.y = 2.6 - bob;
          v.ram.position.x = st === 'jam' ? Math.sin(time * 50) * 0.06 : 0;
        } else if (t.type === F.ASSEMBLER) {
          const m = t.m;
          const st = m.jam > 0 ? 'jam' : m.state;
          v.light.material.color.setHex(st === 'work' ? COLOR.ok : st === 'jam' ? COLOR.bad : st === 'blocked' ? COLOR.warn : 0x6a5a2a);
          if (st === 'work') v.arm.rotation.y += 4.2 * dt;
          v.arm.position.x = st === 'jam' ? Math.sin(time * 50) * 0.06 : 0;
        } else if (t.type === F.SOURCE || t.type === F.SINK) {
          v.light.material.opacity = 0.55 + 0.45 * Math.sin(time * 3 + i);
        }
      }

      // events -> FX
      if (events) {
        for (const ev of events) {
          const [wx, wz] = tileToWorld(ev.x, ev.y);
          if (ev.t === 'build') { ring(wx, wz, COLOR.ok, 1); spark(wx, wz, COLOR.ok, 4); }
          else if (ev.t === 'sell') { ring(wx, wz, COLOR.bad, 0.8); }
          else if (ev.t === 'made') { spark(wx, wz, ev.kind === F.DRONE ? COLOR.drone : COLOR.frame, 5); }
          else if (ev.t === 'ship') { ring(wx, wz, COLOR.drone, 1.2); spark(wx, wz, COLOR.drone, 8); }
          else if (ev.t === 'jam') { ring(wx, wz, COLOR.bad, 1); spark(wx, wz, COLOR.bad, 8); }
          else if (ev.t === 'repair') { ring(wx, wz, COLOR.ok, 1); spark(wx, wz, COLOR.ok, 6); }
        }
      }

      // animate FX pools
      for (const r of rings) {
        if (!r.active) continue;
        r.t += dt / 0.4;
        if (r.t >= 1) { r.active = false; r.mesh.visible = false; continue; }
        r.mesh.scale.setScalar((0.5 + r.t * 2.6) * r.size);
        r.mesh.material.opacity = 0.85 * (1 - r.t);
      }
      for (const p of sparks) {
        if (!p.active) continue;
        p.t += dt;
        p.vy -= 12 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        if (p.mesh.position.y < 0.1) { p.mesh.position.y = 0.1; p.vy *= -0.4; p.vx *= 0.7; p.vz *= 0.7; }
        if (p.t > p.life) { p.active = false; p.mesh.visible = false; }
      }

      renderer.render(scene, camera);
    }

    function resize() {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize);
    resize();

    return {
      renderer, camera, frame, groundPoint, worldToTile, tileToWorld, updateCamera, panVector,
      focus(x, z) { cam.tx = x; cam.tz = z; },
      resetCamera() { cam.tx = 0; cam.tz = 0; cam.yaw = 0; cam.pitch = 0.92; cam.dist = 66; },
    };
  }

  return { create, TILE, tileToWorld, worldToTile, COLOR };
})();
