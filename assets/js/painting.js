/* MacGaming painted meadow.
   A procedural impressionist landscape. Brush strokes sample a hidden reference scene
   (sky, hills, a tree and a person playing on a laptop), then the grass, clouds, pollen
   and the laptop screen keep moving. No image files and no AI images are used.
   window.MGPaint.mount(canvas)  paints a scene (data-painting="meadow" or "banner").
   window.MGPaint.grass(canvas)  draws a strip of swaying grass along the canvas bottom. */
(() => {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const LINEN = "#EFE6D3";

  // ---------- helpers ----------
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const PERM = (() => {
    const r = rng(20261208);
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    return Uint8Array.from(p.concat(p));
  })();
  // Smooth value noise, 0..1.
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const X = xi & 255, Y = yi & 255;
    const h = (i, j) => PERM[PERM[X + i] + Y + j] / 255;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = h(0, 0), b = h(1, 0), c = h(0, 1), d = h(1, 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const hexRGB = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const makeCanvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };

  // Wind angle (radians) for a blade at x. Gusts roll across the meadow.
  function wind(t, x, S) {
    const xs = x / S;
    const gust = Math.max(0, Math.sin(t * 0.42 + 0.8));
    return (
      0.08 * Math.sin(t * 1.7 + xs * 0.012) +
      0.13 * (noise(xs * 0.0025 + t * 0.32, t * 0.11) - 0.5) * 2 +
      0.2 * gust * gust * gust * (0.7 + 0.3 * Math.sin(xs * 0.006 - t * 2.4))
    );
  }

  // ---------- scene layout ----------
  function layoutFor(W, H, variant) {
    const wide = W / H >= 1.05;
    const banner = variant === "banner";
    const S = Math.min(W, H) / 900;
    let u, ax, ay;
    if (banner) { u = Math.min(H * 0.26, W * 0.1); ax = W * (wide ? 0.82 : 0.74); ay = H * 0.9; }
    else if (wide) { u = Math.min(H * 0.2, W * 0.13); ax = W * 0.76; ay = H * 0.76; }
    else { u = Math.min(H * 0.125, W * 0.3); ax = W * 0.6; ay = H * 0.88; }
    const L = { W, H, S, u, ax, ay, wide, banner, m: Math.round(22 * S) };
    const open = wide || banner;
    L.crownK = open ? 1 : 0.8;
    L.crownDX = open ? 0.15 : 0.45;
    L.sun = open
      ? { x: W * 0.5, y: H * (banner ? 0.26 : 0.16), r: Math.min(W, H) * 0.05 }
      : { x: W * 0.86, y: H * 0.06, r: W * 0.07 };
    L.haze = open
      ? { x: W * 0.26, y: H * (banner ? 0.52 : 0.42), rx: W * 0.4, ry: H * (banner ? 0.55 : 0.38) }
      : { x: W * 0.42, y: H * 0.32, rx: W * 0.8, ry: H * 0.32 };
    L.farBase = H * (banner ? 0.68 : wide ? 0.645 : 0.68);
    L.midBase = H * (banner ? 0.79 : wide ? 0.725 : 0.76);
    L.meadowY = H * (banner ? 0.965 : wide ? 0.885 : 0.935);
    return L;
  }
  const farY = (L, x) => L.farBase - L.H * 0.035 * Math.sin((x / L.W) * 3.1 + 0.7) - L.H * 0.03 * (noise((x / L.W) * 4 + 9, 1.3) - 0.5);
  const midY = (L, x) => L.midBase - L.H * 0.04 * Math.sin((x / L.W) * 2.3 + 2.1) - L.H * 0.025 * (noise((x / L.W) * 5 + 3, 7.7) - 0.5);
  function hillY(L, x) {
    const dx = x - L.ax;
    const span = L.wide || L.banner ? L.W * 0.36 : L.W * 0.72;
    if (dx < 0) return L.ay + (L.meadowY - L.ay) * 1.15 * Math.min(1.5, (dx / span) ** 2);
    return L.ay + L.H * 0.05 * (dx / span) ** 2;
  }
  const topY = (L, x) => Math.min(farY(L, x), midY(L, x), hillY(L, x), L.meadowY);

  const CROWN = [[0, 0, 0.75], [-0.6, 0.15, 0.55], [0.62, 0.1, 0.58], [-0.25, -0.45, 0.55], [0.35, -0.5, 0.5],
    [-0.9, 0.45, 0.38], [0.92, 0.5, 0.4], [0.05, 0.45, 0.6], [-0.45, 0.58, 0.42], [0.5, 0.62, 0.42], [-0.05, -0.78, 0.38]];
  function treeFor(L) {
    const k = L.u * L.crownK;
    const cx = L.ax + L.crownDX * L.u, cy = L.ay - 2.25 * k;
    return {
      k, cx, cy,
      circles: CROWN.map(([x, y, r]) => [cx + x * k, cy + y * k, r * k]),
      trunk: { bx: L.ax + 0.3 * L.u, by: L.ay + 0.05 * L.u, tx: cx + 0.05 * k, ty: cy + 0.55 * k, wb: 0.26 * L.u, wt: 0.12 * k },
    };
  }

  // The person, in figure units (1 = seated height), hips at the origin, facing left.
  const FIG = {
    farLeg: [[0.0, -0.07], [-0.36, -0.16], [-0.74, -0.05]],
    nearLeg: [[0.03, -0.06], [-0.4, -0.2], [-0.8, -0.06]],
    torso: [[0.2, -0.03], [-0.07, -0.07], [-0.03, -0.34], [0.02, -0.5], [0.24, -0.52]],
    torsoShade: [[0.2, -0.03], [0.1, -0.05], [0.15, -0.5], [0.24, -0.52]],
    farArm: [[0.13, -0.48], [0.03, -0.29], [-0.15, -0.26]],
    neck: [[0.1, -0.52], [0.09, -0.6]],
    head: [0.07, -0.7, 0.115],
    hair: [0.125, -0.715, 0.085, 0.1],
    brim: [0.07, -0.795, 0.215, 0.042],
    hatCrown: [-0.035, -0.905, 0.21, 0.11],
    band: [-0.035, -0.825, 0.21, 0.03],
    base: [[-0.02, -0.215], [-0.41, -0.29]],
    screen: [[-0.41, -0.29], [-0.25, -0.255], [-0.18, -0.55], [-0.34, -0.585]],
    nearSleeve: [[0.17, -0.47], [0.08, -0.29]],
    nearForearm: [[0.08, -0.29], [-0.12, -0.24]],
    hand: [-0.14, -0.24, 0.042],
  };

  function drawFigure(ctx, L) {
    const u = L.u;
    const P = (q) => [L.ax + q[0] * u, L.ay + q[1] * u];
    const path = (pts) => { ctx.beginPath(); pts.forEach((q, i) => { const [x, y] = P(q); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); };
    const limb = (pts, w, color) => { ctx.strokeStyle = color; ctx.lineWidth = w * u; path(pts); ctx.stroke(); };
    const poly = (pts, color) => { ctx.fillStyle = color; path(pts); ctx.closePath(); ctx.fill(); };
    const ell = (x, y, rx, ry, color, rot = 0) => { const [px, py] = P([x, y]); ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(px, py, rx * u, ry * u, rot, 0, Math.PI * 2); ctx.fill(); };
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ell(-0.32, 0.0, 0.64, 0.06, "rgba(58,66,110,0.35)");
    limb(FIG.farLeg, 0.13, "#2D4570");
    ell(-0.79, -0.07, 0.08, 0.05, "#D6D1C6");
    limb(FIG.nearLeg, 0.15, "#3E5F96");
    ell(-0.86, -0.08, 0.09, 0.055, "#F3F0E8");
    limb(FIG.farArm, 0.075, "#D9D2C5");
    poly(FIG.torso, "#F3EEE4");
    poly(FIG.torsoShade, "#C8C2DA");
    limb(FIG.neck, 0.07, "#9E6849");
    const [hx, hy, hr] = FIG.head;
    ell(hx, hy, hr, hr * 1.05, "#B98260");
    ell(hx - hr * 0.95, hy + 0.012, 0.026, 0.02, "#B98260");
    const [hax, hay, harx, hary] = FIG.hair;
    ell(hax, hay, harx, hary, "#2A1D16");
    const [bx, by, brx, bry] = FIG.brim;
    ell(bx, by, brx, bry, "#E3BF6A", -0.06);
    const [cx0, cy0, cw, ch] = FIG.hatCrown;
    const [c1x, c1y] = P([cx0, cy0]);
    ctx.fillStyle = "#ECCB7B";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(c1x, c1y, cw * u, ch * u, 0.03 * u); else ctx.rect(c1x, c1y, cw * u, ch * u);
    ctx.fill();
    const [b0x, b0y] = P([FIG.band[0], FIG.band[1]]);
    ctx.fillStyle = "#21452F";
    ctx.fillRect(b0x, b0y, FIG.band[2] * u, FIG.band[3] * u);
    limb(FIG.base, 0.035, "#C9CED6");
    poly(FIG.screen, "#1C2531");
    limb(FIG.nearSleeve, 0.09, "#EEE8DC");
    limb(FIG.nearForearm, 0.068, "#B98260");
    const [hdx, hdy, hdr] = FIG.hand;
    ell(hdx, hdy, hdr, hdr * 0.8, "#B98260");
    ctx.restore();
  }

  // ---------- reference scene (hidden; the strokes sample it) ----------
  function fillUnder(ctx, L, fy, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(-L.m, L.H + L.m);
    const n = 120;
    for (let i = 0; i <= n; i++) {
      const x = -L.m + (i / n) * (L.W + 2 * L.m);
      ctx.lineTo(x, fy(x));
    }
    ctx.lineTo(L.W + L.m, L.H + L.m);
    ctx.closePath();
    ctx.fill();
  }
  function vgrad(ctx, y0, y1, stops) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    return g;
  }
  function softEllipse(ctx, x, y, rx, ry, inner, outer) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSkyRef(ctx, L) {
    const { W, H, m } = L;
    ctx.fillStyle = vgrad(ctx, 0, H * 0.72, [[0, "#6A9FDA"], [0.42, "#A7C8EA"], [0.78, "#E8DEC2"], [1, "#F4DCA6"]]);
    ctx.fillRect(-m, -m, W + 2 * m, H + 2 * m);
    softEllipse(ctx, L.haze.x, L.haze.y, L.haze.rx, L.haze.ry, "rgba(250,244,228,0.8)", "rgba(250,244,228,0)");
    softEllipse(ctx, L.sun.x, L.sun.y, L.sun.r * 7, L.sun.r * 7, "rgba(255,240,190,0.95)", "rgba(255,236,170,0)");
    softEllipse(ctx, L.sun.x, L.sun.y, L.sun.r * 1.7, L.sun.r * 1.7, "rgba(255,250,225,1)", "rgba(255,246,206,0)");
    ctx.fillStyle = "#FFF8DF";
    ctx.beginPath();
    ctx.arc(L.sun.x, L.sun.y, L.sun.r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLandRef(ctx, L, T, rand) {
    const { W, H, m, S } = L;
    fillUnder(ctx, L, (x) => farY(L, x), vgrad(ctx, L.farBase - H * 0.06, L.midBase, [[0, "#97A6D4"], [1, "#B9C2DE"]]));
    for (let x = -m; x < W + m; x += W / 70) {
      if (rand() < 0.45) {
        const y = farY(L, x);
        ctx.fillStyle = rand() < 0.5 ? "#6F8F8C" : "#7F9C86";
        ctx.beginPath();
        ctx.ellipse(x, y - H * 0.008, W * (0.008 + rand() * 0.01), H * (0.012 + rand() * 0.016), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    fillUnder(ctx, L, (x) => midY(L, x), vgrad(ctx, L.midBase - H * 0.06, L.meadowY, [[0, "#A9C97A"], [1, "#7FA65A"]]));
    fillUnder(ctx, L, (x) => hillY(L, x), vgrad(ctx, L.ay - L.u * 0.1, L.meadowY + H * 0.05, [[0, "#B8D670"], [0.5, "#8DB651"], [1, "#5E8F3E"]]));
    ctx.fillStyle = vgrad(ctx, L.meadowY, H, [[0, "#86B24E"], [1, "#46753A"]]);
    ctx.fillRect(-m, L.meadowY, W + 2 * m, H - L.meadowY + m);
    // Poppies and daisies in the meadow.
    const flowers = Math.round((W + 2 * m) / (12 * S));
    for (let i = 0; i < flowers; i++) {
      const x = -m + rand() * (W + 2 * m);
      const y = L.meadowY + rand() * (H - L.meadowY);
      const depth = (y - L.meadowY) / (H - L.meadowY + 1);
      const r = (2 + rand() * 4) * S * (0.6 + depth);
      const p = rand();
      ctx.fillStyle = p < 0.55 ? "#D9482B" : p < 0.7 ? "#E8734E" : p < 0.85 ? "#F2D35E" : "#F5F1E6";
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.3, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // A few poppies on the hillsides.
    for (let i = 0; i < flowers / 3; i++) {
      const x = -m + rand() * (W + 2 * m);
      const y = topY(L, x) + rand() * (L.meadowY - topY(L, x));
      if (y > L.meadowY) continue;
      ctx.fillStyle = rand() < 0.7 ? "#D65A3A" : "#F0D36A";
      ctx.beginPath();
      ctx.arc(x, y, (1.2 + rand() * 1.8) * S, 0, Math.PI * 2);
      ctx.fill();
    }
    // Colored shade under the tree (green with a violet cast).
    softEllipse(ctx, L.ax + 0.05 * L.u, L.ay + 0.03 * L.u, 1.35 * L.u * L.crownK, 0.16 * L.u, "rgba(46,84,56,0.9)", "rgba(46,84,56,0)");
    softEllipse(ctx, L.ax + 0.05 * L.u, L.ay + 0.03 * L.u, 1.1 * L.u * L.crownK, 0.12 * L.u, "rgba(92,96,150,0.32)", "rgba(92,96,150,0)");
    // Trunk with a lit edge and a violet shadow edge.
    const t = T.trunk;
    const trunkPath = (side) => {
      ctx.beginPath();
      ctx.moveTo(t.bx - t.wb / 2, t.by);
      ctx.quadraticCurveTo(t.bx - t.wb * 0.2, (t.by + t.ty) / 2, t.tx - t.wt / 2, t.ty);
      ctx.lineTo(t.tx + t.wt / 2 * side, t.ty);
      ctx.quadraticCurveTo(t.bx + t.wb * 0.25 * side, (t.by + t.ty) / 2, t.bx + (t.wb / 2) * side, t.by);
      ctx.closePath();
    };
    ctx.fillStyle = "#5A4535"; trunkPath(1); ctx.fill();
    ctx.fillStyle = "#7E6450"; trunkPath(-0.3); ctx.fill();
    ctx.strokeStyle = "#4A3A30";
    ctx.lineCap = "round";
    [[-0.7, -0.2], [0.75, -0.15], [-0.3, -0.6], [0.4, -0.55]].forEach(([dx, dy]) => {
      ctx.lineWidth = T.k * 0.05;
      ctx.beginPath();
      ctx.moveTo(t.tx, t.ty);
      ctx.quadraticCurveTo(t.tx + dx * T.k * 0.4, t.ty + dy * T.k * 0.2, T.cx + dx * T.k, T.cy + dy * T.k);
      ctx.stroke();
    });
    // Crown: dark mass, mid tone toward the sun, highlights, violet shade underneath.
    const sd = Math.hypot(L.sun.x - T.cx, L.sun.y - T.cy) || 1;
    const sx = (L.sun.x - T.cx) / sd, sy = (L.sun.y - T.cy) / sd;
    const disc = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
    T.circles.forEach(([x, y, r]) => disc(x, y, r, "#2E5A37"));
    T.circles.forEach(([x, y, r]) => disc(x + sx * r * 0.18, y + sy * r * 0.18, r * 0.78, "#4F8341"));
    T.circles.forEach(([x, y, r]) => disc(x + sx * r * 0.42, y + sy * r * 0.42, r * 0.42, "#86B451"));
    T.circles.forEach(([x, y, r], i) => { if (i % 3 === 0) disc(x + sx * r * 0.55, y + sy * r * 0.55, r * 0.18, "#C2DA72"); });
    T.circles.forEach(([x, y, r]) => { if (y > T.cy) disc(x - sx * r * 0.35, y + r * 0.35, r * 0.5, "rgba(60,70,110,0.35)"); });
    drawFigure(ctx, L);
  }

  // ---------- brush strokes ----------
  function sampler(ref) {
    return (x, y) => {
      const ix = Math.min(ref.w - 1, Math.max(0, ((x + ref.m) * ref.rs) | 0));
      const iy = Math.min(ref.h - 1, Math.max(0, ((y + ref.m) * ref.rs) | 0));
      const i = (iy * ref.w + ix) * 4;
      return [ref.data[i], ref.data[i + 1], ref.data[i + 2], ref.data[i + 3]];
    };
  }

  function buildStrokes(L, T, refs, rand) {
    const { W, H, S, m } = L;
    const out = [];
    const skyAt = sampler(refs.sky), landAt = sampler(refs.land);
    const inCrown = (x, y) => { for (const [cx, cy, r] of T.circles) if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) return true; return false; };
    const t = T.trunk;
    const inTrunk = (x, y) => {
      if (y > t.by || y < t.ty) return false;
      const k = (y - t.ty) / (t.by - t.ty);
      const cx = t.tx + (t.bx - t.tx) * k;
      return Math.abs(x - cx) < (t.wt + (t.wb - t.wt) * k) / 2 + 2 * S;
    };
    const fig = { x0: L.ax - 0.98 * L.u, x1: L.ax + 0.33 * L.u, y0: L.ay - 0.96 * L.u, y1: L.ay + 0.07 * L.u };
    const inFig = (x, y) => x > fig.x0 && x < fig.x1 && y > fig.y0 && y < fig.y1;
    const skyAccents = ["#F6C9C2", "#CBBDEB", "#FFF2C8", "#BFE0F2"].map(hexRGB);
    const landAccents = ["#E9D46A", "#6577B8", "#A9D35E", "#3E6B4A"].map(hexRGB);

    function push(layer, at, x, y, len, wid, ang, order, accents, jit, hi) {
      const c = at(x, y);
      if (c[3] < 128) return;
      let r = c[0], g = c[1], b = c[2];
      const lum = (rand() - 0.5) * jit;
      r += lum + (rand() - 0.5) * jit * 0.6;
      g += lum + (rand() - 0.5) * jit * 0.6;
      b += lum + (rand() - 0.5) * jit * 0.6;
      if (accents && rand() < 0.11) {
        const a = accents[(rand() * accents.length) | 0];
        const k = 0.3 + rand() * 0.2;
        r += (a[0] - r) * k; g += (a[1] - g) * k; b += (a[2] - b) * k;
      }
      r = clamp(r, 0, 255) | 0; g = clamp(g, 0, 255) | 0; b = clamp(b, 0, 255) | 0;
      const s = { layer, x, y, len, wid, ang, curve: (rand() - 0.5) * 0.5, alpha: 0.82 + rand() * 0.16, order, color: `rgb(${r},${g},${b})`, hi: null };
      if (hi && rand() < 0.35) s.hi = `rgb(${Math.min(255, r + 34)},${Math.min(255, g + 30)},${Math.min(255, b + 22)})`;
      out.push(s);
    }

    // Sky: long strokes that swirl, and circle the sun.
    let cell = 10 * S;
    for (let gy = -m; gy < H + m; gy += cell) {
      for (let gx = -m; gx < W + m; gx += cell) {
        const x = gx + rand() * cell, y = gy + rand() * cell;
        if (y > topY(L, x) + 3 * S || inCrown(x, y) || inTrunk(x, y)) continue;
        const dSun = Math.hypot(x - L.sun.x, y - L.sun.y);
        const ang = dSun < L.sun.r * 3.2
          ? Math.atan2(y - L.sun.y, x - L.sun.x) + Math.PI / 2
          : (noise(x * 0.0035 / S, y * 0.006 / S) - 0.5) * 1.6;
        push(0, skyAt, x, y, (20 + rand() * 18) * S, (7 + rand() * 4) * S, ang, rand(), skyAccents, 16, true);
      }
    }
    // Land: hills lie along their slope, grass stands up.
    let minTop = Infinity;
    for (let x = -m; x <= W + m; x += 8) minTop = Math.min(minTop, topY(L, x));
    cell = 6.5 * S;
    for (let gy = minTop - 4 * S; gy < H + m; gy += cell) {
      for (let gx = -m; gx < W + m; gx += cell) {
        const x = gx + rand() * cell, y = gy + rand() * cell;
        if (y < topY(L, x) - 2 * S || inCrown(x, y) || inTrunk(x, y) || inFig(x, y)) continue;
        let ang, len, wid;
        if (y < midY(L, x) && y < hillY(L, x)) { ang = (rand() - 0.5) * 0.5; len = (12 + rand() * 8) * S; wid = (5 + rand() * 2) * S; }
        else if (y < L.meadowY) {
          ang = rand() < 0.45 ? (rand() - 0.5) * 0.6 : -Math.PI / 2 + (rand() - 0.5) * 0.9;
          len = (10 + rand() * 7) * S; wid = (4 + rand() * 2.2) * S;
        } else {
          const depth = clamp((y - L.meadowY) / (H - L.meadowY + 1));
          ang = -Math.PI / 2 + (rand() - 0.5) * 0.6;
          len = (13 + rand() * 12) * S * (0.8 + depth * 0.5); wid = (4.5 + rand() * 2.5) * S;
        }
        push(1, landAt, x, y, len, wid, ang, 1 + (y / H) * 0.6 + rand() * 0.15, landAccents, 20, true);
      }
    }
    // Tree crown: short dabs.
    cell = 4.2 * S;
    const cr = T.circles.reduce((a, [x, y, r]) => [Math.min(a[0], x - r), Math.min(a[1], y - r), Math.max(a[2], x + r), Math.max(a[3], y + r)], [Infinity, Infinity, -Infinity, -Infinity]);
    for (let gy = cr[1]; gy < cr[3]; gy += cell) {
      for (let gx = cr[0]; gx < cr[2]; gx += cell) {
        const x = gx + rand() * cell, y = gy + rand() * cell;
        if (!inCrown(x, y)) continue;
        push(1, landAt, x, y, (7 + rand() * 6) * S, (5 + rand() * 3) * S, rand() * Math.PI, 1.75 + rand() * 0.15, landAccents, 22, true);
      }
    }
    // Trunk: upright strokes.
    cell = 3.2 * S;
    for (let gy = t.ty; gy < t.by; gy += cell) {
      for (let gx = Math.min(t.bx, t.tx) - t.wb; gx < Math.max(t.bx, t.tx) + t.wb; gx += cell) {
        const x = gx + rand() * cell, y = gy + rand() * cell;
        if (!inTrunk(x, y) || inFig(x, y)) continue;
        push(1, landAt, x, y, (7 + rand() * 5) * S, (2.5 + rand() * 1.5) * S, -Math.PI / 2 + (rand() - 0.5) * 0.3, 1.7 + rand() * 0.1, null, 14, false);
      }
    }
    // The person: fine strokes, little color jitter, painted last.
    cell = 2.3 * S;
    for (let gy = fig.y0; gy < fig.y1; gy += cell) {
      for (let gx = fig.x0; gx < fig.x1; gx += cell) {
        const x = gx + rand() * cell, y = gy + rand() * cell;
        const onTree = inCrown(x, y);
        push(1, onTree ? landAt : (y < topY(L, x) && !inTrunk(x, y) && landAt(x, y)[3] < 128 ? skyAt : landAt), x, y,
          (3 + rand() * 3) * S, (1.8 + rand() * 1.2) * S, rand() * Math.PI, 2 + rand() * 0.25, null, 9, false);
      }
    }
    out.sort((a, b) => a.order - b.order);
    return out;
  }

  function drawStroke(ctx, s) {
    const dx = Math.cos(s.ang) * s.len * 0.5, dy = Math.sin(s.ang) * s.len * 0.5;
    const nx = -dy * s.curve, ny = dx * s.curve;
    ctx.globalAlpha = s.alpha;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.wid;
    ctx.beginPath();
    ctx.moveTo(s.x - dx, s.y - dy);
    ctx.quadraticCurveTo(s.x + nx, s.y + ny, s.x + dx, s.y + dy);
    ctx.stroke();
    if (s.hi) {
      // A thin lighter ridge along one edge, like paint catching the light.
      const ox = (dy / (s.len * 0.5)) * s.wid * 0.22, oy = (-dx / (s.len * 0.5)) * s.wid * 0.22;
      ctx.globalAlpha = 0.38;
      ctx.strokeStyle = s.hi;
      ctx.lineWidth = s.wid * 0.32;
      ctx.beginPath();
      ctx.moveTo(s.x - dx * 0.8 + ox, s.y - dy * 0.8 + oy);
      ctx.quadraticCurveTo(s.x + nx + ox, s.y + ny + oy, s.x + dx * 0.8 + ox, s.y + dy * 0.8 + oy);
      ctx.stroke();
    }
  }

  // ---------- clouds ----------
  function makeClouds(L, rand) {
    const { W, H, S } = L;
    const n = L.wide ? 5 : L.banner ? 3 : 3;
    const clouds = [];
    for (let i = 0; i < n; i++) {
      const w = W * (L.wide ? 0.13 + rand() * 0.12 : 0.3 + rand() * 0.2);
      const h = w * (0.32 + rand() * 0.1);
      const c = makeCanvas(w + 40 * S, h + 40 * S);
      const x = c.getContext("2d");
      x.lineCap = "round";
      x.translate(20 * S, 20 * S);
      const puffs = [];
      const k = 5 + ((rand() * 3) | 0);
      for (let p = 0; p < k; p++) {
        const px = w * (0.15 + 0.7 * (p / (k - 1))) + (rand() - 0.5) * w * 0.1;
        const pr = h * (0.28 + rand() * 0.22) * (1 - Math.abs(p / (k - 1) - 0.5) * 0.8);
        puffs.push([px, h * 0.72 - pr * 0.7, pr * 1.25, pr]);
      }
      const inside = (px, py) => puffs.some(([cx, cy, rx, ry]) => ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 < 1) && py < h * 0.8;
      const cell = 5.5 * S;
      for (let gy = 0; gy < h; gy += cell) {
        for (let gx = 0; gx < w; gx += cell) {
          const px = gx + rand() * cell, py = gy + rand() * cell;
          if (!inside(px, py)) continue;
          const v = py / h;
          const r = 255 - v * 50 + (rand() - 0.5) * 12, g = 252 - v * 52 + (rand() - 0.5) * 12, b = 246 - v * 22 + (rand() - 0.5) * 10;
          const s = { x: px, y: py, len: (12 + rand() * 12) * S, wid: (6 + rand() * 3) * S, ang: (rand() - 0.5) * 0.5, curve: (rand() - 0.5) * 0.6, alpha: 0.8 + rand() * 0.15, color: `rgb(${r | 0},${g | 0},${b | 0})`, hi: null };
          drawStroke(x, s);
        }
      }
      clouds.push({
        img: c, w: c.width,
        x: -m0(L) + rand() * (W + c.width),
        y: H * (L.wide ? 0.04 + rand() * 0.26 : 0.03 + rand() * 0.2) - 20 * S,
        speed: (5 + rand() * 9) * S,
        alpha: 0.78 + rand() * 0.2,
      });
    }
    return clouds;
  }
  const m0 = (L) => L.m;

  // ---------- grass blades ----------
  function makeBlades(L, at, rand) {
    const { W, H, S, m } = L;
    const blades = [];
    const n = Math.round((W + 2 * m) / (3.4 * S));
    for (let i = 0; i < n; i++) {
      const y = L.meadowY + Math.pow(rand(), 0.7) * (H - L.meadowY + 6 * S);
      const depth = clamp((y - L.meadowY) / (H - L.meadowY + 1), 0.15, 1);
      const x = -m + rand() * (W + 2 * m);
      const h = (0.035 + rand() * 0.07) * H * (0.55 + depth * 0.6);
      const c = at(x, Math.max(L.meadowY, y - h * 0.3));
      const roll = rand();
      const k = roll < 0.15 ? 1.25 : roll < 0.25 ? 0.7 : 0.85 + rand() * 0.3;
      blades.push({
        x, y, h, w: (1.4 + rand() * 1.8) * S * (0.6 + depth * 0.6),
        color: `rgb(${clamp(c[0] * k, 0, 255) | 0},${clamp(c[1] * k, 0, 255) | 0},${clamp(c[2] * k * 0.95, 0, 255) | 0})`,
        flex: 0.6 + rand() * 0.6, bend: 0, delay: clamp((x + m) / (W + 2 * m)) * 0.55 + rand() * 0.25,
        flower: rand() < 0.07 ? 1 : rand() < 0.04 ? 2 : 0, fr: (2.4 + rand() * 2.2) * S * (0.7 + depth * 0.5),
      });
    }
    // Tufts on the hill, some in front of the person's legs.
    const span = 1.45 * L.u;
    const tufts = Math.round((span * 2) / (5 * S));
    for (let i = 0; i < tufts; i++) {
      const x = L.ax - span + rand() * span * 2;
      const y = hillY(L, x) + rand() * 0.06 * L.u;
      const h = (0.05 + rand() * 0.08) * L.u;
      const c = at(x, y - h * 0.4);
      blades.push({
        x, y, h, w: (1.2 + rand() * 1.2) * S,
        color: `rgb(${clamp(c[0] * 0.95, 0, 255) | 0},${clamp(c[1] * 1.02, 0, 255) | 0},${c[2] * 0.9 | 0})`,
        flex: 0.5 + rand() * 0.5, bend: 0, delay: 0.5 + rand() * 0.4,
        flower: rand() < 0.05 ? 1 : 0, fr: (1.8 + rand()) * S,
      });
    }
    blades.sort((a, b) => a.y - b.y);
    return blades;
  }

  function drawBlades(c, blades, S, t, sx, sy, grow, ptr) {
    c.lineCap = "round";
    c.globalAlpha = 1;
    for (const b of blades) {
      const gk = grow >= 1 ? 1 : clamp((grow - b.delay) * 2.4);
      if (gk <= 0) continue;
      let target = 0;
      if (ptr && ptr.active) {
        const dx = b.x + sx - ptr.x, dy = b.y + sy - b.h * 0.5 - ptr.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < ptr.r2) {
          const f = 1 - Math.sqrt(d2) / ptr.r;
          target = (dx >= 0 ? 1 : -1) * f * f * 1.15;
        }
      }
      b.bend += (target - b.bend) * 0.14;
      const a = wind(t, b.x, S) * b.flex + b.bend;
      const h = b.h * gk;
      const x0 = b.x + sx, y0 = b.y + sy;
      const tx = x0 + Math.sin(a) * h, ty = y0 - Math.cos(a) * h;
      c.strokeStyle = b.color;
      c.lineWidth = b.w;
      c.beginPath();
      c.moveTo(x0, y0);
      c.quadraticCurveTo(x0 + Math.sin(a * 0.45) * h * 0.5, y0 - h * 0.55, tx, ty);
      c.stroke();
      if (b.flower && gk > 0.85) {
        if (b.flower === 1) {
          c.fillStyle = "#D9482B";
          c.beginPath(); c.ellipse(tx, ty, b.fr * 1.2, b.fr, a, 0, Math.PI * 2); c.fill();
          c.fillStyle = "#F07A55";
          c.beginPath(); c.arc(tx - b.fr * 0.35, ty - b.fr * 0.3, b.fr * 0.45, 0, Math.PI * 2); c.fill();
          c.fillStyle = "#2A1A1A";
          c.beginPath(); c.arc(tx, ty, b.fr * 0.28, 0, Math.PI * 2); c.fill();
        } else {
          c.fillStyle = "#F7F3E8";
          for (let p = 0; p < 5; p++) { const pa = a + p * 1.2566; c.beginPath(); c.arc(tx + Math.cos(pa) * b.fr * 0.75, ty + Math.sin(pa) * b.fr * 0.75, b.fr * 0.5, 0, Math.PI * 2); c.fill(); }
          c.fillStyle = "#F2C94C";
          c.beginPath(); c.arc(tx, ty, b.fr * 0.42, 0, Math.PI * 2); c.fill();
        }
      }
    }
  }

  // ---------- the laptop screen (a tiny game that keeps running) ----------
  function drawScreen(c, L, t, sx, sy) {
    const u = L.u;
    const P = (q) => [L.ax + q[0] * u + sx, L.ay + q[1] * u + sy];
    const q = FIG.screen.map(P);
    const [SL, SR, TR, TL] = q;
    c.save();
    c.beginPath();
    q.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.clip();
    // Unit square on the screen: x from the left edge to the right, y from the bottom up.
    c.transform(SR[0] - SL[0], SR[1] - SL[1], TL[0] - SL[0], TL[1] - SL[1], SL[0], SL[1]);
    const g = c.createLinearGradient(0, 1, 0, 0);
    g.addColorStop(0, "#5DA8F5");
    g.addColorStop(1, "#CFEBFF");
    c.fillStyle = g;
    c.fillRect(0, 0, 1, 1);
    c.fillStyle = "#FFE58A";
    c.beginPath(); c.arc(0.78, 0.8, 0.07, 0, Math.PI * 2); c.fill();
    const run = t * 0.8;
    c.fillStyle = "#4FAE54";
    c.fillRect(0, 0, 1, 0.27);
    c.fillStyle = "#3C8F45";
    for (let i = -1; i < 6; i++) c.fillRect(((i * 0.25 - (run % 1) * 0.25) + 1.25) % 1.25 - 0.12, 0.2, 0.1, 0.07);
    const f = run % 1;
    const ox = 1.1 - f * 1.4;
    c.fillStyle = "#7A4FD0";
    c.fillRect(ox, 0.27, 0.08, 0.11);
    const jump = f > 0.47 && f < 0.67 ? Math.sin(((f - 0.47) / 0.2) * Math.PI) * 0.3 : 0;
    c.fillStyle = "#F25C3C";
    c.fillRect(0.27, 0.27 + jump, 0.09, 0.14);
    c.fillStyle = "#FFF7E0";
    c.fillRect(0.3, 0.37 + jump, 0.025, 0.03);
    c.restore();
    c.strokeStyle = "#2B3038";
    c.lineWidth = Math.max(1, 0.012 * u);
    c.beginPath();
    q.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.stroke();
    // Screen light on the face and the grass.
    const mx = (SL[0] + TR[0]) / 2, my = (SL[1] + TR[1]) / 2;
    const flick = 0.17 + 0.05 * Math.sin(t * 9) + 0.03 * Math.sin(t * 23);
    c.save();
    c.globalCompositeOperation = "lighter";
    const gl = c.createRadialGradient(mx, my, 0, mx, my, 0.62 * u);
    gl.addColorStop(0, `rgba(150,200,255,${flick})`);
    gl.addColorStop(1, "rgba(150,200,255,0)");
    c.fillStyle = gl;
    c.fillRect(mx - 0.7 * u, my - 0.7 * u, 1.4 * u, 1.4 * u);
    c.restore();
  }

  // ---------- the painting ----------
  function mount(canvas) {
    const variant = canvas.dataset.painting || "meadow";
    const ctx = canvas.getContext("2d", { alpha: false });
    const st = { canvas, ctx, running: false, raf: 0, visible: true, introDone: false, introStart: 0, painted: 0, size: [0, 0] };
    const par = { x: 0, y: 0, tx: 0, ty: 0 };
    const ptr = { x: 0, y: 0, r: 0, r2: 0, active: false };
    const t0 = performance.now();

    function build(withIntro) {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const W = Math.max(2, Math.round(rect.width * dpr)), H = Math.max(2, Math.round(rect.height * dpr));
      canvas.width = W;
      canvas.height = H;
      st.size = [rect.width, rect.height];
      st.dpr = dpr;
      const L = layoutFor(W, H, variant);
      const T = treeFor(L);
      const m = L.m;
      const rs = 0.5;
      const RW = Math.ceil((W + 2 * m) * rs), RH = Math.ceil((H + 2 * m) * rs);
      const refSky = makeCanvas(RW, RH), refLand = makeCanvas(RW, RH);
      const sc = refSky.getContext("2d", { willReadFrequently: true });
      sc.scale(rs, rs); sc.translate(m, m);
      drawSkyRef(sc, L);
      const lc = refLand.getContext("2d", { willReadFrequently: true });
      lc.scale(rs, rs); lc.translate(m, m);
      drawLandRef(lc, L, T, rng(31));
      const refs = {
        sky: { data: sc.getImageData(0, 0, RW, RH).data, w: RW, h: RH, rs, m },
        land: { data: lc.getImageData(0, 0, RW, RH).data, w: RW, h: RH, rs, m },
      };
      const layer = () => {
        const c = makeCanvas(W + 2 * m, H + 2 * m);
        const x = c.getContext("2d");
        x.translate(m, m);
        x.lineCap = "round";
        return { c, x };
      };
      const wash = (ref) => {
        const c = makeCanvas(W + 2 * m, H + 2 * m);
        const x = c.getContext("2d");
        x.filter = `blur(${Math.max(1, 3 * L.S)}px)`;
        x.drawImage(ref, 0, 0, W + 2 * m, H + 2 * m);
        return c;
      };
      const rand = rng(97);
      st.L = L;
      st.T = T;
      st.sky = layer();
      st.land = layer();
      st.skyWash = wash(refSky);
      st.landWash = wash(refLand);
      st.strokes = buildStrokes(L, T, refs, rand);
      st.skyCount = st.strokes.filter((s) => s.layer === 0).length;
      st.clouds = makeClouds(L, rng(55));
      st.blades = makeBlades(L, sampler(refs.land), rng(77));
      const pr = rng(13);
      st.pollen = Array.from({ length: L.wide ? 46 : 24 }, () => ({
        x: L.W * (L.wide || L.banner ? 0.4 + pr() * 0.6 : pr()), y: L.H * (L.wide ? 0.1 + pr() * 0.7 : 0.45 + pr() * 0.5),
        r: (1.1 + pr() * 1.6) * L.S, ph: pr() * 6.28, sp: 0.6 + pr() * 1.2,
      }));
      st.dapples = Array.from({ length: 14 }, () => {
        const a = pr() * Math.PI * 2, d = Math.sqrt(pr());
        return { x: L.ax + 0.05 * L.u + Math.cos(a) * d * 1.05 * L.u * L.crownK, y: L.ay + 0.03 * L.u + Math.sin(a) * d * 0.1 * L.u, rx: (0.03 + pr() * 0.05) * L.u, i: pr() * 50 };
      });
      ptr.r = 110 * L.S;
      ptr.r2 = ptr.r * ptr.r;
      st.painted = 0;
      if (withIntro && !reduceMotion.matches) {
        st.introDone = false;
        st.introStart = performance.now();
      } else {
        for (const s of st.strokes) drawStroke(s.layer ? st.land.x : st.sky.x, s);
        st.painted = st.strokes.length;
        finishIntro();
      }
    }

    function finishIntro() {
      // Bake the blurred underpainting beneath the strokes so each frame draws fewer layers.
      for (const [lay, w] of [[st.sky, st.skyWash], [st.land, st.landWash]]) {
        lay.x.save();
        lay.x.setTransform(1, 0, 0, 1, 0, 0);
        lay.x.globalAlpha = 1;
        lay.x.globalCompositeOperation = "destination-over";
        lay.x.drawImage(w, 0, 0);
        lay.x.restore();
      }
      st.introDone = true;
      canvas.dataset.painted = "true";
    }

    function render(now) {
      const { L } = st;
      const c = ctx;
      const { W, H, S, m } = L;
      const still = reduceMotion.matches;
      const t = still ? 0 : (now - t0) / 1000;
      let p = 1;
      if (!st.introDone) {
        p = ease(clamp((now - st.introStart - 150) / 2600));
        const target = Math.floor(p * st.strokes.length);
        for (let i = st.painted; i < target; i++) {
          const s = st.strokes[i];
          drawStroke(s.layer ? st.land.x : st.sky.x, s);
        }
        st.painted = target;
      }
      par.x += (par.tx - par.x) * 0.06;
      par.y += (par.ty - par.y) * 0.06;
      const sh = (k) => [par.x * k * S, par.y * k * 0.6 * S];
      const skyP = st.introDone ? 1 : clamp(st.painted / Math.max(1, st.skyCount));
      const landP = st.introDone ? 1 : clamp((st.painted - st.skyCount) / Math.max(1, st.strokes.length - st.skyCount));
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
      if (!st.introDone) { c.fillStyle = LINEN; c.fillRect(0, 0, W, H); }
      let [ox, oy] = sh(3);
      if (!st.introDone) { c.globalAlpha = Math.pow(skyP, 0.8); c.drawImage(st.skyWash, ox - m, oy - m); c.globalAlpha = 1; }
      c.drawImage(st.sky.c, ox - m, oy - m);
      // Sun shimmer.
      c.globalCompositeOperation = "lighter";
      const sg = c.createRadialGradient(L.sun.x + ox, L.sun.y + oy, 0, L.sun.x + ox, L.sun.y + oy, L.sun.r * 5);
      sg.addColorStop(0, `rgba(255,236,180,${(0.2 + 0.07 * Math.sin(t * 1.6)) * skyP})`);
      sg.addColorStop(1, "rgba(255,236,180,0)");
      c.fillStyle = sg;
      c.fillRect(L.sun.x + ox - L.sun.r * 5, L.sun.y + oy - L.sun.r * 5, L.sun.r * 10, L.sun.r * 10);
      c.globalCompositeOperation = "source-over";
      // Clouds drift across.
      [ox, oy] = sh(6);
      const cloudA = clamp((skyP - 0.6) / 0.4);
      if (cloudA > 0) {
        for (const cl of st.clouds) {
          if (!still) { cl.x += cl.speed / 60; if (cl.x > W + m) cl.x = -cl.w - m; }
          c.globalAlpha = cl.alpha * cloudA;
          c.drawImage(cl.img, cl.x + ox, cl.y + oy);
        }
        c.globalAlpha = 1;
      }
      // Land, tree and the person.
      [ox, oy] = sh(10);
      if (!st.introDone) { c.globalAlpha = Math.pow(landP, 0.9); c.drawImage(st.landWash, ox - m, oy - m); c.globalAlpha = 1; }
      c.drawImage(st.land.c, ox - m, oy - m);
      if (landP > 0.92) {
        const a = clamp((landP - 0.92) / 0.08);
        // Sunlight through the leaves.
        c.fillStyle = "#F7F3B0";
        for (const d of st.dapples) {
          c.globalAlpha = (0.16 + 0.12 * noise(d.i, t * 0.6)) * a;
          c.beginPath();
          c.ellipse(d.x + ox + (noise(d.i, t * 0.3) - 0.5) * 0.12 * L.u, d.y + oy, d.rx, d.rx * 0.3, 0, 0, Math.PI * 2);
          c.fill();
        }
        c.globalAlpha = a;
        drawScreen(c, L, t, ox, oy);
        c.globalAlpha = 1;
      }
      // Foreground grass and flowers grow in, then sway; the pointer parts them.
      [ox, oy] = sh(14);
      const grow = st.introDone ? 1 : clamp((p - 0.5) / 0.5) * 1.6;
      drawBlades(c, st.blades, S, t, ox, oy, grow, ptr);
      // Pollen in the sunlight.
      if (!still && st.introDone) {
        [ox, oy] = sh(8);
        c.globalCompositeOperation = "lighter";
        for (const q of st.pollen) {
          q.x += (wind(t, q.x, S) * 40 + (noise(q.ph, t * 0.2) - 0.5) * 18) * S / 60;
          q.y += (noise(t * 0.2, q.ph) - 0.55) * 14 * S / 60;
          if (q.x > W + 10) q.x = -10;
          if (q.x < -10) q.x = W + 10;
          if (q.y < H * 0.05) q.y = H * 0.85;
          if (q.y > H * 0.9) q.y = H * 0.1;
          c.fillStyle = `rgba(255,240,190,${0.25 + 0.3 * (0.5 + 0.5 * Math.sin(t * q.sp * 2 + q.ph))})`;
          c.beginPath();
          c.arc(q.x + ox, q.y + oy, q.r, 0, Math.PI * 2);
          c.fill();
        }
        c.globalCompositeOperation = "source-over";
      }
      if (!st.introDone && st.painted >= st.strokes.length && p >= 1) finishIntro();
    }

    function loop(now) {
      if (!st.running) return;
      render(now);
      st.raf = requestAnimationFrame(loop);
    }
    function start() {
      if (st.running || reduceMotion.matches) return;
      st.running = true;
      st.raf = requestAnimationFrame(loop);
    }
    function stop() {
      st.running = false;
      cancelAnimationFrame(st.raf);
    }
    function sync() {
      if (st.visible && !document.hidden && !reduceMotion.matches) start(); else stop();
    }

    build(true);
    if (reduceMotion.matches) render(performance.now());
    sync();

    new IntersectionObserver((entries) => {
      st.visible = entries[0].isIntersecting;
      sync();
    }).observe(canvas);
    document.addEventListener("visibilitychange", sync);
    reduceMotion.addEventListener?.("change", () => { if (reduceMotion.matches) { stop(); if (!st.introDone) { build(false); } render(performance.now()); } else sync(); });

    let resizeTimer = 0;
    new ResizeObserver(() => {
      const r = canvas.getBoundingClientRect();
      const [w0, h0] = st.size;
      // Ignore small height changes (mobile browser bars), rebuild on real resizes.
      if (Math.abs(r.width - w0) < 2 && Math.abs(r.height - h0) < h0 * 0.15) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        build(false);
        render(performance.now());
      }, 220);
    }).observe(canvas);

    // Pointer: gentle parallax across the hero, and grass that parts around the cursor.
    const host = canvas.parentElement;
    host.addEventListener("pointermove", (e) => {
      const r = canvas.getBoundingClientRect();
      par.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      par.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
      ptr.x = (e.clientX - r.left) * st.dpr;
      ptr.y = (e.clientY - r.top) * st.dpr;
      ptr.active = e.pointerType !== "touch" || e.pressure > 0;
    }, { passive: true });
    host.addEventListener("pointerleave", () => { ptr.active = false; par.tx = 0; par.ty = 0; });
    return st;
  }

  // ---------- a strip of grass along the bottom of a canvas ----------
  function grass(canvas, palette) {
    const colors = (palette || canvas.dataset.grass || "#2B5638,#356B42,#4A8550,#6FA35A,#9CC46A").split(",");
    const ctx = canvas.getContext("2d");
    const st = { running: false, visible: false, raf: 0, blades: [], S: 1, size: [0, 0] };
    const ptr = { x: 0, y: 0, r: 0, r2: 0, active: false };
    const t0 = performance.now();
    function build() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(2, Math.round(r.width * dpr));
      canvas.height = Math.max(2, Math.round(r.height * dpr));
      st.size = [r.width, r.height];
      st.dpr = dpr;
      const W = canvas.width, H = canvas.height;
      st.S = dpr;
      const rand = rng(Math.round(r.width) + 7);
      const n = Math.round(W / (2.6 * dpr));
      st.blades = Array.from({ length: n }, () => {
        const ci = Math.min(colors.length - 1, Math.floor(Math.pow(rand(), 1.4) * colors.length));
        return { x: rand() * W, y: H + rand() * 3 * dpr, h: H * (0.3 + rand() * 0.66), w: (1.5 + rand() * 2.2) * dpr, color: colors[ci], flex: 0.6 + rand() * 0.6, bend: 0, delay: 0, flower: rand() < 0.02 ? 1 : 0, fr: (2 + rand() * 1.5) * dpr };
      }).sort((a, b) => b.h - a.h);
      ptr.r = 70 * dpr;
      ptr.r2 = ptr.r * ptr.r;
    }
    function draw(now) {
      const W = canvas.width, H = canvas.height;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = colors[0];
      ctx.fillRect(0, H - 3 * st.S, W, 3 * st.S);
      drawBlades(ctx, st.blades, st.S, reduceMotion.matches ? 0 : (now - t0) / 1000, 0, 0, 1, ptr);
    }
    function loop(now) { if (!st.running) return; draw(now); st.raf = requestAnimationFrame(loop); }
    function sync() {
      const on = st.visible && !document.hidden && !reduceMotion.matches;
      if (on && !st.running) { st.running = true; st.raf = requestAnimationFrame(loop); }
      if (!on && st.running) { st.running = false; cancelAnimationFrame(st.raf); }
    }
    build();
    draw(performance.now());
    new IntersectionObserver((e) => { st.visible = e[0].isIntersecting; sync(); }).observe(canvas);
    document.addEventListener("visibilitychange", sync);
    new ResizeObserver(() => {
      const r = canvas.getBoundingClientRect();
      if (Math.abs(r.width - st.size[0]) < 2 && Math.abs(r.height - st.size[1]) < 2) return;
      build();
      draw(performance.now());
    }).observe(canvas);
    window.addEventListener("pointermove", (e) => {
      const r = canvas.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 20 && e.clientY <= r.bottom;
      ptr.active = inside && e.pointerType !== "touch";
      ptr.x = (e.clientX - r.left) * st.dpr;
      ptr.y = (e.clientY - r.top) * st.dpr;
    }, { passive: true });
  }

  window.MGPaint = { mount, grass };
})();
