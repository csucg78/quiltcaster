// Renders authentic miniature pixel & HST quilt examples for all 42 generators on about.html
(function () {
  "use strict";

  const PALETTES = {
    heirloom: ["#1d2b44", "#2f4f6f", "#b84d2c", "#d98245", "#e8be69", "#f5efe6"],
    heritage: ["#1e352f", "#3d6658", "#8f3d2e", "#c98a3b", "#dfd3be", "#f7f2e8"],
    botanical: ["#23192d", "#5c2346", "#a8385d", "#df7173", "#f0b86e", "#fbf3eb"],
    orchid: ["#1d2625", "#4c2448", "#8f3b76", "#cf78a6", "#f2c864", "#faf4f0"],
    sunflower: ["#241914", "#54341e", "#9e591f", "#df9a28", "#f4ca44", "#f9f3e3"],
    fractal: ["#131c33", "#244272", "#3b769c", "#74acc2", "#e3a84b", "#f8f4ea"],
    organic: ["#19282f", "#264e5c", "#3e7d85", "#c8643b", "#e7ae5b", "#f7f2e8"],
    fire: ["#181316", "#4a181c", "#8f271e", "#cf5322", "#f09c33", "#fce89c"],
    waves: ["#1f293d", "#345978", "#2f7d6f", "#c45533", "#e5b454", "#f6f1e7"],
    algo: ["#1d2228", "#3a4d5c", "#b84d2c", "#d68a45", "#d8d0c1", "#f8f4ec"],
    mondrian: ["#1c1b19", "#c83e2b", "#22559c", "#e6b830", "#d8d2c5", "#f8f5ee"],
    geesBend: ["#1c2838", "#8f3424", "#c96432", "#d9a23b", "#6c8c9e", "#f3eadb"],
    opArt: ["#181615", "#3b3734", "#7a736b", "#b84d2c", "#df9a4f", "#f9f6f0"],
    stainedGlass: ["#14151c", "#b81d3a", "#1d4ed8", "#0f766e", "#d97706", "#f5d76e"],
    mapSat: ["#132b42", "#1e4460", "#234a34", "#3d6e49", "#c9b68a", "#e8dfc8"],
    mapStreet: ["#7aa6c2", "#a8cadb", "#d9cfc1", "#ebe4d8", "#c87a55", "#f7f3eb"],
    mapTopo: ["#2b5c78", "#4d8da6", "#46754c", "#7ba368", "#c8b585", "#f3ede0"],
    mapRelief: ["#1e3b52", "#3d647a", "#697a63", "#9ea387", "#cfc7b2", "#f4efe4"],
  };

  function hexToRgb(hex) {
    const c = hex.replace("#", "");
    return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  }

  function luminance(r, g, b) {
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  function hash2(ix, iy, seedVal) {
    let h = (ix * 374761393 + iy * 668265263 + seedVal * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function smoothNoise2D(px, py, seedVal) {
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    const fx = px - ix;
    const fy = py - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy, seedVal);
    const b = hash2(ix + 1, iy, seedVal);
    const c = hash2(ix, iy + 1, seedVal);
    const d = hash2(ix + 1, iy + 1, seedVal);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  function gradDot(ix, iy, dx, dy, seedVal) {
    const ang = hash2(ix, iy, seedVal) * Math.PI * 2;
    return Math.cos(ang) * dx + Math.sin(ang) * dy;
  }

  function perlin2(x, y, seedVal) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const n00 = gradDot(x0, y0, fx, fy, seedVal);
    const n10 = gradDot(x0 + 1, y0, fx - 1, fy, seedVal);
    const n01 = gradDot(x0, y0 + 1, fx, fy - 1, seedVal);
    const n11 = gradDot(x0 + 1, y0 + 1, fx - 1, fy - 1, seedVal);
    return n00 + (n10 - n00) * u + (n01 + (n11 - n01) * u - (n00 + (n10 - n00) * u)) * v;
  }

  function fbm(x, y, oct, seedVal) {
    let sum = 0;
    let amp = 0.55;
    let freq = 1.0;
    let maxAmp = 0;
    for (let o = 0; o < oct; o++) {
      sum += perlin2(x * freq, y * freq, seedVal + o * 31) * amp;
      maxAmp += amp;
      freq *= 2.02;
      amp *= 0.5;
    }
    return maxAmp > 0 ? sum / maxAmp : 0;
  }

  function isPrimeNum(n) {
    if (n < 2) return false;
    if (n === 2 || n === 3) return true;
    if (n % 2 === 0 || n % 3 === 0) return false;
    for (let i = 5; i * i <= n; i += 6) {
      if (n % i === 0 || n % (i + 2) === 0) return false;
    }
    return true;
  }

  function ulamSpiralValue(x, y, start) {
    const k = Math.max(Math.abs(x), Math.abs(y));
    if (k === 0) return start;
    const base = (2 * k - 1) * (2 * k - 1);
    let offset;
    if (x === k && y > -k) offset = y + k;
    else if (y === k) offset = 2 * k + (k - x);
    else if (x === -k) offset = 4 * k + (k - y);
    else offset = 6 * k + (x + k);
    return start - 1 + base + offset;
  }

  function hilbertXy2d(n, x, y) {
    let d = 0;
    let cx = x;
    let cy = y;
    for (let s = n >> 1; s > 0; s >>= 1) {
      const rx = (cx & s) > 0 ? 1 : 0;
      const ry = (cy & s) > 0 ? 1 : 0;
      d += s * s * ((3 * rx) ^ ry);
      if (ry === 0) {
        if (rx === 1) {
          cx = s - 1 - cx;
          cy = s - 1 - cy;
        }
        const tmp = cx;
        cx = cy;
        cy = tmp;
      }
    }
    return d;
  }

  const GLYPH_M = [
    "10001",
    "11011",
    "10101",
    "10101",
    "10001",
    "10001",
    "10001",
  ];

  function getPaletteForGen(id) {
    if (id === "map:satellite" || id === "map:current") return PALETTES.mapSat;
    if (id === "map:voyager") return PALETTES.mapStreet;
    if (id === "map:topo") return PALETTES.mapTopo;
    if (id === "map:relief") return PALETTES.mapRelief;
    if (id === "orchid-macro") return PALETTES.orchid;
    if (id === "sunflower-macro") return PALETTES.sunflower;
    if (id === "dahlia-macro" || id === "peony-macro") return PALETTES.botanical;
    if (id === "fire") return PALETTES.fire;
    if (id === "mondrian") return PALETTES.mondrian;
    if (id === "gees-bend") return PALETTES.geesBend;
    if (id === "op-art") return PALETTES.opArt;
    if (id === "stained-glass") return PALETTES.stainedGlass;
    if (id === "hst-blocks") return PALETTES.waves;
    if (["william-morris", "art-deco", "art-nouveau", "seigaiha", "moroccan-zellige", "bauhaus-grid"].includes(id)) {
      return PALETTES.heritage;
    }
    if (["mandelbrot", "burning-ship", "julia", "newton", "sierpinski-carpet", "sierpinski-triangle"].includes(id)) {
      return PALETTES.fractal;
    }
    if (["tide-moon", "soundwave", "perlin", "chladni", "turing", "interference", "voronoi"].includes(id)) {
      return id === "tide-moon" || id === "soundwave" ? PALETTES.heirloom : PALETTES.organic;
    }
    if (["kaleidoscope", "kaleidoscope-hst", "bargello-wave", "fibonacci-spiral", "truchet", "log-cabin"].includes(id)) {
      return PALETTES.waves;
    }
    if (["xor-mosaic", "ulam-spiral", "cellular-rule90", "game-of-life", "hilbert"].includes(id)) {
      return PALETTES.algo;
    }
    return PALETTES.heirloom;
  }

  function precomputeTuring() {
    const G = 32;
    const total = G * G;
    let a = new Float32Array(total).fill(1);
    let b = new Float32Array(total);
    let na = new Float32Array(total);
    let nb = new Float32Array(total);
    let s = (3 * 2654435761) | 0;
    const rand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      return ((s >>> 0) % 10000) / 10000;
    };
    for (let p = 0; p < 10; p++) {
      const cx = Math.floor(rand() * G);
      const cy = Math.floor(rand() * G);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const idx = ((cy + dy + G) % G) * G + ((cx + dx + G) % G);
          a[idx] = 0.5;
          b[idx] = 1.0;
        }
      }
    }
    const f = 0.0545;
    const k = 0.062;
    for (let step = 0; step < 180; step++) {
      for (let y = 0; y < G; y++) {
        const ym = (y - 1 + G) % G;
        const yp = (y + 1 + G) % G;
        for (let x = 0; x < G; x++) {
          const xm = (x - 1 + G) % G;
          const xp = (x + 1 + G) % G;
          const idx = y * G + x;
          const uVal = a[idx];
          const vVal = b[idx];
          const lapU = a[ym * G + x] + a[yp * G + x] + a[y * G + xm] + a[y * G + xp] - 4 * uVal;
          const lapV = b[ym * G + x] + b[yp * G + x] + b[y * G + xm] + b[y * G + xp] - 4 * vVal;
          const uvv = uVal * vVal * vVal;
          na[idx] = Math.max(0, Math.min(1, uVal + (0.2097 * lapU - uvv + f * (1 - uVal))));
          nb[idx] = Math.max(0, Math.min(1, vVal + (0.105 * lapV + uvv - (f + k) * vVal)));
        }
      }
      const ta = a; a = na; na = ta;
      const tb = b; b = nb; nb = tb;
    }
    return { data: b, G };
  }

  function renderThumbnail(canvas) {
    const id = canvas.dataset.genId || "lone-star";
    const N = 16; // 16x16 quilt blocks for crisp, readable miniature detail
    const hexPal = getPaletteForGen(id);
    const K = hexPal.length;
    const lumOrder = hexPal
      .map((hex, idx) => {
        const [r, g, b] = hexToRgb(hex);
        return { idx, lum: luminance(r, g, b) };
      })
      .sort((a, b) => a.lum - b.lum)
      .map((o) => o.idx);

    const pickGrad = (t) => lumOrder[Math.floor(Math.max(0, Math.min(0.999999, t)) * K)];
    const pickCycle = (n) => lumOrder[((Math.floor(n) % K) + K) % K];

    // Precomputations for stateful generators
    let caGrid = null;
    if (id === "cellular-rule90") {
      const caW = N * 2;
      caGrid = Array.from({ length: N }, () => new Uint8Array(caW));
      caGrid[0][Math.floor(caW / 2)] = 1;
      for (let r = 1; r < N; r++) {
        for (let c = 0; c < caW; c++) {
          const l = caGrid[r - 1][(c - 1 + caW) % caW];
          const m = caGrid[r - 1][c];
          const rt = caGrid[r - 1][(c + 1) % caW];
          caGrid[r][c] = (90 >> ((l << 2) | (m << 1) | rt)) & 1;
        }
      }
    }

    let lifeHeat = null;
    if (id === "game-of-life") {
      let cur = new Uint8Array(N * N);
      let nxt = new Uint8Array(N * N);
      lifeHeat = new Float32Array(N * N);
      // Iconic symmetric Pulsar / R-pentomino medallion seed that stays vibrant on 16x16
      const pts = [
        [2, 4], [2, 5], [2, 6], [4, 2], [5, 2], [6, 2],
        [4, 7], [5, 7], [6, 7], [7, 4], [7, 5], [7, 6],
        [5, 5], [6, 5], [5, 6],
      ];
      pts.forEach(([x, y]) => {
        cur[y * N + x] = cur[y * N + (N - 1 - x)] = cur[(N - 1 - y) * N + x] = cur[(N - 1 - y) * N + (N - 1 - x)] = 1;
      });
      for (let g = 0; g < 12; g++) {
        for (let y = 0; y < N; y++) {
          const yU = ((y - 1 + N) % N) * N, yM = y * N, yD = ((y + 1) % N) * N;
          for (let x = 0; x < N; x++) {
            const xL = (x - 1 + N) % N, xR = (x + 1) % N;
            const nb = cur[yU + xL] + cur[yU + x] + cur[yU + xR] + cur[yM + xL] + cur[yM + xR] + cur[yD + xL] + cur[yD + x] + cur[yD + xR];
            const alive = cur[yM + x] ? (nb === 2 || nb === 3 ? 1 : 0) : (nb === 3 ? 1 : 0);
            nxt[yM + x] = alive;
            lifeHeat[yM + x] = alive ? Math.min(1, lifeHeat[yM + x] * 0.8 + 0.42) : lifeHeat[yM + x] * 0.88;
          }
        }
        const t = cur; cur = nxt; nxt = t;
      }
      for (let i = 0; i < N * N; i++) if (cur[i]) lifeHeat[i] = Math.max(lifeHeat[i], 0.92);
    }

    let turingObj = null;
    if (id === "turing") {
      turingObj = precomputeTuring();
    }

    let voronoiSeeds = null;
    if (id === "voronoi") {
      voronoiSeeds = [];
      const phi = 0.61803398875;
      for (let i = 0; i < 14; i++) {
        voronoiSeeds.push({
          x: (i * phi + 0.137) % 1,
          y: ((i + 0.5) / 14 + 0.05) % 1,
          pal: lumOrder[i % K],
        });
      }
    }

    const cells = new Array(N * N);

    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const nx = (c + 0.5) / N;
        const ny = (r + 0.5) / N;
        let cell = { t: 0, a: lumOrder[0], b: -1 };

        if (id.startsWith("map:")) {
          // Coastal island & strait elevation model inspired by Samish Island & Salish Sea
          const island1 = Math.exp(-((nx - 0.54) * (nx - 0.54) * 9.5 + (ny - 0.48) * (ny - 0.48) * 11.0));
          const spit = Math.exp(-((nx - 0.34) * (nx - 0.34) * 26.0 + (ny - 0.68) * (ny - 0.68) * 9.0)) * 0.7;
          const mainland = Math.max(0, (nx + ny * 0.35 - 0.88) * 1.9);
          const n1 = smoothNoise2D(nx * 4.5, ny * 4.5, 23) * 0.32;
          const elev = island1 + spit + mainland + n1;

          if (id === "map:voyager") {
            const isLand = elev > 0.52;
            const isRoad = isLand && (Math.abs(((nx * 5 + ny * 0.8) % 1) - 0.5) < 0.07 || Math.abs(((ny * 4 - nx * 0.5) % 1) - 0.5) < 0.065);
            if (!isLand) cell = { t: 0, a: elev > 0.42 ? 1 : 0, b: -1 };
            else if (isRoad) cell = { t: 0, a: 4, b: -1 };
            else cell = { t: 0, a: elev > 0.72 ? 5 : 3, b: -1 };
          } else if (id === "map:topo") {
            if (elev <= 0.48) {
              cell = { t: 0, a: elev > 0.38 ? 1 : 0, b: -1 };
            } else {
              const band = Math.floor((elev - 0.48) * 9);
              cell = { t: 0, a: Math.min(K - 1, 2 + (band % 4)), b: -1 };
            }
          } else if (id === "map:relief") {
            const elevDx = smoothNoise2D((nx + 0.04) * 4.5, ny * 4.5, 23) - smoothNoise2D((nx - 0.04) * 4.5, ny * 4.5, 23);
            if (elev <= 0.48) {
              cell = { t: 0, a: elev > 0.38 ? 1 : 0, b: -1 };
            } else {
              const shade = Math.max(0.35, Math.min(0.99, 0.65 + elevDx * 1.6 + (elev - 0.5) * 0.35));
              cell = { t: 0, a: pickGrad(shade), b: -1 };
            }
          } else {
            // Satellite & Current Location
            if (elev <= 0.48) cell = { t: 0, a: elev > 0.38 ? 1 : 0, b: -1 };
            else if (elev < 0.56) cell = { t: 0, a: 4, b: -1 }; // Sandy shoreline
            else cell = { t: 0, a: elev > 0.82 ? 3 : 2, b: -1 }; // Deep evergreen forest
            if (id === "map:current") {
              const dPin = Math.hypot(c - 8, r - 7.5);
              if (dPin < 1.5) cell = { t: 0, a: 5, b: -1 };
              else if (dPin < 2.6) cell = { t: 0, a: 4, b: -1 };
            }
          }
        } else if (id === "gradient") {
          const t = Math.max(0, Math.min(1, (nx * 0.55 + ny * 0.45)));
          const bayer4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
          const bVal = (bayer4[r % 4][c % 4] + 0.5) / 16;
          const scaled = t * (K - 1);
          const lo = Math.min(K - 1, Math.floor(scaled));
          const hi = Math.min(K - 1, lo + 1);
          const thr = 0.5 + (bVal - 0.5) * 0.7;
          cell = { t: 0, a: scaled - lo >= thr ? lumOrder[hi] : lumOrder[lo], b: -1 };
        } else if (id === "monogram") {
          const edge = Math.min(c, N - 1 - c, r, N - 1 - r);
          const gc = Math.floor((c - 3) * (5 / 10));
          const gr = Math.floor((r - 3) * (7 / 10));
          const inM = c >= 3 && c < 13 && r >= 3 && r < 13 && GLYPH_M[gr] && GLYPH_M[gr][gc] === "1";
          if (inM) cell = { t: 0, a: lumOrder[0], b: -1 };
          else if (edge === 0) cell = { t: 0, a: lumOrder[1], b: -1 };
          else if (edge === 1) cell = { t: 0, a: lumOrder[3], b: -1 };
          else cell = { t: 0, a: lumOrder[K - 1], b: -1 };
        } else if (id === "lone-star") {
          const dx = nx - 0.5;
          const dy = ny - 0.5;
          const rad = Math.hypot(dx, dy) * 2.0;
          const sector = (Math.PI * 2) / 8;
          let la = ((Math.atan2(dy, dx) % sector) + sector) % sector;
          if (la > sector * 0.5) la = sector - la;
          const starDist = rad * (Math.cos(la) + Math.sin(la) * 1.45);
          cell = starDist <= 1.02 ? { t: 0, a: pickGrad((starDist * 2.0) % 1), b: -1 } : { t: 0, a: lumOrder[K - 1], b: -1 };
        } else if (id === "tumbling-blocks") {
          const px = nx * 3.5;
          const py = ny * 3.5 * 1.1547;
          const u = px + py * 0.5;
          const v = py * 0.5 - px;
          const fu = ((u % 1) + 1) % 1;
          const fv = ((v % 1) + 1) % 1;
          const tone = fu + fv < 1 ? 0.88 : fu > fv ? 0.5 : 0.12;
          cell = { t: 0, a: pickGrad(tone), b: -1 };
        } else if (id === "chevron") {
          const zig = Math.abs((((nx * 4) % 2) + 2) % 2 - 1);
          cell = { t: 0, a: pickGrad(((ny * 1.6 + zig * 0.4) % 1 + 1) % 1), b: -1 };
        } else if (id === "tartan") {
          const stripeVal = (idx) => {
            const m = (idx + 3) % 16;
            if (m < 5) return 0.1;
            if (m === 5 || m === 15) return 0.92;
            if (m < 10) return 0.48;
            if (m === 10 || m === 11) return 0.72;
            return 0.28;
          };
          const warp = stripeVal(Math.floor((nx * 16) % 16));
          const weft = stripeVal(Math.floor((ny * 16) % 16));
          cell = { t: 0, a: pickGrad((c + r) % 2 === 0 ? warp * 0.65 + weft * 0.35 : warp * 0.35 + weft * 0.65), b: -1 };
        } else if (id === "topo-map") {
          const elev = (smoothNoise2D(nx * 3.5, ny * 3.5, 7) + smoothNoise2D(nx * 7.2, ny * 7.2, 26) * 0.45) / 1.45;
          cell = { t: 0, a: pickGrad((elev * 1.35) % 1), b: -1 };
        } else if (id === "sunburst") {
          const dx = nx - 0.5;
          const dy = ny - 0.5;
          const rayIdx = Math.floor(((Math.atan2(dy, dx) / (Math.PI * 2) + 1) * 12)) % 12;
          const ringIdx = Math.floor(Math.hypot(dx, dy) * 4.2);
          cell = { t: 0, a: pickCycle(rayIdx + ringIdx * 2), b: -1 };
        } else if (id === "william-morris") {
          const u = (nx * 1.5) % 1;
          const v = (ny * 1.5) % 1;
          const mu = Math.abs(u - 0.5) * 2;
          const mv = Math.abs(v - 0.5) * 2;
          const stem = Math.min(Math.abs(mu - (0.48 + 0.34 * Math.sin(v * Math.PI * 2))), Math.abs(mu - (0.48 - 0.34 * Math.sin(v * Math.PI * 2))));
          const frond = 0.5 + 0.5 * Math.sin((mu * 5.2 - v * 4.0) * Math.PI) * Math.cos((mv * 3.5 + u * 2.0) * Math.PI);
          const dCenter = Math.hypot(u - 0.5, v - 0.5);
          const norm = dCenter < 0.2 ? 0.88 : stem < 0.11 ? 0.56 : 0.08 + frond * 0.34;
          cell = { t: 0, a: pickGrad(norm), b: -1 };
        } else if (id === "art-deco") {
          const gx = nx * 2.2;
          const gy = ny * 2.5;
          let norm = 0.1;
          for (let rowOff = 1; rowOff >= -1; rowOff--) {
            const rIdx = Math.floor(gy) + rowOff;
            const xShift = rIdx & 1 ? 0.5 : 0;
            const cIdx = Math.floor(gx - xShift);
            for (let colOff = 0; colOff <= 1; colOff++) {
              const cx = cIdx + colOff + xShift;
              const cy = rIdx + 0.85;
              const dx = gx - cx;
              const dy = cy - gy;
              const dist = Math.hypot(dx, dy);
              if (dy >= -0.05 && dist <= 0.72) {
                const ang = Math.atan2(dx, Math.max(0.001, dy));
                const isRim = dist > 0.6 || Math.abs(((dist / 0.72) * 2) % 1 - 0.5) * 2 > 0.78;
                norm = isRim ? 0.92 : Math.cos(ang * 14) > 0 ? 0.68 : 0.22;
              }
            }
          }
          cell = { t: 0, a: pickGrad(norm), b: -1 };
        } else if (id === "art-nouveau") {
          const x = nx * 2 - 1;
          const y = ny * 2 - 1;
          const wx = x + 0.42 * Math.sin(y * Math.PI * 2.2 + 0.4 * Math.cos(x * Math.PI * 1.5));
          const wy = y + 0.42 * Math.cos(x * Math.PI * 1.9 - 0.35 * Math.sin(y * Math.PI * 1.8));
          const lead = Math.abs(Math.sin((wx * 1.6 + wy * 1.2) * Math.PI * 1.8));
          const stream = Math.sin(wx * Math.PI * 1.8) * Math.cos(wy * Math.PI * 1.4);
          cell = { t: 0, a: pickGrad(lead < 0.14 ? 0.06 : Math.max(0.16, Math.min(1, stream * 0.45 + 0.55))), b: -1 };
        } else if (id === "seigaiha") {
          const gx = nx * 2.5;
          const gy = ny * 3.8;
          let norm = 0.2;
          for (let rowOff = 2; rowOff >= -1; rowOff--) {
            const rIdx = Math.floor(gy) + rowOff;
            const xShift = rIdx & 1 ? 0.5 : 0;
            const cIdx = Math.floor(gx - xShift);
            for (let colOff = 0; colOff <= 1; colOff++) {
              const d = Math.hypot(gx - (cIdx + colOff + xShift), (gy - (rIdx + 0.5)) * 0.65);
              if (d <= 0.62) {
                const band = Math.floor((d / 0.62) * 6);
                norm = band & 1 ? 0.88 : 0.22 + (band / 6) * 0.35;
              }
            }
          }
          cell = { t: 0, a: pickGrad(norm), b: -1 };
        } else if (id === "moroccan-zellige") {
          const u = ((nx * 1.5) % 1) * 2 - 1;
          const v = ((ny * 1.5) % 1) * 2 - 1;
          const ax = Math.abs(u);
          const ay = Math.abs(v);
          const starDist = Math.min(Math.max(ax, ay), (ax + ay) * 0.7071);
          const strap = Math.abs(((starDist * 3.6) % 1) - 0.5) * 2;
          const norm = starDist < 0.42 ? (strap > 0.74 ? 0.94 : 0.65) : strap > 0.76 ? 0.88 : 0.16;
          cell = { t: 0, a: pickGrad(norm), b: -1 };
        } else if (id === "bauhaus-grid") {
          const gx = nx * 3;
          const gy = ny * 3;
          const mx = Math.floor(gx);
          const my = Math.floor(gy);
          const lx = gx - mx;
          const ly = gy - my;
          const st = (mx * 3 + my * 2) % 4;
          const cA = lumOrder[(mx + my * 2) % K];
          const cB = lumOrder[(mx + my * 2 + 3) % K];
          const inShape =
            st === 0 ? Math.hypot(lx, ly) <= 1.0 :
            st === 1 ? Math.hypot(lx - 0.5, ly - 0.5) <= 0.42 :
            st === 2 ? lx + ly < 1.0 : Math.abs(lx - 0.5) < 0.28 && Math.abs(ly - 0.5) < 0.28;
          cell = { t: 0, a: inShape ? cA : cB, b: -1 };
        } else if (id === "stained-glass") {
          // Cathedral Rose Window: obsidian lead (index 0) framing jewel-toned radial panes
          const dx = (nx - 0.5) * 2;
          const dy = (ny - 0.5) * 2;
          const rad = Math.hypot(dx, dy);
          const th = Math.atan2(dy, dx);
          const spoke = Math.floor((((th + Math.PI) / (Math.PI * 2)) * 8));
          const sector = (Math.PI * 2) / 8;
          const localA = Math.abs(((((th + Math.PI) % sector) + sector) % sector) / sector - 0.5) * 2;
          const isLead =
            rad > 0.92 ||
            Math.abs(rad - 0.9) < 0.08 ||
            Math.abs(rad - 0.54) < 0.07 ||
            Math.abs(rad - 0.24) < 0.065 ||
            (rad > 0.24 && (1 - localA) * (sector * 0.5) * rad < 0.055);
          if (isLead) cell = { t: 0, a: 0, b: -1 };
          else if (rad < 0.24) cell = { t: 0, a: 5, b: -1 };
          else if (rad < 0.54) cell = { t: 0, a: 1 + (spoke % 4), b: -1 };
          else cell = { t: 0, a: 1 + ((spoke + 2) % 4), b: -1 };
        } else if (id === "mondrian") {
          // Crisp De Stijl black sashing + primary color blocks + warm white fields
          const isSash = c === 5 || c === 11 || (c < 11 && r === 6) || (c >= 5 && r === 11) || (c < 5 && r === 12);
          if (isSash) cell = { t: 0, a: 0, b: -1 };
          else if (c < 5 && r < 6) cell = { t: 0, a: 1, b: -1 }; // Red
          else if (c > 11 && r > 11) cell = { t: 0, a: 2, b: -1 }; // Blue
          else if (c > 5 && c < 11 && r < 6) cell = { t: 0, a: 3, b: -1 }; // Yellow
          else if (c < 5 && r > 12) cell = { t: 0, a: 3, b: -1 };
          else if (c > 11 && r < 6) cell = { t: 0, a: 4, b: -1 };
          else cell = { t: 0, a: 5, b: -1 }; // Warm white
        } else if (id === "gees-bend") {
          // Wonky off-center Housetop improv strips
          const hx = 0.42 + 0.05 * Math.sin(ny * 4);
          const hy = 0.56 - 0.05 * Math.cos(nx * 4);
          const dL = nx < hx ? ((hx - nx) / hx) * 0.95 : 0;
          const dR = nx >= hx ? ((nx - hx) / (1 - hx)) * 1.15 : 0;
          const dT = ny < hy ? ((hy - ny) / hy) * 1.1 : 0;
          const dB = ny >= hy ? ((ny - hy) / (1 - hy)) * 0.85 : 0;
          const ring = Math.floor(Math.max(dL, dR, dT, dB) * 4.2);
          const side = nx + ny > hx + hy ? 0 : 2;
          cell = { t: 0, a: (ring * 2 + side + 1) % K, b: -1 };
        } else if (id === "op-art") {
          // Vasarely Vega 3D bulging sphere
          const dx = (nx - 0.5) * 2;
          const dy = (ny - 0.5) * 2;
          const rad = Math.hypot(dx, dy);
          let ux = dx, uy = dy;
          if (rad < 0.8) {
            const z = Math.sqrt(Math.max(0, 1 - (rad / 0.8) * (rad / 0.8)));
            const lens = 1 / (1 + z * 0.95);
            ux = dx * lens; uy = dy * lens;
          }
          const chk = (Math.floor((ux + 2) * 3.5) + Math.floor((uy + 2) * 3.5)) & 1;
          cell = { t: 0, a: rad < 0.8 ? (chk ? 5 : 3) : chk ? 4 : 0, b: -1 };
        } else if (id === "hst-blocks") {
          // Authentic 1:2 Storm at Sea (Large Economy Square-in-a-Square + Small Square-in-a-Square + 1:2 Diamond-in-a-Rectangle)
          const dark = lumOrder[0];
          const acc = lumOrder[2];
          const mid = lumOrder[K - 2];
          const bg = lumOrder[K - 1];
          const evalSas = (sx, sy) => {
            const u = (((sx * 1.5) % 1) + 1) % 1 * 3.0;
            const v = (((sy * 1.5) % 1) + 1) % 1 * 3.0;
            if (u < 2 && v < 2) {
              const dDia = Math.abs(u - 1) + Math.abs(v - 1);
              const dSq = Math.max(Math.abs(u - 1), Math.abs(v - 1));
              return dDia > 1 ? bg : dSq <= 0.5 ? (dDia <= 0.5 ? acc : mid) : dark;
            }
            if (u >= 2 && v >= 2) {
              const dDia = Math.abs(u - 2.5) + Math.abs(v - 2.5);
              return dDia > 0.5 ? bg : Math.max(Math.abs(u - 2.5), Math.abs(v - 2.5)) <= 0.25 ? acc : dark;
            }
            if (u < 2 && v >= 2) return Math.abs(u - 1) + Math.abs(v - 2.5) * 2 <= 1 ? dark : bg;
            return Math.abs(u - 2.5) * 2 + Math.abs(v - 1) <= 1 ? dark : bg;
          };
          const h = 0.25 / N;
          const cTL = evalSas(nx - h, ny - h);
          const cTR = evalSas(nx + h, ny - h);
          const cBL = evalSas(nx - h, ny + h);
          const cBR = evalSas(nx + h, ny + h);
          if (cTL === cTR && cTL === cBL && cTL === cBR) cell = { t: 0, a: cTL, b: -1 };
          else if (cTL === cBL && cTR === cBR) cell = { t: 1, a: cTL, b: cBR };
          else if (cTL === cTR && cBL === cBR) cell = { t: 2, a: cBL, b: cTR };
          else if (cTL !== cBR && cTR === cBL) cell = { t: 1, a: cTL, b: cBR };
          else cell = { t: 2, a: cBL, b: cTR };
        } else if (id === "orchid-macro") {
          const x = (nx - 0.5) * 2.0;
          const y = (ny - 0.52) * 2.0;
          const ax = Math.abs(x);
          const eDist = (px, py, cx0, cy0, rx, ry, rot) => {
            const dx0 = px - cx0; const dy0 = py - cy0;
            const cr = Math.cos(rot); const sr = Math.sin(rot);
            return Math.hypot((dx0 * cr + dy0 * sr) / rx, (-dx0 * sr + dy0 * cr) / ry);
          };
          const dCol = Math.hypot(ax / 0.16, (y - 0.04) / 0.16);
          const dLip = eDist(ax, y, 0, 0.24, 0.25, 0.34, 0);
          const dWing = eDist(ax, y, 0.46, -0.06, 0.56, 0.42, 0.22);
          const dDor = Math.min(eDist(ax, y, 0, -0.44, 0.34, 0.52, 0), eDist(ax, y, 0.3, 0.46, 0.28, 0.46, -0.48));
          const tone = dCol < 1 ? 0.95 : dLip < 1 ? 0.34 : dWing < 1 ? 0.82 - dWing * 0.28 : dDor < 1 ? 0.64 - dDor * 0.25 : 0.08;
          cell = { t: 0, a: pickGrad(tone), b: -1 };
        } else if (id === "dahlia-macro") {
          const dx = (nx - 0.5) * 2.0;
          const dy = (ny - 0.5) * 2.0;
          const rad = Math.hypot(dx, dy);
          const theta = Math.atan2(dy, dx);
          if (rad < 0.18) cell = { t: 0, a: pickGrad(0.92), b: -1 };
          else {
            const ringF = rad * 4.2;
            const ringIdx = Math.floor(ringF);
            const wave = Math.pow(Math.cos(theta * 12 + (ringIdx % 2) * Math.PI) * 0.5 + 0.5, 0.75);
            cell = { t: 0, a: pickGrad(wave * 0.54 + (1 - (ringF - ringIdx)) * 0.24 + Math.max(0, 1 - rad * 0.65) * 0.22), b: -1 };
          }
        } else if (id === "peony-macro") {
          const dx = (nx - 0.5) * 2.0;
          const dy = (ny - 0.5) * 2.0;
          const rad = Math.hypot(dx, dy);
          const theta = Math.atan2(dy, dx);
          const spiral = Math.log(rad + 0.08) * 3.8 + theta / (Math.PI * 2);
          const edge = (spiral + Math.sin(theta * 7 + rad * 4.5) * 0.16 + 10) % 1;
          cell = { t: 0, a: pickGrad(Math.pow(edge, 0.85) * 0.68 + Math.min(1, rad * 0.75) * 0.32), b: -1 };
        } else if (id === "sunflower-macro") {
          const dx = (nx - 0.5) * 2.0;
          const dy = (ny - 0.5) * 2.0;
          const rad = Math.hypot(dx, dy);
          const theta = Math.atan2(dy, dx);
          if (rad <= 0.42) {
            const seedTex = Math.sin(rad * 28 + theta * 9) * Math.sin(rad * 28 - theta * 13) * 0.14 + 0.2;
            cell = { t: 0, a: pickGrad(seedTex), b: -1 };
          } else {
            const pO = Math.pow(Math.abs(Math.cos(theta * 7)), 0.65);
            const reach = 0.56 + pO * 0.48;
            cell = { t: 0, a: rad <= reach ? pickGrad(0.92 - ((rad - 0.42) / 0.6) * 0.35) : lumOrder[0], b: -1 };
          }
        } else if (id === "mandelbrot") {
          const cr = -0.62 + (nx - 0.5) * 2.6;
          const ci = (ny - 0.5) * 2.4;
          let zr = 0, zi = 0, it = 0;
          while (zr * zr + zi * zi <= 4 && it < 36) {
            const nr = zr * zr - zi * zi + cr;
            zi = 2 * zr * zi + ci;
            zr = nr;
            it++;
          }
          cell = { t: 0, a: it === 36 ? lumOrder[0] : lumOrder[1 + (it % (K - 1))], b: -1 };
        } else if (id === "burning-ship") {
          const cr = -0.45 + (nx - 0.5) * 3.0;
          const ci = -0.5 + (ny - 0.5) * 2.6;
          let zr = 0, zi = 0, it = 0;
          while (zr * zr + zi * zi <= 4 && it < 36) {
            const ar = Math.abs(zr), ai = Math.abs(zi);
            zr = ar * ar - ai * ai + cr;
            zi = 2 * ar * ai + ci;
            it++;
          }
          cell = { t: 0, a: it === 36 ? lumOrder[0] : lumOrder[1 + (it % (K - 1))], b: -1 };
        } else if (id === "julia") {
          let zr = (nx - 0.5) * 2.9;
          let zi = (ny - 0.5) * 2.4;
          let it = 0;
          while (zr * zr + zi * zi <= 4 && it < 36) {
            const nr = zr * zr - zi * zi - 0.72;
            zi = 2 * zr * zi + 0.19;
            zr = nr;
            it++;
          }
          cell = { t: 0, a: it === 36 ? lumOrder[0] : pickGrad(Math.sqrt(it / 36)), b: -1 };
        } else if (id === "newton") {
          let zr = (nx - 0.5) * 2.8 || 1e-3;
          let zi = (ny - 0.5) * 2.8;
          for (let it = 0; it < 16; it++) {
            const rad = Math.hypot(zr, zi);
            if (rad < 1e-5) break;
            const th = Math.atan2(zi, zr);
            const r2 = rad * rad;
            const r3 = r2 * rad;
            const fR = r3 * Math.cos(3 * th) - 1;
            const fI = r3 * Math.sin(3 * th);
            const dfR = 3 * r2 * Math.cos(2 * th);
            const dfI = 3 * r2 * Math.sin(2 * th);
            const den = dfR * dfR + dfI * dfI + 1e-9;
            zr -= (fR * dfR + fI * dfI) / den;
            zi -= (fI * dfR - fR * dfI) / den;
          }
          const rootIdx = Math.floor(((Math.atan2(zi, zr) + Math.PI) / (Math.PI * 2)) * 3) % 3;
          cell = { t: 0, a: lumOrder[Math.min(K - 1, rootIdx * 2 + 1)], b: -1 };
        } else if (id === "sierpinski-carpet") {
          let x = Math.floor(nx * 9);
          let y = Math.floor(ny * 9);
          let hole = 0, lvl = 1;
          while (x > 0 || y > 0) {
            if (x % 3 === 1 && y % 3 === 1) { hole = lvl; break; }
            x = Math.floor(x / 3); y = Math.floor(y / 3); lvl++;
          }
          cell = { t: 0, a: hole === 0 ? lumOrder[0] : lumOrder[Math.min(K - 1, K - hole)], b: -1 };
        } else if (id === "sierpinski-triangle") {
          const filled = (c & r) === 0;
          const accent = lumOrder[Math.floor(Math.log2(Math.max(1, r + 1))) % (K - 1)];
          const bg = lumOrder[K - 1];
          if (filled) {
            const rightFilled = ((c + 1) & r) === 0;
            cell = !rightFilled ? { t: 2, a: accent, b: bg } : { t: 0, a: accent, b: -1 };
          } else {
            cell = { t: 0, a: bg, b: -1 };
          }
        } else if (id === "tide-moon") {
          const p = nx; // 0..1 synodic month (Full Moon at nx=0.5)
          const springEnv = 0.5 + 0.5 * Math.cos(p * Math.PI * 4);
          const horizonY = 0.38 - springEnv * 0.08 - Math.sin(nx * Math.PI * 3) * 0.03;
          if (ny < horizonY) {
            let hitMoon = -1;
            const moons = [
              [0.16, 0.19, 0.16],
              [0.5, 0.14, 0.5],
              [0.84, 0.19, 0.84],
            ];
            for (let m = 0; m < moons.length; m++) {
              const [mx, my, mp] = moons[m];
              const rad = 0.105;
              const dx = nx - mx;
              const dy = ny - my;
              const rN = Math.hypot(dx, dy) / rad;
              if (rN <= 1.0) {
                const ux = dx / rad;
                const uy = dy / rad;
                const uz = Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy));
                const illum = ux * Math.sin(mp * Math.PI * 2) - uz * Math.cos(mp * Math.PI * 2);
                hitMoon = illum > 0.02 ? 0.96 : 0.25;
                break;
              }
            }
            cell = { t: 0, a: pickGrad(hitMoon >= 0 ? hitMoon : 0.04), b: -1 };
          } else {
            const wy = (ny - horizonY) / (1 - horizonY);
            const wave = Math.sin(nx * Math.PI * 3 + wy * 3.5) * 0.06;
            const band = Math.floor(Math.max(0, Math.min(0.999, wy + wave)) * 5);
            let tone = 0.84 - (band / 4) * 0.68;
            if (Math.abs(nx - 0.5) < 0.12 && wy < 0.45 && (r % 2 === 0)) tone = 0.94;
            cell = { t: 0, a: pickGrad(tone), b: -1 };
          }
        } else if (id === "soundwave") {
          // Mirrored voice soundwave bars over calm linen ground
          const waveProfile = [0.15, 0.35, 0.72, 0.55, 0.25, 0.45, 0.92, 0.85, 0.48, 0.3, 0.68, 0.95, 0.62, 0.38, 0.22, 0.12];
          const amp = waveProfile[c % waveProfile.length];
          const dist = Math.abs(ny - 0.5) * 2;
          if (dist <= amp) {
            const rel = dist / Math.max(0.08, amp);
            cell = { t: 0, a: lumOrder[Math.min(K - 2, Math.floor(rel * (K - 1)))], b: -1 };
          } else {
            cell = { t: 0, a: lumOrder[K - 1], b: -1 };
          }
        } else if (id === "perlin") {
          const px = nx * 3.1;
          const py = ny * 3.1;
          const qx = fbm(px, py, 3, 11);
          const qy = fbm(px + 5.2, py + 1.3, 3, 108);
          const wVal = fbm(px + qx * 2.3, py + qy * 2.3, 4, 204);
          cell = { t: 0, a: pickGrad(Math.max(0, Math.min(1, 0.5 + wVal * 0.98))), b: -1 };
        } else if (id === "fire") {
          const dx = (nx - 0.5) * 2;
          const dome = Math.max(0, 1 - dx * dx * 0.85);
          const turb = fbm(nx * 4.5, ny * 4.0 - 0.7, 3, 17);
          const heat = Math.max(0, Math.min(1, Math.pow(ny, 0.85) * (0.68 + dome * 0.45) + turb * 0.42 - (1 - ny) * 0.22));
          cell = { t: 0, a: pickGrad(heat), b: -1 };
        } else if (id === "chladni") {
          const x = nx * 2 - 1;
          const y = ny * 2 - 1;
          const val = Math.cos(2 * Math.PI * x) * Math.cos(5 * Math.PI * y) + Math.cos(5 * Math.PI * x) * Math.cos(2 * Math.PI * y);
          cell = { t: 0, a: pickGrad(Math.min(1, Math.abs(val) * 0.5)), b: -1 };
        } else if (id === "turing") {
          const tx = Math.min(turingObj.G - 1, Math.floor(nx * turingObj.G));
          const ty = Math.min(turingObj.G - 1, Math.floor(ny * turingObj.G));
          const v = turingObj.data[ty * turingObj.G + tx];
          cell = { t: 0, a: pickGrad(Math.max(0, Math.min(1, v * 2.4))), b: -1 };
        } else if (id === "interference") {
          const d1 = Math.hypot(nx - 0.28, ny - 0.34) * 16;
          const d2 = Math.hypot(nx - 0.72, ny - 0.66) * 16;
          cell = { t: 0, a: pickGrad((Math.sin(d1) + Math.sin(d2)) * 0.25 + 0.5), b: -1 };
        } else if (id === "voronoi") {
          let bestD = Infinity, bestPal = lumOrder[0];
          for (let s = 0; s < voronoiSeeds.length; s++) {
            const sd = voronoiSeeds[s];
            let ddx = Math.abs(nx - sd.x); if (ddx > 0.5) ddx = 1 - ddx;
            let ddy = Math.abs(ny - sd.y); if (ddy > 0.5) ddy = 1 - ddy;
            const d = ddx * ddx + ddy * ddy;
            if (d < bestD) { bestD = d; bestPal = sd.pal; }
          }
          cell = { t: 0, a: bestPal, b: -1 };
        } else if (id === "kaleidoscope") {
          const dx = nx - 0.5, dy = ny - 0.5;
          const rad = Math.hypot(dx, dy) * 2.0;
          const sector = (Math.PI * 2) / 8;
          let th = ((Math.atan2(dy, dx) % sector) + sector) % sector;
          if (th > sector * 0.5) th = sector - th;
          const wx = rad * Math.cos(th), wy = rad * Math.sin(th);
          const norm = (Math.sin(wx * Math.PI * 3 + 4.5) * 0.4 + Math.cos(wy * Math.PI * 4.5 - 3.1) * 0.35 + Math.sin((rad * 6.6 - th * 4) * Math.PI) * 0.25) * 0.5 + 0.5;
          cell = { t: 0, a: pickGrad(norm), b: -1 };
        } else if (id === "kaleidoscope-hst") {
          const dx = c + 0.5 - N * 0.5;
          const dy = r + 0.5 - N * 0.5;
          const u = Math.max(Math.abs(dx), Math.abs(dy)) / (N * 0.5);
          const v = Math.min(Math.abs(dx), Math.abs(dy)) / (N * 0.5);
          const norm = (Math.sin(u * Math.PI * 3 + 4.5) * 0.5 + Math.cos((u - v) * Math.PI * 4 + 6.5) * 0.5) * 0.5 + 0.5;
          const pA = pickGrad(norm);
          const pB = pickGrad((norm + 0.42) % 1);
          const diag = (dx >= 0) === (dy >= 0) ? 2 : 1;
          const isHst = Math.floor((u + v) * 8 + 5) % 2 === 0 && pA !== pB;
          const swap = dy < 0;
          cell = isHst ? { t: diag, a: swap ? pB : pA, b: swap ? pA : pB } : { t: 0, a: pA, b: -1 };
        } else if (id === "bargello-wave") {
          const wave = Math.sin(nx * Math.PI * 2.5) * 0.25 + Math.cos(nx * Math.PI * 5) * 0.07;
          const band = ((ny + wave) * K * 1.4 + K * 10) % K;
          cell = { t: 0, a: lumOrder[Math.floor(band) % K], b: -1 };
        } else if (id === "fibonacci-spiral") {
          const dx = nx - 0.5, dy = ny - 0.5;
          const spiral = (Math.atan2(dy, dx) / (Math.PI * 2) + 0.5) * 5 + Math.log(Math.hypot(dx, dy) + 0.04) * 2.25;
          cell = { t: 0, a: pickCycle(Math.floor((spiral + 100) * (K / 2.2))), b: -1 };
        } else if (id === "truchet") {
          const diag = (((c ^ r) + Math.floor((c * 3 + r) / 4)) & 1) === 0 ? 1 : 2;
          cell = { t: diag, a: lumOrder[1], b: lumOrder[K - 1] };
        } else if (id === "log-cabin") {
          const dx = c + 0.5 - N * 0.5;
          const dy = r + 0.5 - N * 0.5;
          const ring = Math.floor(Math.max(Math.abs(dx), Math.abs(dy)));
          const halfK = Math.floor(K / 2);
          cell = { t: 0, a: dx + dy >= 0 ? lumOrder[Math.min(K - 1, halfK + (ring % (K - halfK)))] : lumOrder[ring % halfK], b: -1 };
        } else if (id === "xor-mosaic") {
          const ux = Math.floor(Math.abs(c + 0.5 - N * 0.5));
          const uy = Math.floor(Math.abs(r + 0.5 - N * 0.5));
          cell = { t: 0, a: pickGrad(((ux ^ uy) % 7) / 6), b: -1 };
        } else if (id === "ulam-spiral") {
          const dx = c - Math.floor(N / 2);
          const dy = r - Math.floor(N / 2);
          const val = ulamSpiralValue(dx, dy, 1);
          cell = { t: 0, a: isPrimeNum(val) ? lumOrder[0] : lumOrder[Math.min(K - 1, 2 + (Math.max(Math.abs(dx), Math.abs(dy)) % (K - 2)))], b: -1 };
        } else if (id === "cellular-rule90") {
          const cc = (c + Math.floor(N / 2)) % (N * 2);
          const alive = caGrid[r][cc] === 1;
          cell = { t: 0, a: alive ? lumOrder[Math.floor((r / N) * (K - 1))] : lumOrder[K - 1], b: -1 };
        } else if (id === "game-of-life") {
          cell = { t: 0, a: pickGrad(lifeHeat ? lifeHeat[r * N + c] : 0), b: -1 };
        } else if (id === "hilbert") {
          const d = hilbertXy2d(N, c, r);
          cell = { t: 0, a: pickGrad((d / (N * N - 1)) % 1), b: -1 };
        }

        cells[r * N + c] = cell;
      }
    }

    // Draw miniature quilt onto HiDPI canvas with subtle stitched seam lines
    const cssSize = 72;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cellPx = Math.round((cssSize * dpr) / N);
    const pxSize = cellPx * N;
    canvas.width = pxSize;
    canvas.height = pxSize;
    const ctx = canvas.getContext("2d");

    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const cell = cells[r * N + c];
        const x = c * cellPx;
        const y = r * cellPx;
        ctx.fillStyle = hexPal[cell.a] || hexPal[0];
        ctx.fillRect(x, y, cellPx, cellPx);
        if (cell.t === 1 && cell.b >= 0) {
          ctx.fillStyle = hexPal[cell.b];
          ctx.beginPath();
          ctx.moveTo(x + cellPx, y);
          ctx.lineTo(x + cellPx, y + cellPx);
          ctx.lineTo(x, y + cellPx);
          ctx.closePath();
          ctx.fill();
        } else if (cell.t === 2 && cell.b >= 0) {
          ctx.fillStyle = hexPal[cell.b];
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + cellPx, y);
          ctx.lineTo(x + cellPx, y + cellPx);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // Subtle quilt block seam grid
    ctx.strokeStyle = "rgba(34, 31, 26, 0.14)";
    ctx.lineWidth = Math.max(0.75, dpr * 0.55);
    ctx.beginPath();
    for (let i = 1; i < N; i++) {
      const p = i * cellPx + 0.5;
      ctx.moveTo(p, 0);
      ctx.lineTo(p, pxSize);
      ctx.moveTo(0, p);
      ctx.lineTo(pxSize, p);
    }
    ctx.stroke();
  }

  document.querySelectorAll("canvas.gen-thumb[data-gen-id]").forEach(renderThumbnail);
})();
