/* Decorative LiDAR-style point clouds (no libraries).
   <canvas data-lidar="scene">   a small forest plot: terrain + trees, slow sway, scan sweep
   <canvas data-lidar="profile"> a thin 3D canopy transect: every tree sits at its own depth.
                                 Still until the pointer is over it; then near trees shift more
                                 than far ones (parallax) and the canopy sways. On leave it
                                 eases back to rest and the animation stops.
                                 data-shape="mountains" draws layered ridgelines instead of trees.
   Points are coloured by height: bark → moss → leaf → pale canopy.
   Purely decorative: canvases sit inside aria-hidden containers. Animation runs
   only while visible, stops when the tab is hidden, and is replaced by one static
   frame for prefers-reduced-motion and on small screens. */
(function () {
  'use strict';
  var canvases = document.querySelectorAll('canvas[data-lidar]');
  if (!canvases.length || !window.HTMLCanvasElement) return;

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DPR = Math.min(window.devicePixelRatio || 1, 2);

  // Height ramp (0 = ground, 1 = canopy top). Two ramps: on dark bands and on light paper.
  var RAMP_DARK  = [[160, 122, 72], [157, 176, 74], [79, 194, 127], [215, 242, 223]];
  var RAMP_LIGHT = [[140, 106, 63], [122, 154, 58], [63, 166, 107], [31, 107, 74]];
  var BINS = 24;

  function rampColors(ramp) {
    var out = [];
    for (var i = 0; i < BINS; i++) {
      var t = i / (BINS - 1) * (ramp.length - 1);
      var k = Math.min(Math.floor(t), ramp.length - 2), f = t - k;
      var a = ramp[k], b = ramp[k + 1];
      out.push('rgb(' + Math.round(a[0] + (b[0] - a[0]) * f) + ',' +
                        Math.round(a[1] + (b[1] - a[1]) * f) + ',' +
                        Math.round(a[2] + (b[2] - a[2]) * f) + ')');
    }
    return out;
  }

  // Small deterministic PRNG so the scene looks the same on every load
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function terrain(x, y) {
    return 0.06 * Math.sin(x * 2.1 + 0.4) + 0.04 * Math.cos(y * 3.3 + x * 1.2) + 0.025 * Math.sin(x * 6.0 + y * 2.0);
  }

  // ── Scene: 3D forest plot ──────────────────────────────────────
  function buildScene(count) {
    var r = rng(20250610), pts = [];
    var groundN = Math.round(count * 0.34);
    for (var i = 0; i < groundN; i++) {
      var x = r() * 6.6 - 3.3, y = r() * 1.6 - 0.8;
      pts.push(x, y, terrain(x, y) + (r() - 0.5) * 0.01);
    }
    var trees = 46, perTree = Math.round((count - groundN) / trees);
    for (var t = 0; t < trees; t++) {
      var tx = -3.2 + 6.4 * (t + r() * 0.8) / trees, ty = r() * 1.2 - 0.6;
      var base = terrain(tx, ty), hgt = 0.45 + r() * 0.45, conifer = r() < 0.55;
      var crownR = conifer ? 0.09 + r() * 0.05 : 0.13 + r() * 0.07;
      for (var j = 0; j < perTree; j++) {
        if (j < perTree * 0.12) {                      // trunk / stem returns
          var s = r() * hgt * 0.6;
          pts.push(tx + (r() - 0.5) * 0.012, ty + (r() - 0.5) * 0.012, base + s);
          continue;
        }
        var u = r(), a = r() * Math.PI * 2, z, rad;
        if (conifer) {                                 // cone
          z = hgt * (0.25 + 0.75 * Math.sqrt(u));
          rad = crownR * (1 - (z - hgt * 0.25) / (hgt * 0.75)) * (0.75 + 0.25 * r());
        } else {                                       // rounded crown
          var v = Math.acos(2 * r() - 1);
          z = hgt * 0.62 + Math.cos(v) * crownR * 1.1;
          rad = Math.sin(v) * crownR * (0.8 + 0.2 * r());
        }
        pts.push(tx + Math.cos(a) * rad, ty + Math.sin(a) * rad, base + z);
      }
    }
    return new Float32Array(pts);
  }

  // ── Profile: thin 3D canopy transect ───────────────────────────
  // Points are (x 0..1, depth -1 far .. 1 near, height 0..1). Each tree keeps one
  // depth so it moves as a whole; x runs a little past the edges so parallax
  // never exposes an empty margin.
  function profileGround(x) { return 0.12 + 0.06 * Math.sin(x * 9) + 0.03 * Math.sin(x * 23); }
  function buildProfile(count) {
    var r = rng(4242), pts = [];
    var groundN = Math.round(count * 0.3);
    for (var i = 0; i < groundN; i++) {
      var x = r() * 1.1 - 0.05, d = r() * 2 - 1;
      pts.push(x, d, profileGround(x) + (r() - 0.5) * 0.02);
    }
    var trees = 40, per = Math.round((count - groundN) / trees);
    for (var t = 0; t < trees; t++) {
      var tx = -0.05 + 1.1 * (t + r()) / trees, td = r() * 2 - 1, g = profileGround(tx);
      var h = 0.45 + r() * 0.5, w = 0.008 + r() * 0.012, conifer = r() < 0.5;
      for (var j = 0; j < per; j++) {
        var u = r(), z = g + h * (0.3 + 0.7 * u);
        var half = conifer ? w * (1 - u) * 1.6 : w * Math.sin(Math.PI * u) * 1.4;
        pts.push(tx + (r() * 2 - 1) * half, td + (r() - 0.5) * 0.08, Math.min(z, 0.98));
      }
    }
    return new Float32Array(pts);
  }

  // Mountains: three ridgelines at different depths. Each ridge is a chain of sharp
  // peaks (highest summit wins) scanned densely along its crest, with sparse returns
  // on the slopes below so the outline reads clearly.
  function buildMountains(count) {
    var r = rng(9157), pts = [];
    var ridges = [
      { d: -0.9, base: 0.32, peaks: 6, amp: 0.66, share: 0.30 },
      { d: 0.0,  base: 0.14, peaks: 7, amp: 0.68, share: 0.35 },
      { d: 0.9,  base: 0.04, peaks: 9, amp: 0.52, share: 0.35 }
    ];
    ridges.forEach(function (rg) {
      var peaks = [];
      for (var k = 0; k < rg.peaks; k++) {
        peaks.push({ c: -0.05 + 1.1 * (k + 0.15 + r() * 0.7) / rg.peaks, h: rg.amp * (0.5 + r() * 0.5), w: 0.05 + r() * 0.05 });
      }
      var seed = r() * 10;
      function height(x) {
        var h = 0;
        for (var k = 0; k < peaks.length; k++) {
          var t = 1 - Math.abs(x - peaks[k].c) / peaks[k].w;
          if (t > 0) h = Math.max(h, peaks[k].h * Math.pow(t, 1.25));        // sharp summit, concave flanks
        }
        h += rg.base + 0.012 * Math.sin(x * 90 + seed) + 0.008 * Math.sin(x * 210 + seed * 2);  // rocky texture
        return Math.min(h, 0.97);
      }
      var per = Math.round(count * rg.share);
      for (var i = 0; i < per; i++) {
        var x = r() * 1.1 - 0.05, top = height(x), z;
        if (i < per * 0.72) z = top + (r() - 0.5) * 0.012;                // crest
        else z = top - Math.pow(r(), 0.5) * (top - 0.03);                 // slope returns, thinning downward
        pts.push(x, rg.d + (r() - 0.5) * 0.06, Math.max(0.02, z));
      }
    });
    return new Float32Array(pts);
  }

  function setup(canvas) {
    var mode = canvas.getAttribute('data-lidar');
    var onDark = canvas.closest('.lidar-band') !== null;
    var colors = rampColors(onDark ? RAMP_DARK : RAMP_LIGHT);
    var small = window.innerWidth < 768;
    var pts = mode === 'scene' ? buildScene(small ? 2200 : 5600) : (canvas.getAttribute('data-shape') === 'mountains' ? buildMountains(small ? 2200 : 4500) : buildProfile(small ? 1500 : 3000));
    var sways = mode === 'profile' && canvas.getAttribute('data-shape') !== 'mountains';   // mountains don't blow in the wind
    var n = pts.length / 3;
    var zMin = Infinity, zMax = -Infinity;
    for (var i = 0; i < n; i++) { var z = pts[i * 3 + 2]; if (z < zMin) zMin = z; if (z > zMax) zMax = z; }

    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var W = 0, H = 0, bins = [], sx = new Float32Array(n), sy = new Float32Array(n), sd = new Float32Array(n);
    for (var b = 0; b < BINS; b++) bins.push([]);
    for (var p = 0; p < n; p++) {
      var bin = Math.min(BINS - 1, Math.floor((pts[p * 3 + 2] - zMin) / (zMax - zMin + 1e-6) * BINS));
      bins[bin].push(p);
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round(rect.width * DPR));
      H = Math.max(1, Math.round(rect.height * DPR));
      if (canvas.width !== W) canvas.width = W;
      if (canvas.height !== H) canvas.height = H;
    }

    var parallax = 0, sweepStart = performance.now();
    var camX = 0, camY = 0, aimX = 0, aimY = 0;      // profile parallax (eased)
    var hover = false, windAmt = 0, windT = 0, lastT = 0;
    // The scene animates on larger screens only; the light profile strip animates everywhere.
    var animate = !reduceMotion && (mode === 'profile' || !small);

    function project(time) {
      if (mode === 'profile') {
        // Parallax: the eased pointer offset shifts each point in proportion to its
        // depth, so near trees slide further than far ones. Only while hovered.
        var dt = lastT ? Math.min(64, time - lastT) : 0; lastT = time;
        camX += (aimX - camX) * 0.08;
        camY += (aimY - camY) * 0.08;
        windAmt += ((hover ? 1 : 0) - windAmt) * 0.05;
        windT += dt;                                     // wind clock only advances while animating
        var wind = windT / 1700;
        for (var i = 0; i < n; i++) {
          var x0 = pts[i * 3], d = pts[i * 3 + 1], z0 = pts[i * 3 + 2];
          var sway = !sways ? 0 : windAmt * Math.sin(wind + x0 * 40) * 0.0016 * Math.max(0, z0 - 0.2);
          var persp = 1 + d * 0.22;                                // near = larger
          sx[i] = (x0 + sway - 0.5) * W * persp + W / 2 + camX * d * 0.045 * W;
          sy[i] = H * 0.97 - z0 * H * 0.86 * persp + d * H * 0.04 + camY * d * H * 0.25;
          sd[i] = persp;
        }
        return;
      }
      var ang = (reduceMotion || small ? 0.25 : 0.25 + 0.22 * Math.sin(time / 9000)) + parallax;
      var ca = Math.cos(ang), sa = Math.sin(ang), tilt = 0.38, ct = Math.cos(tilt), st = Math.sin(tilt);
      var scale = Math.min(W / 3.2, H / 1.3), cx = W / 2, cy = H * 0.9;
      for (var i = 0; i < n; i++) {
        var x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2];
        var rx = x * ca - y * sa, ry = x * sa + y * ca;          // rotate about vertical axis
        var depth = ry * ct + z * st;                             // toward viewer = smaller
        var persp = 1 / (1 + depth * 0.18);
        sx[i] = cx + rx * scale * persp;
        sy[i] = cy - (z * ct - ry * st) * scale * 1.05 * persp;
        sd[i] = persp;
      }
    }

    function draw(time) {
      ctx.clearRect(0, 0, W, H);
      project(time);
      var base = (mode === 'profile' ? 1.3 : 1.9) * DPR;
      ctx.globalAlpha = mode === 'profile' ? 0.85 : 0.9;
      for (var b = 0; b < BINS; b++) {
        ctx.fillStyle = colors[b];
        var list = bins[b];
        for (var k = 0; k < list.length; k++) {
          var i = list[k], s = base * sd[i];
          ctx.fillRect(sx[i] - s / 2, sy[i] - s / 2, s, s);
        }
      }
      // Scan sweep: a thin vertical line that brightens the points it passes
      if (animate && mode === 'scene') {
        var prof = false;
        var period = prof ? 9000 : 7000, ph = ((time - sweepStart) % period) / period;
        var lx = -0.1 * W + ph * 1.2 * W, band = (prof ? 10 : 14) * DPR;
        ctx.globalAlpha = 1;
        ctx.fillStyle = prof ? 'rgba(43,127,168,0.95)' : 'rgba(235,255,242,0.95)';
        for (var j = 0; j < n; j++) {
          var d = Math.abs(sx[j] - lx);
          if (d < band) { var s2 = base * sd[j] * (1.6 - d / band); ctx.fillRect(sx[j] - s2 / 2, sy[j] - s2 / 2, s2, s2); }
        }
        var grad = ctx.createLinearGradient(lx - band * 3, 0, lx + 2, 0);
        grad.addColorStop(0, prof ? 'rgba(43,127,168,0)' : 'rgba(111,211,154,0)');
        grad.addColorStop(1, prof ? 'rgba(43,127,168,0.12)' : 'rgba(111,211,154,0.18)');
        ctx.fillStyle = grad;
        ctx.fillRect(lx - band * 3, 0, band * 3, H);
        ctx.fillStyle = prof ? 'rgba(43,127,168,0.45)' : 'rgba(190,240,210,0.55)';
        ctx.fillRect(lx, 0, Math.max(1, DPR), H);
      }
      ctx.globalAlpha = 1;
    }

    var visible = false, raf = 0;

    function loop(t) {
      draw(t);
      // The profile strip rests once the pointer has left and it has eased back
      var settled = mode === 'profile' && !hover &&
        Math.abs(camX) < 0.002 && Math.abs(camY) < 0.002 && windAmt < 0.01;
      if (settled) { camX = camY = windAmt = 0; lastT = 0; }
      raf = (visible && !document.hidden && !settled) ? requestAnimationFrame(loop) : 0;
    }
    function start() {
      if (mode === 'profile' && !hover && !camX && !camY && !windAmt) return;   // at rest
      if (animate && !raf && visible && !document.hidden) raf = requestAnimationFrame(loop);
    }
    function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

    resize();
    draw(performance.now());

    if (window.ResizeObserver) {
      new ResizeObserver(function () { resize(); if (!raf) draw(performance.now()); }).observe(canvas);
    }
    if (!animate) return;

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        visible ? start() : stop();
      }).observe(canvas);
    } else { visible = true; start(); }
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });

    if (mode === 'profile') {                           // move only while the pointer is over the banner
      var strip = canvas.parentElement;
      strip.addEventListener('pointerenter', function () { hover = true; start(); });
      strip.addEventListener('pointermove', function (e) {
        var rect = strip.getBoundingClientRect();
        aimX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        aimY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        hover = true; start();
      }, { passive: true });
      strip.addEventListener('pointerleave', function () { hover = false; aimX = aimY = 0; });
      return;
    }

    // Gentle parallax with the pointer
    var host = canvas.parentElement;
    host.addEventListener('pointermove', function (e) {
      var rect = host.getBoundingClientRect();
      parallax = ((e.clientX - rect.left) / rect.width - 0.5) * 0.25;
    });
    host.addEventListener('pointerleave', function () { parallax = 0; });
  }

  /* ── Orb: a slowly turning point-cloud globe fixed behind the page ──
     Points sit on a lightly "terrained" sphere and keep the elevation ramp
     (bark → moss → leaf → canopy) from bottom to top. Parallax: the orb drifts
     up at a fraction of the scroll speed and tilts toward the pointer. */
  function setupOrb(canvas) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var colors = rampColors(RAMP_LIGHT);
    var small = window.innerWidth < 768;
    var n = small ? 1400 : 3200;
    // Optional data-center="<selector>": centre a rounder orb exactly behind that element
    var anchorSel = canvas.getAttribute('data-center');
    var anchor = anchorSel ? document.querySelector(anchorSel) : null;
    var relief = anchor ? 0.35 : 1;                    // anchored orb: smoother, rounder outline
    var perspK = anchor ? 0.06 : 0.22;                 // and less perspective bulge
    var rand = rng(7);
    var surfN = n, scatterN = Math.round(n * 0.12);      // + sparse "scan noise" around the globe
    n = surfN + scatterN;
    var px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n);
    var bins = [];
    for (var b = 0; b < BINS; b++) bins.push([]);
    function binOf(t) { return Math.max(0, Math.min(BINS - 1, Math.floor(t * BINS))); }
    var golden = Math.PI * (3 - Math.sqrt(5));
    for (var i = 0; i < surfN; i++) {
      // Fibonacci sphere for even coverage, jittered so its spiral pattern doesn't show at the poles
      var y = 1 - (i + 0.5) / surfN * 2;
      y = Math.max(-1, Math.min(1, y + (rand() - 0.5) * 2.2 / surfN * 6));
      var lat = Math.asin(y) + (rand() - 0.5) * 0.05;
      var lon = i * golden + (rand() - 0.5) * 0.6 * golden;
      // gentle relief so the surface reads like scanned terrain, plus scan jitter
      var bump = 0.045 * Math.sin(3 * lat + 1.3) * Math.cos(4 * lon) + 0.025 * Math.sin(7 * lon + 5 * lat);
      var r = 1 + relief * (bump + (rand() - 0.5) * 0.02);
      px[i] = Math.cos(lon) * Math.cos(lat) * r;
      py[i] = Math.sin(lat) * r;
      pz[i] = Math.cos(lat) * Math.sin(lon) * r;
      // Colour: mostly by latitude, mixed with the terrain and some randomness so the
      // caps aren't solid bands of one colour
      bins[binOf(0.5 * (py[i] + 1) / 2 + 0.3 * (bump / 0.07 + 0.5) + 0.2 * rand())].push(i);
    }
    for (var s2 = surfN; s2 < n; s2++) {
      // stray returns just off the surface, any direction, any colour
      var u = rand() * 2 - 1, th = rand() * Math.PI * 2, rr = 1.03 + Math.pow(rand(), 2) * 0.2;
      var q = Math.sqrt(1 - u * u);
      px[s2] = Math.cos(th) * q * rr; py[s2] = u * rr; pz[s2] = Math.sin(th) * q * rr;
      bins[binOf(rand())].push(s2);
    }

    var W = 0, H = 0;
    var sx = new Float32Array(n), sy = new Float32Array(n), front = new Uint8Array(n), ps = new Float32Array(n);
    function resize() {
      W = Math.max(1, Math.round(window.innerWidth * DPR));
      H = Math.max(1, Math.round(window.innerHeight * DPR));
      canvas.width = W; canvas.height = H;
    }

    var animate = !reduceMotion;
    var tiltX = 0, tiltY = 0, aimX = 0, aimY = 0;    // pointer parallax (eased)
    var spin = 0, last = performance.now();

    function draw(now) {
      var dt = Math.min(64, now - last); last = now;
      if (animate) {
        spin += dt * 0.00011;                          // about one turn a minute
        tiltX += (aimX - tiltX) * 0.05;
        tiltY += (aimY - tiltY) * 0.05;
      }
      var scroll = animate ? (window.scrollY || 0) : 0;
      var R, cx, cy;
      if (anchor) {
        var ar = anchor.getBoundingClientRect();
        R = Math.max(Math.min(W, H) * 0.42, Math.min(Math.hypot(ar.width, ar.height) * 0.5 * DPR * 0.88, H * 0.44));
        cx = (ar.left + ar.width / 2) * DPR;            // stays dead centre; the pointer only turns it
        cy = (ar.top + ar.height / 2) * DPR;
      } else {
        R = small ? W * 0.48 : Math.min(W, H) * 0.42;
        cx = small ? W * 0.78 : W * 0.8 + tiltX * 40 * DPR;
        cy = (small ? H * 0.3 : H * 0.5) - scroll * 0.12 * DPR + tiltY * 30 * DPR;
      }
      var a = spin + tiltX * 0.35, t = 0.32 + tiltY * 0.25;
      var ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(t), st = Math.sin(t);
      for (var i = 0; i < n; i++) {
        var x1 = px[i] * ca + pz[i] * sa, z1 = -px[i] * sa + pz[i] * ca;   // spin about vertical axis
        var y2 = py[i] * ct - z1 * st, z2 = py[i] * st + z1 * ct;          // tilt toward viewer
        var persp = 1 / (1 - z2 * perspK);
        sx[i] = cx + x1 * R * persp;
        sy[i] = cy - y2 * R * persp;
        front[i] = z2 > 0 ? 1 : 0;
        ps[i] = (small ? 1.5 : 1.8) * DPR * persp;
      }
      ctx.clearRect(0, 0, W, H);
      for (var pass = 0; pass < 2; pass++) {           // far side first, faint; near side brighter
        ctx.globalAlpha = pass ? 0.7 : 0.2;
        for (var b = 0; b < BINS; b++) {
          ctx.fillStyle = colors[b];
          var list = bins[b];
          for (var k = 0; k < list.length; k++) {
            var j = list[k];
            if (front[j] !== pass) continue;
            ctx.fillRect(sx[j] - ps[j] / 2, sy[j] - ps[j] / 2, ps[j], ps[j]);
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    var raf = 0;
    function loop(now) { draw(now); raf = document.hidden ? 0 : requestAnimationFrame(loop); }
    function start() { if (animate && !raf && !document.hidden) raf = requestAnimationFrame(loop); }

    resize();
    draw(performance.now());
    window.addEventListener('resize', function () { resize(); if (!raf) draw(performance.now()); });
    if (!animate) return;
    window.addEventListener('pointermove', function (e) {
      aimX = e.clientX / window.innerWidth - 0.5;
      aimY = e.clientY / window.innerHeight - 0.5;
    }, { passive: true });
    document.addEventListener('visibilitychange', function () { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else { last = performance.now(); start(); } });
    start();
  }

  /* ── Scatter: random LiDAR returns around an element (the contact card) ──
     <canvas data-lidar="scatter" data-center="<selector>">. Points hug the element's
     border in a band that is densest at the edge and fades out within ~100 px. Each has a random depth: near
     points are larger and brighter and shift further with the pointer (parallax);
     all of them float very slightly. */
  function setupScatter(canvas) {
    var ctx = canvas.getContext('2d');
    var anchor = document.querySelector(canvas.getAttribute('data-center') || 'main');
    if (!ctx || !anchor) return;
    // Compact version for the sidebar wordmark: drawn inside its own small canvas,
    // fewer points, tighter halo, lighter colours for the dark sidebar, gentler parallax.
    var compact = canvas.getAttribute('data-size') === 'compact';
    var colors = rampColors(canvas.closest('.sidebar') ? RAMP_DARK : RAMP_LIGHT);
    var small = window.innerWidth < 768;
    var wholePage = canvas.getAttribute('data-spread') === 'page';
    // data-spread="page": an even scatter over the whole page PLUS a denser band hugging
    // the element's border. Otherwise only the band.
    var bandN = compact ? 450 : (small ? 900 : 1800);
    var pageN = !wholePage ? 0 : compact ? 140 : (small ? 700 : 1400);
    var sigma = compact ? 8 : (small ? 18 : 30), cap = compact ? 40 : 200;
    var drift = compact ? 1.2 : 3, pull = compact ? 0.2 : 1;
    var n = bandN + pageN;
    var rand = rng(31);
    // Each point hangs off the card's border: pu = where along the perimeter (0..1),
    // po = how far out from the edge (CSS px, mostly close), pt = sideways spread.
    var pu = new Float32Array(n), po = new Float32Array(n), pt = new Float32Array(n);
    var dep = new Float32Array(n), ph = new Float32Array(n);
    var bins = [[], []];                                  // far, near passes
    var colorOf = new Uint8Array(n);
    for (var i = 0; i < n; i++) {
      pu[i] = rand();
      po[i] = Math.min(cap, (compact ? 1 : 2) + -Math.log(1 - rand() * 0.999) * sigma);
      pt[i] = (rand() - 0.5) * 1.6;
      dep[i] = 0.15 + rand() * 0.85;
      ph[i] = rand() * Math.PI * 2;
      colorOf[i] = Math.floor(rand() * BINS);
      bins[dep[i] > 0.55 ? 1 : 0].push(i);
    }

    var W = 0, H = 0;
    function resize() {
      var cr = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round((compact ? cr.width : window.innerWidth) * DPR));
      H = Math.max(1, Math.round((compact ? cr.height : window.innerHeight) * DPR));
      canvas.width = W; canvas.height = H;
    }

    var animate = !reduceMotion;
    var tiltX = 0, tiltY = 0, aimX = 0, aimY = 0, t0 = performance.now();

    function draw(now) {
      if (animate) { tiltX += (aimX - tiltX) * 0.05; tiltY += (aimY - tiltY) * 0.05; }
      var t = animate ? (now - t0) / 1000 : 0;
      var ar = anchor.getBoundingClientRect(), cr = compact ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
      var L = (ar.left - cr.left) * DPR, T = (ar.top - cr.top) * DPR, w = ar.width * DPR, h = ar.height * DPR;
      var P = 2 * (w + h);
      ctx.clearRect(0, 0, W, H);
      for (var pass = 0; pass < 2; pass++) {
        ctx.globalAlpha = pass ? 0.75 : 0.35;
        var list = bins[pass];
        for (var k = 0; k < list.length; k++) {
          var i = list[k], d = dep[i];
          // point on the border (clockwise from top-left), then pushed outward
          var along = pu[i] * P, o = po[i] * DPR, sx0, sy0, nx, ny;
          if (along < w)            { sx0 = L + along;         sy0 = T;             nx = 0;  ny = -1; }
          else if (along < w + h)   { sx0 = L + w;             sy0 = T + along - w;  nx = 1;  ny = 0; }
          else if (along < 2*w + h) { sx0 = L + w - (along - w - h); sy0 = T + h;  nx = 0;  ny = 1; }
          else                      { sx0 = L;                 sy0 = T + h - (along - 2*w - h); nx = -1; ny = 0; }
          if (i >= bandN) { sx0 = pu[i] * W; sy0 = (pt[i] / 1.6 + 0.5) * H; o = 0; }   // page scatter
          var x = sx0 + nx * o + ny * o * pt[i] * -1 + tiltX * d * 22 * pull * DPR + Math.sin(t * 0.5 + ph[i]) * drift * d * DPR;
          var y = sy0 + ny * o + nx * o * pt[i] + tiltY * d * 18 * pull * DPR + Math.cos(t * 0.4 + ph[i]) * drift * d * DPR;
          var sz = (compact ? 0.8 + d * 1.0 : 0.9 + d * 1.6) * DPR;
          ctx.fillStyle = colors[colorOf[i]];
          ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
        }
      }
      ctx.globalAlpha = 1;
    }

    var raf = 0;
    function loop(now) { draw(now); raf = document.hidden ? 0 : requestAnimationFrame(loop); }
    function start() { if (animate && !raf && !document.hidden) raf = requestAnimationFrame(loop); }

    resize();
    draw(performance.now());
    window.addEventListener('resize', function () { resize(); if (!raf) draw(performance.now()); });
    if (!animate) return;
    window.addEventListener('pointermove', function (e) {
      aimX = (e.clientX / window.innerWidth - 0.5) * 2;
      aimY = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
    document.addEventListener('visibilitychange', function () { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else start(); });
    start();
  }

  for (var c = 0; c < canvases.length; c++) {
    try {
      var kind = canvases[c].getAttribute('data-lidar');
      if (kind === 'orb') setupOrb(canvases[c]);
      else if (kind === 'scatter') setupScatter(canvases[c]);
      else setup(canvases[c]);
    } catch (e) { /* decorative only: never break the page */ }
  }
})();
