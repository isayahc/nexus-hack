// Show Me — Canvas 2D renderer for the traffic loop.
// Reads simulation state; never writes it. Stadium-shaped loop mapped to the
// viewport; cars are oriented along the track and coloured by speed so the
// stop-and-go wave is visible as a red patch drifting backward.
(function (root) {
  const SM = root.SM = root.SM || {};

  function lerp(a, b, t) { return a + (b - a) * t; }
  function mix(c1, c2, t) {
    return [Math.round(lerp(c1[0], c2[0], t)), Math.round(lerp(c1[1], c2[1], t)), Math.round(lerp(c1[2], c2[2], t))];
  }
  const FAST = [42, 182, 216];    // cyan
  const MID = [245, 200, 75];     // amber
  const SLOW = [255, 90, 74];     // red

  function speedColor(ratio) {
    // ratio 0..1 (v / V0)
    if (ratio >= 0.55) return mix(MID, FAST, Math.min(1, (ratio - 0.55) / 0.35));
    return mix(SLOW, MID, Math.min(1, ratio / 0.55));
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1;
    let geo = null;     // track geometry in CSS px

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth || window.innerWidth;
      H = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      computeGeo();
    }

    function computeGeo() {
      // stadium track: bottom straight (L->R), right arc up, top straight (R->L), left arc down
      const R = Math.max(54, Math.min(H * 0.27, W * 0.23));
      const S = Math.max(40, Math.min(W * 0.44, W / 2 - R - 46));
      const cx = W / 2;
      const cy = H * 0.5 + 6;
      const L = SM.Sim.LOOP_LEN;
      const pxLen = 2 * S + 2 * Math.PI * R;
      const k = pxLen / L;                         // px per metre
      const carLen = Math.max(18, Math.min(46, 4.2 * k * 1.15));
      geo = { R, S, cx, cy, pxLen, k, carLen, roadW: carLen * 1.28 };
    }

    // sim metres -> CSS px position + heading. Follows the same order the
    // track is stroked: top straight (L->R) -> right arc (down) -> bottom
    // straight (R->L) -> left arc (up).
    function posAt(s) {
      const { R, S, cx, cy, pxLen } = geo;
      const L = SM.Sim.LOOP_LEN;
      let d = ((((s % L) + L) % L) / L) * pxLen;    // sim metres -> px along the track
      const arc = Math.PI * R;
      if (d < S) {                                  // top straight, moving right
        return { x: cx - S / 2 + d, y: cy - R, ang: 0 };
      }
      d -= S;
      if (d < arc) {                                // right arc, moving down
        const a = -Math.PI / 2 + d / R;
        return { x: cx + S / 2 + Math.cos(a) * R, y: cy + Math.sin(a) * R, ang: Math.atan2(Math.cos(a), -Math.sin(a)) };
      }
      d -= arc;
      if (d < S) {                                  // bottom straight, moving left
        return { x: cx + S / 2 - d, y: cy + R, ang: Math.PI };
      }
      d -= S;
      const a = Math.PI / 2 + d / R;                // left arc, moving up
      return { x: cx - S / 2 + Math.cos(a) * R, y: cy + Math.sin(a) * R, ang: Math.atan2(Math.cos(a), -Math.sin(a)) };
    }

    function trackPath() {
      const { R, S, cx, cy } = geo;
      ctx.beginPath();
      ctx.arc(cx + S / 2, cy, R, -Math.PI / 2, Math.PI / 2, false);      // right arc top->bottom (clockwise in canvas coords)
      ctx.lineTo(cx - S / 2, cy + R);
      ctx.arc(cx - S / 2, cy, R, Math.PI / 2, Math.PI * 1.5, false);
      ctx.closePath();
    }

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function draw(sim, time) {
      if (!geo) computeGeo();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // background
      ctx.fillStyle = '#0e1014';
      ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(W / 2, H * 0.48, 40, W / 2, H * 0.48, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(42,182,216,0.055)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // faint dot grid
      ctx.fillStyle = 'rgba(160,180,200,0.05)';
      const step = 34;
      for (let y = 20; y < H; y += step) for (let x = 20; x < W; x += step) {
        ctx.fillRect(x, y, 1.4, 1.4);
      }

      // road: shoulder, surface, dashed centre line
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      trackPath();
      ctx.strokeStyle = '#171b21';
      ctx.lineWidth = geo.roadW + 10;
      ctx.stroke();
      trackPath();
      ctx.strokeStyle = '#2a3038';
      ctx.lineWidth = geo.roadW;
      ctx.stroke();
      trackPath();
      ctx.strokeStyle = 'rgba(160,176,196,0.16)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([geo.carLen * 0.55, geo.carLen * 0.55]);
      ctx.stroke();
      ctx.setLineDash([]);

      // cars
      const L = SM.Sim.LOOP_LEN;
      const cl = geo.carLen, cw = cl * 0.52;
      for (let i = 0; i < sim.cars.length; i++) {
        const c = sim.cars[i];
        const p = posAt(c.x);
        const ratio = Math.max(0, Math.min(1, c.v / SM.Sim.V0));
        const col = speedColor(ratio);
        const rgb = `rgb(${col[0]},${col[1]},${col[2]})`;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.ang);

        // soft glow for slow / braking cars
        if (c.braking) {
          const pulse = 0.55 + 0.45 * Math.sin(time * 14);
          ctx.fillStyle = `rgba(255,90,74,${0.22 + 0.2 * pulse})`;
          ctx.beginPath(); ctx.arc(0, 0, cl * 1.15, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = `rgba(255,90,74,${0.75 * pulse})`;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(0, 0, cl * (0.95 + 0.25 * (1 - pulse)), 0, Math.PI * 2); ctx.stroke();
        } else if (ratio < 0.32) {
          ctx.fillStyle = 'rgba(255,90,74,0.13)';
          ctx.beginPath(); ctx.arc(0, 0, cl * 0.95, 0, Math.PI * 2); ctx.fill();
        }

        // body (rounded rect, nose points +x)
        roundRect(-cl / 2, -cw / 2, cl, cw, cw * 0.36);
        ctx.fillStyle = rgb;
        ctx.fill();
        // windshield
        roundRect(cl * 0.02, -cw * 0.34, cl * 0.2, cw * 0.68, cw * 0.18);
        ctx.fillStyle = 'rgba(10,14,20,0.62)';
        ctx.fill();
        // headlight
        ctx.fillStyle = 'rgba(255,240,200,0.85)';
        ctx.fillRect(cl * 0.44, -cw * 0.3, cl * 0.05, cw * 0.16);
        ctx.fillRect(cl * 0.44, cw * 0.14, cl * 0.05, cw * 0.16);
        // brake lights when decelerating hard
        if (c.a < -0.6 || c.braking) {
          ctx.fillStyle = '#ff5a4a';
          ctx.fillRect(-cl * 0.49, -cw * 0.34, cl * 0.05, cw * 0.22);
          ctx.fillRect(-cl * 0.49, cw * 0.12, cl * 0.05, cw * 0.22);
        }
        ctx.restore();
      }

      // legend (inside the loop, tiny): stopped -> cruising
      const lx = geo.cx - 86, ly = geo.cy;
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(145,166,188,0.9)';
      ctx.textBaseline = 'middle';
      ctx.fillText('stopped', lx, ly);
      const grad = ctx.createLinearGradient(lx + 50, 0, lx + 114, 0);
      grad.addColorStop(0, 'rgb(255,90,74)');
      grad.addColorStop(0.5, 'rgb(245,200,75)');
      grad.addColorStop(1, 'rgb(42,182,216)');
      ctx.fillStyle = grad;
      ctx.fillRect(lx + 52, ly - 3, 64, 6);
      ctx.fillStyle = 'rgba(145,166,188,0.9)';
      ctx.fillText('cruising', lx + 122, ly);
    }

    window.addEventListener('resize', resize);
    resize();
    return { draw, resize, posAt: (s) => posAt(s) };
  }

  SM.Render = { create, speedColor };
})(typeof window !== 'undefined' ? window : globalThis);
