// YÈSHÌ 夜市 — three.js night market renderer.
// Reads game state; never writes it. Low-poly street with stalls, lantern
// strings, vendors and the courier. Night palette: indigo + lantern amber.
window.SCRAP = window.SCRAP || {};

SCRAP.Render = (() => {
  const lam = (c, o) => new THREE.MeshLambertMaterial({ color: c, ...(o || {}) });
  const basic = (c) => new THREE.MeshBasicMaterial({ color: c });

  function box(w, h, d, material, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x || 0, y || 0, z || 0);
    return m;
  }

  // Canvas-texture sign: hanzi glyphs with tone-marked pinyin below.
  function signTexture(ch, bg, fg, py) {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const c = cv.getContext('2d');
    c.fillStyle = bg; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = 'rgba(255,220,150,0.4)'; c.lineWidth = 10; c.strokeRect(10, 10, 236, 236);
    c.fillStyle = fg;
    const n = ch.length;
    const hSize = n === 1 ? 150 : n === 2 ? 104 : 76;
    c.font = `bold ${hSize}px "Microsoft YaHei", "SimHei", "PingFang SC", "Noto Sans SC", serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(ch, 128, py ? 104 : 138);
    if (py) {
      const pSize = py.length > 14 ? 28 : py.length > 9 ? 33 : 42;
      c.font = `600 ${pSize}px "Segoe UI", system-ui, sans-serif`;
      c.fillStyle = '#ffe2a6';
      c.fillText(py, 128, 214);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 4;
    return tex;
  }

  function makePerson(opts) {
    const g = new THREE.Group();
    const skin = lam(opts.skin || 0xe0b48c);
    const coat = lam(opts.coat || 0x3a6ea5);
    const pants = lam(opts.pants || 0x2a2f3a);
    const legL = box(0.26, 0.62, 0.3, pants, -0.18, 0.31, 0);
    const legR = box(0.26, 0.62, 0.3, pants, 0.18, 0.31, 0);
    const body = box(0.72, 0.72, 0.44, coat, 0, 1.0, 0);
    const armL = box(0.2, 0.6, 0.24, coat, -0.5, 1.02, 0);
    const armR = box(0.2, 0.6, 0.24, coat, 0.5, 1.02, 0);
    const head = box(0.46, 0.44, 0.44, skin, 0, 1.66, 0);
    // plain hair (no conical hat)
    const hairMat = lam(opts.hair || 0x2a1f18);
    const hair = box(0.5, 0.16, 0.5, hairMat, 0, 1.9, -0.02);
    const fringe = box(0.5, 0.1, 0.08, hairMat, 0, 1.81, 0.2);
    g.add(legL, legR, body, armL, armR, head, hair, fringe);
    if (opts.bag) g.add(box(0.5, 0.44, 0.2, lam(0x7a4a2a), 0, 1.0, -0.34));
    return { group: g, legL, legR, armL, armR, body, head };
  }

  function create(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0f1e);
    scene.fog = new THREE.Fog(0x0a0f1e, 30, 78);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 220);

    scene.add(new THREE.HemisphereLight(0x8ea2ff, 0x3a2414, 0.95));
    const moon = new THREE.DirectionalLight(0xa8bcff, 0.6);
    moon.position.set(-12, 30, 8);
    scene.add(moon);

    const streetRoot = new THREE.Group();
    scene.add(streetRoot);

    // ================= GROUND =================
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), lam(0x141a2a));
    ground.rotation.x = -Math.PI / 2;
    streetRoot.add(ground);
    const street = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 52), lam(0x232c42));
    street.rotation.x = -Math.PI / 2; street.position.set(0, 0.02, 0);
    streetRoot.add(street);
    for (const sx of [-6.4, 6.4]) streetRoot.add(box(0.22, 0.12, 52, lam(0x3a4666), sx, 0.06, 0));

    let sd = 99;
    const rnd = () => ((sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < 46; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.5 + rnd() * 1.4, 1.1 + rnd() * 1.0),
        lam(rnd() < 0.5 ? 0x28314a : 0x1f2740));
      s.rotation.x = -Math.PI / 2;
      s.position.set((rnd() - 0.5) * 11, 0.03, (rnd() - 0.5) * 48);
      streetRoot.add(s);
    }

    // ================= BUILDINGS (backdrop) =================
    for (const side of [-1, 1]) {
      let z = -25;
      while (z < 25) {
        const w = 4.5 + rnd() * 3.5, h = 4.5 + rnd() * 5, d = 4.2 + rnd() * 2;
        const bx = side * (12.4 + rnd() * 1.2);
        streetRoot.add(box(5.5, h, d, lam(rnd() < 0.5 ? 0x121a2e : 0x18223a), bx, h / 2, z + w / 2));
        const rows = Math.floor(h / 1.7), cols = Math.max(2, Math.floor(w / 1.6));
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          if (rnd() < 0.45) continue;
          const wm = basic(rnd() < 0.3 ? 0xffd58a : rnd() < 0.6 ? 0xffb45a : 0x9fd0ff);
          const win = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.7), wm);
          win.position.set(side * 9.6, 1.3 + r * 1.65, z + 0.9 + c * 1.35);
          win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
          streetRoot.add(win);
        }
        z += w + 0.15;
      }
    }

    // ================= SUPERMARKET STOREFRONT (south end of the street) =================
    // The store interior (marketRoot) is attached at zOffset; its facade stands at
    // the end of the street with an open doorway, so you walk straight in.
    const SF = SCRAP.Data.STORE;
    const facadeZ = 15.5;                                   // local z in marketRoot
    const marketRoot = new THREE.Group();
    marketRoot.position.set(0, 0, SF.zOffset);
    scene.add(marketRoot);
    {
      const wallMat = lam(0xe9e4d8), stripeMat = lam(0x1f8a7a), frame = lam(0x8a8f96);
      const op = SF.facade.open, w = SF.facade.width;
      // side panels + header above the opening (local coords, marketRoot)
      for (const s of [-1, 1]) {
        const panel = box(w - op, 4.8, 0.5, wallMat, s * (op + (w - op) / 2), 2.4, facadeZ);
        marketRoot.add(panel);
        const st = box(w - op, 0.7, 0.56, stripeMat, s * (op + (w - op) / 2), 1.1, facadeZ + 0.02);
        marketRoot.add(st);
      }
      marketRoot.add(box(op * 2, 1.2, 0.5, wallMat, 0, 4.2, facadeZ));          // header
      marketRoot.add(box(op * 2, 0.35, 0.56, stripeMat, 0, 3.78, facadeZ + 0.02));
      marketRoot.add(box(0.28, 3.6, 0.4, frame, -op, 1.8, facadeZ));           // door frames
      marketRoot.add(box(0.28, 3.6, 0.4, frame, op, 1.8, facadeZ));
      // (the big 超市 sign above the doorway is drawn by the clickable-sign loop)
      // entrance lanterns hanging beside the doorway
      for (const s of [-1, 1]) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshBasicMaterial({ color: s < 0 ? 0xff5a3a : 0xffb347 }));
        l.scale.set(1, 1.18, 1);
        l.position.set(s * (op + 1.4), 3.3, facadeZ + 0.45);
        marketRoot.add(l);
        marketRoot.add(box(0.16, 0.1, 0.16, lam(0x2a1a10), s * (op + 1.4), 3.72, facadeZ + 0.45));
        marketRoot.add(box(0.05, 0.28, 0.05, basic(0xffd27a), s * (op + 1.4), 2.8, facadeZ + 0.45));
      }
    }

    // ================= LANTERNS + LIGHTS =================
    const lanternGeo = new THREE.SphereGeometry(0.34, 10, 8);
    const lanterns = [];
    function addLantern(x, y, z, color, withLight) {
      const m = new THREE.Mesh(lanternGeo, new THREE.MeshBasicMaterial({ color }));
      m.scale.set(1, 1.18, 1);
      m.position.set(x, y, z);
      const cap = box(0.16, 0.1, 0.16, lam(0x2a1a10), x, y + 0.42, z);
      const tassel = box(0.05, 0.28, 0.05, basic(0xffd27a), x, y - 0.5, z);
      streetRoot.add(m, cap, tassel);
      lanterns.push({ mesh: m, cap, tassel, baseX: x, baseY: y, phase: x * 0.7 + z * 0.4 });
      if (withLight) {
        const pl = new THREE.PointLight(color, 46, 28, 1.8);
        pl.position.set(x, y - 0.4, z);
        streetRoot.add(pl);
      }
    }
    for (const [z, withLight] of [[14, true], [4, true], [-6, true], [-16, false]]) {
      streetRoot.add(box(15.4, 0.05, 0.05, lam(0x0d0f14), 0, 5.6, z));
      for (const px of [-7.6, 7.6]) streetRoot.add(box(0.14, 5.6, 0.14, lam(0x1c2333), px, 2.8, z));
      for (let i = 0; i < 5; i++) {
        const u = (i + 0.5) / 5;
        const x = -7.2 + u * 14.4;
        const y = 5.55 - Math.sin(u * Math.PI) * 1.1;
        addLantern(x, y - 0.5, z, i % 2 ? 0xff5a3a : 0xffb347, withLight && i === 2);
      }
    }

    // ================= STALLS =================
    const stations = {};       // id -> { group, ...fx }
    function buildStall(st, side) {
      const g = new THREE.Group();
      g.position.set(st.x, 0, st.z);
      g.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;   // local +z faces the street
      const wood = lam(0x5a3a26), woodDark = lam(0x3f2819);
      g.add(box(3.8, 0.34, 2.7, woodDark, 0, 0.17, 0));
      for (const [px, pz] of [[-1.75, -1.1], [1.75, -1.1], [-1.75, 1.1], [1.75, 1.1]]) {
        g.add(box(0.16, 3.1, 0.16, wood, px, 1.85, pz));
      }
      const roofColor = st.id === 'tea' ? 0x1f6e63 : st.id === 'noodle' ? 0xb03a2a : st.id === 'fruit' ? 0xc98a1e : 0x8a2f5a;
      const roof = box(4.5, 0.16, 3.4, lam(roofColor), 0, 3.5, 0.15);
      roof.rotation.x = 0.16;
      g.add(roof);
      g.add(box(4.6, 0.12, 0.2, lam(0xffd27a), 0, 3.86, 1.75));
      g.add(box(3.6, 0.85, 0.7, wood, 0, 0.75, 0.95));
      g.add(box(3.7, 0.08, 0.8, lam(0x7a5236), 0, 1.2, 0.95));
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25),
        new THREE.MeshBasicMaterial({ map: signTexture(st.sign, '#170f0c', '#ffd27a', st.signPy) }));
      sign.position.set(0, 4.35, 0.1);
      g.add(sign);
      g.add(box(1.4, 1.4, 0.08, lam(0x241610), 0, 4.35, 0.03));

      const fx = { group: g, kind: st.id, steam: [] };
      const vendor = makePerson({
        coat: st.id === 'tea' ? 0x1f6e63 : st.id === 'noodle' ? 0xb03a2a : st.id === 'fruit' ? 0xc98a1e : 0x8a2f5a,
        hair: 0x241a14,
      });
      vendor.group.position.set(0, 0.1, -0.55);
      vendor.group.rotation.y = Math.PI;
      g.add(vendor.group);
      fx.vendor = vendor;

      if (st.id === 'tea') {
        const pot = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), lam(0x2ab6d8));
        pot.position.set(-0.6, 1.56, 0.95); pot.scale.y = 0.85;
        g.add(pot);
        g.add(box(0.36, 0.08, 0.08, lam(0x2ab6d8), -0.24, 1.62, 0.95));
        for (const cx of [-0.05, 0.45, 0.95]) {
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.16, 8), lam(0xf2ead8));
          cup.position.set(cx, 1.32, 0.95);
          g.add(cup);
        }
      } else if (st.id === 'noodle') {
        for (const bx of [-0.7, 0.05, 0.8]) {
          const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.16, 0.2, 10), lam(0xf2ead8));
          bowl.position.set(bx, 1.34, 0.95);
          g.add(bowl);
          const soup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 10), lam(0xc98a2a));
          soup.position.set(bx, 1.45, 0.95);
          g.add(soup);
        }
        const steamMat = new THREE.MeshBasicMaterial({ color: 0xfff2dd, transparent: true, opacity: 0.35 });
        for (let i = 0; i < 6; i++) {
          const s = new THREE.Mesh(new THREE.SphereGeometry(0.1 + (i % 3) * 0.04, 6, 5), steamMat.clone());
          g.add(s);
          fx.steam.push({ mesh: s, phase: i / 6, bx: [-0.7, 0.05, 0.8][i % 3] });
        }
      } else if (st.id === 'fruit') {
        const cols = [0xff8a3a, 0xff5a4a, 0x8ecf4a, 0xffc84b];
        for (let i = 0; i < 9; i++) {
          const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), lam(cols[i % cols.length]));
          f.position.set(-1.05 + (i % 4) * 0.42 + (i > 3 ? 0.2 : 0), 1.4 + (i > 3 ? 0.22 : 0) + (i > 7 ? 0.22 : 0), 0.95);
          g.add(f);
        }
      } else if (st.id === 'lantern') {
        for (let i = 0; i < 3; i++) {
          const l = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), basic(i % 2 ? 0xff5a3a : 0xffb347));
          l.position.set(-1.1 + i * 1.1, 2.4, 0.9);
          g.add(l);
          fx.steam.push({ mesh: l, phase: i * 0.3, bx: -1.1 + i * 1.1, swing: true });
        }
      }
      // "done" check lamp above the sign (hidden until the order is served)
      const doneLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), basic(0x3ddc84));
      doneLamp.position.set(0, 4.35 + 0.85, 0.1);
      doneLamp.visible = false;
      g.add(doneLamp);
      fx.doneLamp = doneLamp;

      streetRoot.add(g);
      stations[st.id] = fx;
    }
    for (const st of SCRAP.Data.STATIONS) {
      if (st.type === 'stall') buildStall(st, st.x < 0 ? -1 : 1);
    }

    // gate keeper NPC (beside the supermarket entrance, facing up the street)
    const keeper = makePerson({ coat: 0x8a2f24, hair: 0x2a1f18, bag: false });
    const gst = SCRAP.Data.STATIONS.find((s) => s.id === 'gate') || { x: 3.6, z: -21.5 };
    keeper.group.position.set(gst.x, 0, gst.z);
    keeper.group.rotation.y = 0;
    streetRoot.add(keeper.group);

    // ================= SUPERMARKET INTERIOR (attached south of the street) =================
    (function buildMarket() {
      const M = marketRoot;
      // bright store lighting (point lights with falloff, so the night street stays dark)
      const l1 = new THREE.PointLight(0xfff1dc, 95, 46, 1.6); l1.position.set(-6, 4.8, 8); M.add(l1);
      const l2 = new THREE.PointLight(0xfff1dc, 95, 46, 1.6); l2.position.set(6, 4.8, 8); M.add(l2);
      const l3 = new THREE.PointLight(0xfff1dc, 95, 46, 1.6); l3.position.set(0, 4.8, -6); M.add(l3);

      // checker-tile floor (one mesh, canvas texture)
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
      const cc = cv.getContext('2d');
      cc.fillStyle = '#ddd8cb'; cc.fillRect(0, 0, 128, 128);
      cc.fillStyle = '#cdc7b6'; cc.fillRect(0, 0, 64, 64); cc.fillRect(64, 64, 64, 64);
      const tileTex = new THREE.CanvasTexture(cv);
      tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping; tileTex.repeat.set(14, 16);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 32), new THREE.MeshLambertMaterial({ map: tileTex }));
      floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.01, 0);
      M.add(floor);

      // walls (north, west, east; south open with entrance pillars)
      const wallMat = lam(0xe9e4d8), stripe = lam(0x1f8a7a);
      M.add(box(28, 5, 0.5, wallMat, 0, 2.5, -15.5));
      M.add(box(0.5, 5, 31.5, wallMat, -13.5, 2.5, 0));
      M.add(box(0.5, 5, 31.5, wallMat, 13.5, 2.5, 0));
      M.add(box(28, 0.7, 0.56, stripe, 0, 1.1, -15.48));
      M.add(box(0.56, 0.7, 31.5, stripe, -13.48, 1.1, 0));
      M.add(box(0.56, 0.7, 31.5, stripe, 13.48, 1.1, 0));
      const pillar = lam(0x8a8f96);
      // entrance: floor mat just inside the facade opening
      M.add(box(4.8, 0.05, 1.0, lam(0x1f8a7a), 0, 0.04, 14.5));
      // ceiling light panels
      for (const [lx, lz] of [[-6, 8], [6, 8], [-6, -2], [6, -2], [-6, -11], [6, -11]]) {
        M.add(box(4.6, 0.12, 1.5, basic(0xfff8e8), lx, 4.7, lz));
      }

      // ---- fixtures ----
      // fruit stand (x -12.3..-6.7, z 6.7..11.8)
      M.add(box(5.4, 0.95, 5.0, lam(0xb98a56), -9.5, 0.48, 9.25));
      M.add(box(5.6, 0.12, 5.2, lam(0x8a6238), -9.5, 1.0, 9.25));
      // apples at (-11, 9.9)
      for (let i = 0; i < 10; i++) {
        const a = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), lam(i % 3 ? 0xd94a3a : 0xe86a3a));
        a.position.set(-11 + ((i % 5) - 2) * 0.5, 1.28 + (i > 4 ? 0.3 : 0), 9.9 + (i > 4 ? ((i % 3) - 1) * 0.4 : 0));
        M.add(a);
      }
      // bananas at (-7.9, 9.9)
      for (let i = 0; i < 7; i++) {
        const b = box(0.62, 0.16, 0.2, lam(0xf2d23a), -7.9 + ((i % 4) - 1.5) * 0.4, 1.22 + (i > 3 ? 0.2 : 0), 9.9 + (i > 3 ? 0.3 : 0) + (i % 2) * 0.25);
        b.rotation.y = (i % 3 - 1) * 0.4;
        M.add(b);
      }
      // mixed fruit near the 水果 sign
      for (let i = 0; i < 6; i++) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), lam(i % 2 ? 0xff8a3a : 0x8ecf4a));
        f.position.set(-10.4 + i * 0.42, 1.28, 7.9 + (i % 2) * 0.45);
        M.add(f);
      }
      // vegetable stand (x -12.3..-7.2, z -0.3..4.8)
      M.add(box(5.0, 0.95, 4.9, lam(0x9aa86a), -9.75, 0.48, 2.25));
      M.add(box(5.2, 0.12, 5.1, lam(0x6f7d4f), -9.75, 1.0, 2.25));
      for (let i = 0; i < 10; i++) {
        const crate = box(0.8, 0.34, 0.8, lam(i % 2 ? 0x4f8a3a : 0x5f9a4a), -11.4 + (i % 5) * 0.85, 1.22 + (i > 4 ? 0.36 : 0), 1.1 + (i > 4 ? 0.5 : 0) + (i % 2) * 1.6);
        M.add(crate);
      }
      // drinks fridges on the west wall (x center -11.7)
      for (const fz of [-2.5, -6, -9.5]) {
        M.add(box(2.1, 2.4, 3.3, lam(0xeef1f2), -11.75, 1.2, fz));
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.0), new THREE.MeshBasicMaterial({ color: 0xbfe4f2, transparent: true, opacity: 0.38 }));
        glass.position.set(-10.68, 1.25, fz);
        glass.rotation.y = Math.PI / 2;
        M.add(glass);
        for (let k = 0; k < 4; k++) {
          const col = fz === -2.5 ? 0xf4f6f8 : fz === -6 ? 0x6ab7ff : 0xb07a3a;
          const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.42, 7), lam(col));
          bottle.position.set(-10.82, 1.05 + (k % 2) * 0.55, fz - 1.05 + k * 0.7);
          M.add(bottle);
        }
        M.add(box(0.06, 0.1, 3.1, basic(0xfff8e8), -10.64, 2.42, fz));
      }
      // center gondola shelves (x -4, 0.5, 5; z -12..1)
      const prodCols = [0xd94a3a, 0xe8a33a, 0x3a9ad9, 0x4ab06a, 0xc94a9a, 0xe8d23a, 0x8a5ad9, 0xf2f2f2, 0x2ab6d8];
      for (const gx of [-4, 0.5, 5]) {
        M.add(box(1.6, 0.24, 13, lam(0x9aa0a8), gx, 0.12, -5.5));
        M.add(box(0.12, 1.9, 13, lam(0xd9dce0), gx, 1.1, -5.5));
        for (const side of [-1, 1]) {
          for (const by of [0.62, 1.12, 1.62]) {
            M.add(box(0.66, 0.06, 13, lam(0xeef0f2), gx + side * 0.72, by, -5.5));
          }
          for (let z = -11.4; z <= 0.7; z += 1.05) {
            for (const by of [0.62, 1.12, 1.62]) {
              if (rnd() < 0.18) continue;
              const c = prodCols[(rnd() * prodCols.length) | 0];
              M.add(box(0.46, 0.32, 0.72, lam(c), gx + side * 0.74, by + 0.2, z));
            }
          }
        }
      }
      // instant-noodle cups at (-4, -7) on the aisle side of gondola 1
      for (let i = 0; i < 3; i++) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.34, 9), lam(i % 2 ? 0xd94a3a : 0xf2ead8));
        cup.position.set(-3.26, 0.98, -7.5 + i * 0.5);
        M.add(cup);
      }
      // rice sacks near (0.5, -9.5) beside gondola 2
      for (let i = 0; i < 3; i++) {
        M.add(box(0.62, 0.42, 0.5, lam(0xf4f1e6), 2.05, 0.22 + i * 0.42, -9.5 + (i % 2) * 0.15));
        M.add(box(0.64, 0.1, 0.52, lam(0x2ab6d8), 2.05, 0.3 + i * 0.42, -9.5 + (i % 2) * 0.15));
      }
      // egg cartons at (5, -5.5) + bread loaves at (5, -1.5) on gondola 3 aisle side
      for (let i = 0; i < 3; i++) M.add(box(0.5, 0.16, 0.42, lam(0xd9c9a8), 5.74, 0.98, -5.8 + i * 0.5));
      for (let i = 0; i < 3; i++) {
        const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), lam(0xb07a3a));
        loaf.scale.set(1.0, 0.6, 1.3);
        loaf.position.set(5.74, 0.98, -1.8 + i * 0.5);
        M.add(loaf);
      }
      // freezer at (10, -10.2)
      M.add(box(4.5, 1.05, 3.9, lam(0xf2f4f6), 10, 0.55, -10.2));
      M.add(box(3.9, 0.1, 3.3, new THREE.MeshBasicMaterial({ color: 0xa8dcf5, transparent: true, opacity: 0.75 }), 10, 1.1, -10.2));
      for (let i = 0; i < 6; i++) {
        M.add(box(0.42, 0.24, 0.42, lam(prodCols[i % prodCols.length]), 8.5 + (i % 3) * 1.5, 1.24, -11.1 + ((i / 3) | 0) * 1.8));
      }
      // checkout counter at (9.2, 11)
      M.add(box(5.7, 1.05, 2.9, lam(0xcfd3d8), 9.2, 0.52, 11));
      M.add(box(2.6, 0.08, 0.9, lam(0x2a3038), 8.2, 1.09, 11.3));
      M.add(box(0.72, 0.6, 0.62, lam(0x2a3038), 10.9, 1.36, 10.7));
      M.add(box(0.5, 0.3, 0.06, basic(0x8fe0c8), 10.9, 1.52, 10.38));

      // ---- floating hanzi signs for every clickable word ----
      for (const g of SCRAP.Data.GROCERY) {
        const n = g.hanzi.length;
        const size = g.big ? 2.1 : (n >= 3 ? 1.3 : 1.45);
        const tex = signTexture(g.hanzi, '#0f1a22', '#ffe2a6', g.syllables.map((s) => s.py).join(' '));
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(size, size),
          new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
        sign.position.set(g.x, g.signY, g.z);
        M.add(sign);
      }
    })();

    // ================= PLAYER =================
    const player = makePerson({ coat: 0xf5c84b, pants: 0x2a3140, hair: 0x2a1f18, bag: true });
    scene.add(player.group);

    // mission marker (floating gold diamond)
    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), basic(0xffd27a));
    scene.add(marker);
    const markerRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 6, 20), basic(0xffb347));
    markerRing.rotation.x = Math.PI / 2;
    scene.add(markerRing);

    // ================= FX =================
    const rings = [];
    const ringGeo = new THREE.RingGeometry(0.5, 0.68, 24);
    function burst(x, z, color) {
      let r = rings.find((f) => !f.active);
      if (!r) {
        r = { mesh: new THREE.Mesh(ringGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, side: THREE.DoubleSide })), active: false, t: 0 };
        r.mesh.rotation.x = -Math.PI / 2; r.mesh.renderOrder = 8;
        scene.add(r.mesh); rings.push(r);
      }
      r.active = true; r.t = 0; r.mesh.visible = true;
      r.mesh.material.color.setHex(color || 0xffd27a);
      r.mesh.material.opacity = 0.95;
      r.mesh.position.set(x, 0.15, z);
    }
    const sparks = [];
    const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    function sparkle(x, z, color, n) {
      for (let i = 0; i < (n || 8); i++) {
        let p = sparks.find((s) => !s.active);
        if (!p) {
          p = { mesh: new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: 0xffffff })), active: false };
          scene.add(p.mesh); sparks.push(p);
        }
        p.active = true; p.t = 0; p.life = 0.55 + Math.random() * 0.35;
        p.mesh.visible = true;
        p.mesh.material.color.setHex(color || 0xffd27a);
        p.mesh.position.set(x + (Math.random() - 0.5) * 0.6, 1.6 + Math.random() * 0.8, z + (Math.random() - 0.5) * 0.6);
        p.vx = (Math.random() - 0.5) * 4; p.vz = (Math.random() - 0.5) * 4; p.vy = 2.5 + Math.random() * 3;
      }
    }

    // ================= CAMERA =================
    const cam = { x: 0, y: 9, z: 27, zoom: 1, tx: 0, ty: 9, tz: 27 };
    function frame(state, dt) {
      const t = state.time;
      // lanterns sway
      for (const l of lanterns) {
        const sw = Math.sin(t * 1.3 + l.phase) * 0.07;
        l.mesh.position.x = l.baseX + sw;
        l.cap.position.x = l.baseX + sw;
        l.tassel.position.x = l.baseX + sw + Math.sin(t * 2.1 + l.phase) * 0.04;
      }
      // vendors + keeper idle
      for (const st of SCRAP.Data.STATIONS) {
        const fx = stations[st.id];
        if (fx && fx.vendor) {
          fx.vendor.group.position.y = 0.1 + Math.sin(t * 2 + st.x) * 0.03;
          fx.vendor.armL.rotation.x = Math.sin(t * 1.5 + st.z) * 0.12;
        }
        if (fx && fx.steam) {
          for (const s of fx.steam) {
            if (s.swing) { s.mesh.position.x = s.bx + Math.sin(t * 1.4 + s.phase) * 0.08; continue; }
            const u = (t * 0.35 + s.phase) % 1;
            s.mesh.position.set(s.bx, 1.55 + u * 0.9, 0.95);
            s.mesh.material.opacity = 0.35 * (1 - u);
            s.mesh.scale.setScalar(0.7 + u * 0.9);
          }
        }
      }
      keeper.armR.rotation.x = Math.sin(t * 2.4) * 0.25;        // waves

      // player transform + walk cycle
      const p = state.player;
      player.group.position.set(p.x, 0, p.z);
      player.group.rotation.y = p.yaw;
      const walk = p.moving ? Math.sin(t * 10) * 0.55 : 0;
      player.legL.rotation.x = walk;
      player.legR.rotation.x = -walk;
      player.armL.rotation.x = -walk * 0.7;
      player.armR.rotation.x = walk * 0.7;
      player.body.position.y = 1.0 + (p.moving ? Math.abs(Math.sin(t * 10)) * 0.05 : 0);

      // station states
      for (const st of SCRAP.Data.STATIONS) {
        const fx = stations[st.id];
        if (fx && fx.doneLamp) fx.doneLamp.visible = state.doneStations.has(st.id);
      }
      // marker above the active station
      const act = state.activeStation;
      if (act) {
        marker.visible = markerRing.visible = true;
        const my = (act.type === 'stall' ? 5.35 : 3.1) + Math.sin(t * 2.6) * 0.14;
        marker.position.set(act.x, my, act.z);
        marker.rotation.y = t * 1.8;
        markerRing.position.set(act.x, my, act.z);
        markerRing.scale.setScalar(1 + Math.sin(t * 4) * 0.1);
      } else {
        marker.visible = markerRing.visible = false;
      }

      // camera follows the courier
      const zoom = state.zoom || 1;
      const tx = p.x * 0.9, ty = 9.2 * zoom, tz = p.z + 11.5 * zoom;
      cam.tx = tx; cam.ty = ty; cam.tz = tz;
      const k = 1 - Math.pow(0.002, dt);
      cam.x += (tx - cam.x) * k;
      cam.y += (ty - cam.y) * k;
      cam.z += (tz - cam.z) * k;
      camera.position.set(cam.x, cam.y, cam.z);
      camera.lookAt(p.x, 1.3, p.z - 1.6);

      // fx pools
      for (const r of rings) {
        if (!r.active) continue;
        r.t += dt / 0.55;
        if (r.t >= 1) { r.active = false; r.mesh.visible = false; continue; }
        r.mesh.scale.setScalar(0.6 + r.t * 5.5);
        r.mesh.material.opacity = 0.95 * (1 - r.t);
      }
      for (const sp of sparks) {
        if (!sp.active) continue;
        sp.t += dt;
        sp.vy -= 9 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        sp.mesh.rotation.x += 4 * dt; sp.mesh.rotation.y += 3 * dt;
        if (sp.t > sp.life) { sp.active = false; sp.mesh.visible = false; }
      }

      renderer.render(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    function groundPoint(px, py) {
      const rect = renderer.domElement.getBoundingClientRect();
      const nd = new THREE.Vector2(((px - rect.left) / rect.width) * 2 - 1, -((py - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(nd, camera);
      const t = -raycaster.ray.origin.y / raycaster.ray.direction.y;
      if (!isFinite(t) || t < 0) return null;
      const p = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, t);
      return { x: p.x, z: p.z };
    }

    function stationScreenPos(x, z, y) {
      const v = new THREE.Vector3(x, y || 2.2, z).project(camera);
      const r = renderer.domElement.getBoundingClientRect();
      return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, behind: v.z > 1 };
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
      renderer, camera, frame, groundPoint, stationScreenPos, burst, sparkle, resize,
      snapCamera() { cam.x = cam.tx; cam.y = cam.ty; cam.z = cam.tz; },
    };
  }

  return { create, makePerson };
})();
