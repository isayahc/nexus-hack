// Scrapline — three.js renderer v2: canyon arena, voxel mechs, tracers,
// debris, screen shake. Reads simulation state; never writes it. Positions
// interpolate between sim ticks; all animation derives from sim state.
window.SCRAP = window.SCRAP || {};

SCRAP.Render = (() => {
  const TEAM_COLOR = [0x2ab6d8, 0xd8452e];     // cyan vs red
  const TEAM_CSS = ['#2ab6d8', '#d8452e'];
  const TEAM_DARK = [0x1a7a94, 0x8a2c1e];
  const ACCENT = 0xf5c84b;

  function create(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1410);
    scene.fog = new THREE.Fog(0x1a1410, 70, 150);

    const camera = new THREE.PerspectiveCamera(55, 1, 0.5, 400);

    scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x5a3d24, 0.95));
    const sun = new THREE.DirectionalLight(0xffdfae, 1.7);
    sun.position.set(28, 55, 14);
    scene.add(sun);

    // ================= ARENA =================
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshLambertMaterial({ color: 0xc29058 })
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    // darker dirt patches for ground variation
    let s = 777;
    const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const patchMat = new THREE.MeshBasicMaterial({ color: 0xb2824c });
    const patchMat2 = new THREE.MeshBasicMaterial({ color: 0xd0a066 });
    for (let i = 0; i < 26; i++) {
      const r = 3 + rnd() * 9;
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 9), i % 2 ? patchMat : patchMat2);
      m.rotation.x = -Math.PI / 2;
      m.position.set((rnd() - 0.5) * 130, 0.015 + i * 0.001, (rnd() - 0.5) * 130);
      scene.add(m);
    }

    // midline seam
    const seam = new THREE.Mesh(
      new THREE.PlaneGeometry(0.35, 120),
      new THREE.MeshBasicMaterial({ color: 0x6b5335, transparent: true, opacity: 0.7 })
    );
    seam.rotation.x = -Math.PI / 2; seam.position.y = 0.03;
    scene.add(seam);

    // canyon cliffs ringing the arena + interior mesas (visual only)
    const cliffMats = [0x9a6238, 0x8a5630, 0xa56e40].map((c) => new THREE.MeshLambertMaterial({ color: c }));
    const cliffGeo = new THREE.BoxGeometry(1, 1, 1);
    function cliff(x, z, w, d, h, mi) {
      const m = new THREE.Mesh(cliffGeo, cliffMats[mi % 3]);
      m.position.set(x, h / 2, z);
      m.scale.set(w, h, d);
      scene.add(m);
      return m;
    }
    // perimeter ring
    for (let i = 0; i < 22; i++) {
      const t = (i / 22) * 120 - 60;
      const w = 6 + rnd() * 5, h = 5 + rnd() * 7;
      cliff(t + (rnd() - 0.5) * 3, 64 + (rnd() - 0.5) * 5, w, 5 + rnd() * 4, h, i);
      cliff(t + (rnd() - 0.5) * 3, -64 - (rnd() - 0.5) * 5, w, 5 + rnd() * 4, 5 + rnd() * 7, i + 1);
      cliff(64 + (rnd() - 0.5) * 5, t + (rnd() - 0.5) * 3, 5 + rnd() * 4, w, h, i + 2);
      cliff(-64 - (rnd() - 0.5) * 5, t + (rnd() - 0.5) * 3, 5 + rnd() * 4, w, h, i);
    }
    // interior mesas (corners only — never block base sightlines)
    [[-50, -34], [50, -34], [-50, 34], [50, 34]].forEach(([x, z], i) => {
      const m = cliff(x, z, 9 + rnd() * 5, 7 + rnd() * 4, 5 + rnd() * 6, i);
      const cap = new THREE.Mesh(cliffGeo, cliffMats[(i + 1) % 3]);
      cap.position.set(x, m.position.y + m.scale.y / 2 + 0.4, z);
      cap.scale.set(m.scale.x + 1.2, 0.8, m.scale.z + 1.2);
      scene.add(cap);
    });

    // props: dead trees + rocks
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x8a6a44 });
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a4430 });
    for (let i = 0; i < 40; i++) {
      const x = (rnd() - 0.5) * 110, z = (rnd() - 0.5) * 110;
      if (Math.abs(x) < 16 && Math.abs(z) < 34) continue;   // keep lanes clear
      if (Math.abs(Math.abs(x) - 36) < 6 && Math.abs(z) < 8) continue; // keep bases clear
      if (rnd() < 0.6) {
        const m = new THREE.Mesh(rockGeo, rockMat);
        m.position.set(x, rnd() * 0.3, z);
        m.rotation.y = rnd() * Math.PI;
        const sc = 0.4 + rnd() * 1.3;
        m.scale.set(sc, sc * (0.6 + rnd() * 0.5), sc);
        scene.add(m);
      } else {
        const trunk = new THREE.Mesh(cliffGeo, trunkMat);
        trunk.position.set(x, 1.1, z);
        trunk.scale.set(0.22, 2.2, 0.22);
        const arm = new THREE.Mesh(cliffGeo, trunkMat);
        arm.position.set(x + 0.4, 1.7, z);
        arm.scale.set(0.7, 0.18, 0.18);
        arm.rotation.z = 0.5;
        scene.add(trunk, arm);
      }
    }

    // base pads
    for (const [team, x] of [[0, -36], [1, 36]]) {
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(11, 0.12, 11),
        new THREE.MeshLambertMaterial({ color: TEAM_DARK[team] })
      );
      pad.position.set(x, 0.02, 0);
      scene.add(pad);
    }

    // ================= ENTITY VIEWS =================
    const views = new Map();          // entityId -> view
    const ringGeo = new THREE.RingGeometry(1.0, 1.2, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide });
    const hpBg = new THREE.PlaneGeometry(1.5, 0.16);
    const hpBgMat = new THREE.MeshBasicMaterial({ color: 0x101216, transparent: true, opacity: 0.85, depthTest: false });

    function mat(color, opt) { return new THREE.MeshLambertMaterial({ color, ...opt }); }
    function box(w, h, d, material, x, y, z) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      m.position.set(x, y, z);
      return m;
    }

    function makeView(e) {
      const group = new THREE.Group();
      const teamC = e.type === SCRAP.Sim.NODE ? 0xd8893a : TEAM_COLOR[e.team];
      const body = mat(teamC);
      const dark = mat(0x23282e);
      const view = { group, parts: {} };

      if (e.type === SCRAP.Sim.CORE) {
        group.add(
          box(4.6, 1.6, 4.6, dark, 0, 0.8, 0),          // base
          box(3.6, 1.4, 3.6, body, 0, 2.2, 0),          // mid
          box(2.4, 1.2, 2.4, dark, 0, 3.4, 0),          // upper
        );
        const glow = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 1.7),
          new THREE.MeshBasicMaterial({ color: TEAM_COLOR[e.team] }));
        glow.position.y = 4.7;
        group.add(glow);
        view.parts.glow = glow;
        // rotating radar dish
        const mast = box(0.25, 2.6, 0.25, dark, 1.6, 3.2, -1.6);
        const dish = box(1.5, 0.14, 0.7, mat(0xe9edf1), 1.6, 4.6, -1.6);
        group.add(mast, dish);
        view.parts.dish = dish;
        // banner pylons
        for (const sx of [-1, 1]) {
          group.add(box(0.3, 3.4, 0.3, dark, sx * 2.6, 1.7, 2.6));
          group.add(box(1.1, 0.7, 0.06, new THREE.MeshBasicMaterial({ color: TEAM_COLOR[e.team] }), sx * 2.6 + sx * 0.55, 3.1, 2.6));
        }
      } else if (e.type === SCRAP.Sim.MINER) {
        const treads = box(1.1, 0.4, 1.3, dark, 0, 0.2, 0);
        const hull = box(1.3, 0.6, 1.0, body, 0, 0.7, 0);
        const cab = box(0.6, 0.5, 0.5, dark, -0.1, 1.2, -0.15);
        const eye = box(0.3, 0.12, 0.05, new THREE.MeshBasicMaterial({ color: 0xffe28a }), -0.1, 1.22, 0.12);
        const drill = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 5), mat(ACCENT));
        drill.rotation.x = Math.PI / 2;
        drill.position.set(0.15, 0.55, 0.85);
        const bin = box(0.6, 0.35, 0.5, dark, 0.1, 0.85, -0.42);
        group.add(treads, hull, cab, eye, drill, bin);
        view.parts = { drill, bin, bob: hull };
      } else if (e.type === SCRAP.Sim.STRIKER) {
        const treads = box(1.3, 0.45, 1.5, dark, 0, 0.22, 0);
        const hull = box(1.5, 0.55, 1.2, body, 0, 0.72, 0);
        const vent = box(0.9, 0.14, 0.05, new THREE.MeshBasicMaterial({ color: 0xffe28a }), 0, 0.72, 0.62);
        const turret = new THREE.Group();
        const dome = box(0.8, 0.45, 0.8, mat(TEAM_DARK[e.team]), 0, 0, 0);
        const barrel = box(0.16, 0.16, 1.0, dark, 0, 0.1, 0.7);
        const eye = box(0.4, 0.12, 0.05, new THREE.MeshBasicMaterial({ color: 0xffe28a }), 0, 0.02, 0.41);
        turret.add(dome, barrel, eye);
        turret.position.set(0, 1.1, 0);
        const antenna = box(0.06, 0.9, 0.06, dark, -0.5, 1.5, -0.4);
        group.add(treads, hull, vent, turret, antenna);
        view.parts = { turret, bob: hull, barrel };
      } else if (e.type === SCRAP.Sim.NODE) {
        const base = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 0), mat(0x9a7040, { flatShading: true }));
        base.position.y = 0.5; base.scale.y = 0.55;
        group.add(base);
        view.parts.crystals = [];
        for (let i = 0; i < 4; i++) {
          const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.55 + rnd() * 0.4, 0),
            new THREE.MeshBasicMaterial({ color: 0xe08838 }));
          const a = (i / 4) * Math.PI * 2 + 0.6;
          c.position.set(Math.cos(a) * 0.75, 0.9 + rnd() * 0.4, Math.sin(a) * 0.75);
          c.rotation.set(rnd(), rnd(), rnd());
          group.add(c);
          view.parts.crystals.push(c);
        }
        view.parts.base = base;
      }

      group.position.set(e.x, 0, e.z);
      scene.add(group);

      if (e.type !== SCRAP.Sim.NODE) {
        const hp = new THREE.Group();
        const bg = new THREE.Mesh(hpBg, hpBgMat);
        const fill = new THREE.Mesh(hpBg, new THREE.MeshBasicMaterial({ color: TEAM_COLOR[e.team], depthTest: false }));
        fill.position.z = 0.001;
        hp.add(bg, fill);
        hp.position.y = e.type === SCRAP.Sim.CORE ? 6.6 : 2.3;
        hp.renderOrder = 10;
        group.add(hp);
        view.hp = hp; view.hpFill = fill;
        const ring = new THREE.Mesh(ringGeo, ringMat.clone());
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; ring.visible = false;
        ring.renderOrder = 9;
        group.add(ring);
        view.ring = ring;
      }
      views.set(e.id, view);
      return view;
    }

    // ================= FX =================
    const fxRings = [];
    function ring(x, z, color, big) {
      let fx = fxRings.find((f) => !f.active);
      if (!fx) {
        fx = { mesh: new THREE.Mesh(ringGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, side: THREE.DoubleSide })), active: false, t: 0, rate: 1 };
        fx.mesh.rotation.x = -Math.PI / 2; fx.mesh.renderOrder = 8;
        scene.add(fx.mesh); fxRings.push(fx);
      }
      fx.active = true; fx.t = 0; fx.rate = big ? 0.55 : 0.35;
      fx.mesh.visible = true;
      fx.mesh.material.color.setHex(color);
      fx.mesh.position.set(x, 0.12, z);
      fx.mesh.material.opacity = 0.9;
    }

    // voxel debris particles (pooled)
    const debris = [];
    const debrisGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    function explode(x, z, color, count, power) {
      for (let i = 0; i < count; i++) {
        let p = debris.find((d) => !d.active);
        if (!p) {
          p = { mesh: new THREE.Mesh(debrisGeo, new THREE.MeshBasicMaterial({ color: 0xffffff })), active: false };
          scene.add(p.mesh); debris.push(p);
        }
        p.active = true; p.t = 0; p.life = 0.5 + Math.random() * 0.4;
        p.mesh.visible = true;
        p.mesh.material.color.setHex(Math.random() < 0.3 ? 0x333940 : color);
        p.mesh.position.set(x + (Math.random() - 0.5) * 0.6, 0.6 + Math.random() * 0.8, z + (Math.random() - 0.5) * 0.6);
        p.mesh.scale.setScalar(0.6 + Math.random() * (power || 1));
        p.vx = (Math.random() - 0.5) * 9 * (power || 1);
        p.vz = (Math.random() - 0.5) * 9 * (power || 1);
        p.vy = 3 + Math.random() * 5 * (power || 1);
        p.rx = Math.random() * 8; p.rz = Math.random() * 8;
      }
    }

    // tracer projectiles (renderer-only, spawned from hit events)
    const tracers = [];
    function tracer(x1, z1, x2, z2) {
      let t = tracers.find((p) => !p.active);
      if (!t) {
        t = { mesh: new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1), new THREE.MeshBasicMaterial({ color: 0xffe28a })), active: false };
        scene.add(t.mesh); tracers.push(t);
      }
      t.active = true; t.t = 0;
      t.mesh.visible = true;
      t.from = [x1, 0.85, z1];
      t.to = [x2, 0.6, z2];
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.max(Math.sqrt(dx * dx + dz * dz), 0.1);
      t.dist = len; t.speed = 60;
      t.mesh.scale.set(1, 1, len);
      t.mesh.rotation.y = Math.atan2(dx, dz);
      t.mesh.position.set(x1, 0.85, z1);
      t.mesh.geometry.translate(0, 0, 0);
    }

    let shake = 0;
    function addShake(p) { shake = Math.min(shake + p, 1.6); }

    // ================= CAMERA =================
    const cam = { tx: 0, tz: 0, yaw: 0, pitch: 1.05, dist: 42, tYaw: 0, tPitch: 1.05, tDist: 42 };
    function updateCamera(dt, panX, panZ, dYaw, dPitch, dZoom) {
      cam.tx += panX; cam.tz += panZ;
      cam.yaw += dYaw; cam.pitch = clamp(cam.pitch + dPitch, 0.45, 1.45);
      cam.dist = clamp(cam.dist * (1 + dZoom), 12, 90);
      const k = 1 - Math.pow(0.0015, dt);
      cam.tYaw += (cam.yaw - cam.tYaw) * k;
      cam.tPitch += (cam.pitch - cam.tPitch) * k;
      cam.tDist += (cam.dist - cam.tDist) * k;
      const cy = cam.tDist * Math.cos(cam.tPitch);
      const cz = cam.tDist * Math.sin(cam.tPitch);
      camera.position.set(
        cam.tx + Math.sin(cam.tYaw) * cz,
        cy + 2,
        cam.tz + Math.cos(cam.tYaw) * cz
      );
      if (shake > 0.001) {
        camera.position.x += (Math.random() - 0.5) * shake;
        camera.position.y += (Math.random() - 0.5) * shake * 0.6;
        camera.position.z += (Math.random() - 0.5) * shake;
        shake *= Math.pow(0.02, dt);
      }
      camera.lookAt(cam.tx, 0, cam.tz);
    }
    function panVector(forward, strafe) {
      const sin = Math.sin(cam.tYaw), cos = Math.cos(cam.tYaw);
      return [(-sin * forward - cos * strafe) * cam.tDist * 0.012, (-cos * forward + sin * strafe) * cam.tDist * 0.012];
    }

    const raycaster = new THREE.Raycaster();
    function pickAt(px, py, entities, selectable) {
      let best = 0, bestD = 3.2;
      const p = new THREE.Vector3(), c = new THREE.Vector3();
      for (const e of entities.values()) {
        if (e.dead || !selectable(e)) continue;
        p.set(e.x, 0.8, e.z);
        raycaster.ray.closestPointToPoint(p, c);
        if (c.distanceTo(p) < bestD) { bestD = c.distanceTo(p); best = e.id; }
      }
      return best;
    }

    function idsInRect(r, entities, selectable) {
      const ids = [];
      const p = new THREE.Vector3();
      for (const e of entities.values()) {
        if (e.dead || !selectable(e)) continue;
        p.set(e.x, 0.5, e.z).project(camera);
        if (p.z > 1) continue;
        const sx = (p.x * 0.5 + 0.5) * renderer.domElement.clientWidth;
        const sy = (-p.y * 0.5 + 0.5) * renderer.domElement.clientHeight;
        const x1 = Math.min(r.x0, r.x1), x2 = Math.max(r.x0, r.x1);
        const y1 = Math.min(r.y0, r.y1), y2 = Math.max(r.y0, r.y1);
        if (sx >= x1 && sx <= x2 && sy >= y1 && sy <= y2) ids.push(e.id);
      }
      return ids;
    }

    function groundPoint(px, py) {
      const rect = renderer.domElement.getBoundingClientRect();
      const nd = new THREE.Vector2(((px - rect.left) / rect.width) * 2 - 1, -((py - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(nd, camera);
      const t = -raycaster.ray.origin.y / raycaster.ray.direction.y;
      if (!isFinite(t) || t < 0) return null;
      return raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, t);
    }

    // ================= FRAME =================
    function frame(world, alpha, selection) {
      for (const e of world.spawned) if (!views.has(e.id)) makeView(e);
      for (const [id, view] of views) {
        const e = world.entities.get(id);
        if (!e || (e.dead && e.type !== SCRAP.Sim.CORE)) {
          scene.remove(view.group);
          views.delete(id);
        }
      }

      for (const [id, view] of views) {
        const e = world.entities.get(id);
        if (!e) continue;
        const ix = e.px + (e.x - e.px) * alpha;
        const iz = e.pz + (e.z - e.pz) * alpha;
        const moving = e.tx !== null && e.tx !== ix;
        view.group.position.set(ix, 0, iz);

        if (e.type === SCRAP.Sim.NODE) {
          const f = Math.max(e.scrapLeft / 420, 0.04);
          for (const c of view.parts.crystals) c.scale.setScalar(0.35 + f * 0.65);
        }

        if (e.type === SCRAP.Sim.CORE) {
          view.parts.glow.rotation.y += 0.02;
          view.parts.dish.rotation.y += 0.012;
        }

        // face movement/target + walk bob
        if (e.type === SCRAP.Sim.MINER || e.type === SCRAP.Sim.STRIKER) {
          let yaw = view.group.rotation.y;
          const fx = e.tx !== null ? e.tx : (e.px !== e.x ? e.x + (e.x - e.px) : null);
          if (fx !== null) {
            const fy = e.tx !== null ? e.tz : e.z + (e.z - e.pz);
            const ty = Math.atan2(fx - ix, fy - iz);
            let dy = ty - yaw;
            dy = Math.atan2(Math.sin(dy), Math.cos(dy));
            yaw += dy * 0.25;
          }
          view.group.rotation.y = yaw;

          const speed = moving ? 1 : 0;
          const bob = Math.sin(world.tick * 0.55 + e.id) * 0.06 * speed;
          view.parts.bob.position.y = (e.type === SCRAP.Sim.MINER ? 0.7 : 0.72) + bob;
          if (view.parts.turret) {
            const t = world.entities.get(e.targetId || (e.targetId = e.targetId));
            if (t) view.parts.turret.rotation.y = Math.atan2(t.x - ix, t.z - iz) - view.group.rotation.y;
            else view.parts.turret.rotation.y *= 0.9;
          }
          if (view.parts.drill && moving) view.parts.drill.rotation.z += 0.3;
        }

        if (view.hpFill) {
          const f = Math.max(e.hp / e.maxHp, 0);
          view.hpFill.scale.x = f;
          view.hpFill.position.x = -(1 - f) / 2 * 1.5;
          view.hp.quaternion.copy(camera.quaternion);
        }
        if (view.ring) view.ring.visible = selection.has(id);
      }

      // FX from sim events
      for (const ev of world.events) {
        if (ev.t === 'hit') {
          tracer(ev.x2, ev.z2, ev.x, ev.z);
          explode(ev.x, ev.z, 0xffe28a, 3, 0.6);
          ring(ev.x, ev.z, 0xffe28a);
          SCRAP.Sfx.shoot();
        } else if (ev.t === 'death') {
          explode(ev.x, ev.z, TEAM_COLOR[ev.team], ev.type === SCRAP.Sim.CORE ? 26 : 10, ev.type === SCRAP.Sim.CORE ? 2.2 : 1);
          ring(ev.x, ev.z, TEAM_COLOR[ev.team], true);
          addShake(ev.type === SCRAP.Sim.CORE ? 1.4 : 0.18);
          SCRAP.Sfx.boom(ev.type === SCRAP.Sim.CORE ? 1.2 : 0.4);
        } else if (ev.t === 'spawn') {
          ring(ev.x, ev.z, ACCENT);
          SCRAP.Sfx.chime();
        } else if (ev.t === 'deposit') {
          SCRAP.Sfx.chime();
        }
      }

      // debris physics
      for (const p of debris) {
        if (!p.active) continue;
        p.t += 1 / 60;
        p.vy -= 14 / 60;
        p.mesh.position.x += p.vx / 60;
        p.mesh.position.y += p.vy / 60;
        p.mesh.position.z += p.vz / 60;
        if (p.mesh.position.y < 0.1) { p.mesh.position.y = 0.1; p.vy *= -0.35; p.vx *= 0.7; p.vz *= 0.7; }
        p.mesh.rotation.x += p.rx / 60; p.mesh.rotation.z += p.rz / 60;
        if (p.t > p.life) { p.active = false; p.mesh.visible = false; }
      }

      // tracer travel
      for (const t of tracers) {
        if (!t.active) continue;
        t.t += t.speed / 60 / t.dist;
        if (t.t >= 1) { t.active = false; t.mesh.visible = false; continue; }
        t.mesh.position.set(
          t.from[0] + (t.to[0] - t.from[0]) * t.t,
          t.from[1] + (t.to[1] - t.from[1]) * t.t,
          t.from[2] + (t.to[2] - t.from[2]) * t.t
        );
      }

      for (const fx of fxRings) {
        if (!fx.active) continue;
        fx.t += fx.rate / 60;
        const k = fx.t / fx.rate;
        if (k >= 1) { fx.active = false; fx.mesh.visible = false; continue; }
        fx.mesh.scale.setScalar(0.5 + k * 3.5);
        fx.mesh.material.opacity = 0.85 * (1 - k);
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
      renderer, camera, frame, pickAt, idsInRect, groundPoint, updateCamera, panVector,
      focus(x, z) { cam.tx = x; cam.tz = z; },
    };
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  return { create, TEAM_COLOR, TEAM_CSS, ACCENT };
})();
