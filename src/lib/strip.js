function hslToHex(h, s, l) {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x) => Math.round(255 * x).toString(16).padStart(2, "0");
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

const COLOR_NAMES = [
  "Cream", "Blush", "Mint", "Butter", "Peach", "Lilac", "Sky", "Lime", "Coral", "Ocean",
  "Grape", "Gold", "Slate", "Rose", "Seafoam", "Apricot", "Periwinkle", "Powder", "Honeydew", "Flamingo",
  "Mocha", "Fern", "Carmine", "Teal", "Plum", "Amber", "Ash", "Petal", "Aqua", "Tangerine",
  "Orchid", "Steel", "Lemon", "Cherry", "Jade", "Denim", "Sand", "Berry", "Spruce", "Marigold",
  "Wine", "Cobalt", "Clay", "Pistachio", "Rust", "Indigo", "Papaya", "Moss", "Garnet", "Night",
];
const BG_COLORS = {};
for (let i = 0; i < 50; i++) {
  const hue = (i * 137.508) % 360
  const pastel = i % 2 === 0;
  const hex = i === 49
    ? "#1d1d24"
    : hslToHex(hue, pastel ? 62 : 72, pastel ? 86 : 58);
  BG_COLORS[`c${String(i + 1).padStart(2, "0")}_${COLOR_NAMES[i].toLowerCase()}`] = hex;
}

const LAYOUT = {
  colW: 360,
  pad: 20,
  gapX: 6,
  rowH: 300,
  headerH: 20,
  footerH: 70,
  rows: 4,
};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawCover(ctx, img, x, y, w, h) {
  const ir = img.width / img.height;
  const r = w / h;
  let sx, sy, sw, sh;
  if (ir > r) {
    sh = img.height;
    sw = sh * r;
    sx = (img.width - sw) / 2;
    sy = 0;
  } else {
    sw = img.width;
    sh = sw / r;
    sx = 0;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function isDarkColor(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
}

function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function rrPath(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function circ(ctx, x, y, r) {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function dotsPattern(color, r, gap) {
  return (ctx, w, h, u) => {
    ctx.fillStyle = color;
    const g = gap * u;
    for (let row = 0, y = g / 2; y < h + g; y += g, row++) {
      for (let x = row % 2 ? g : g / 2; x < w + g; x += g) {
        ctx.beginPath();
        ctx.arc(x, y, r * u, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };
}

function polkaPattern(colors, r, gap) {
  return (ctx, w, h, u) => {
    const g = gap * u;
    for (let row = 0, y = g / 2; y < h + g; y += g, row++) {
      for (let col = 0, x = row % 2 ? g : g / 2; x < w + g; x += g, col++) {
        ctx.fillStyle = colors[(row + col) % colors.length];
        ctx.beginPath();
        ctx.arc(x, y, r * u, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };
}

function stripesPattern(color, width, gap) {
  return (ctx, w, h, u) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width * u;
    const g = gap * u;
    for (let x = -h; x < w + h; x += g) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + h, h);
      ctx.stroke();
    }
    ctx.restore();
  };
}

function checkerPattern(color, size) {
  return (ctx, w, h, u) => {
    const s = size * u;
    ctx.fillStyle = color;
    for (let r = 0, y = 0; y < h; y += s, r++) {
      for (let c = 0, x = 0; x < w; x += s, c++) {
        if ((r + c) % 2 === 0) ctx.fillRect(x, y, s + 0.5, s + 0.5);
      }
    }
  };
}

function filmPattern(ctx, w, h, u) {
  ctx.fillStyle = "#f3f3ee";
  const hw = 10 * u;
  const hh = 14 * u;
  const g = 34 * u;
  for (let y = g / 2; y < h; y += g) {
    ctx.beginPath();
    rrPath(ctx, 5 * u, y, hw, hh, 3 * u);
    rrPath(ctx, w - 5 * u - hw, y, hw, hh, 3 * u);
    ctx.fill();
  }
}

function drawSticker(ctx, shape, x, y, s, color, rot, u, rng) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.lineJoin = "round";
  ctx.lineWidth = 5 * u;
  ctx.strokeStyle = "#ffffff";
  ctx.fillStyle = color;

  const outline = () => {
    ctx.shadowColor = "rgba(0,0,0,0.2)";
    ctx.shadowBlur = 4 * u;
    ctx.shadowOffsetY = 2 * u;
    ctx.stroke();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  };

  if (shape === "heart") {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.42);
    ctx.bezierCurveTo(-s * 0.62, -s * 0.02, -s * 0.5, -s * 0.52, 0, -s * 0.2);
    ctx.bezierCurveTo(s * 0.5, -s * 0.52, s * 0.62, -s * 0.02, 0, s * 0.42);
    ctx.closePath();
    outline();
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.beginPath();
    ctx.ellipse(-s * 0.24, -s * 0.18, s * 0.09, s * 0.05, -0.7, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === "star") {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? s * 0.22 : s * 0.52;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    outline();
    ctx.fill();
  } else if (shape === "sparkle") {
    const r = s * 0.55;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.quadraticCurveTo(0, 0, 0, r);
    ctx.quadraticCurveTo(0, 0, -r, 0);
    ctx.quadraticCurveTo(0, 0, 0, -r);
    ctx.closePath();
    outline();
    ctx.fill();
  } else if (shape === "flower") {
    const pr = s * 0.2;
    const dist = s * 0.27;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      circ(ctx, Math.cos(a) * dist, Math.sin(a) * dist, pr);
    }
    outline();
    ctx.fill();
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === "cloud") {
    ctx.beginPath();
    circ(ctx, -s * 0.24, s * 0.06, s * 0.2);
    circ(ctx, 0, -s * 0.1, s * 0.27);
    circ(ctx, s * 0.26, s * 0.05, s * 0.21);
    rrPath(ctx, -s * 0.44, s * 0.04, s * 0.9, s * 0.24, s * 0.12);
    outline();
    ctx.fill();
  } else if (shape === "smile") {
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.5, 0, Math.PI * 2);
    outline();
    ctx.fill();
    ctx.fillStyle = "#15151a";
    ctx.beginPath();
    ctx.arc(-s * 0.16, -s * 0.1, s * 0.06, 0, Math.PI * 2);
    ctx.arc(s * 0.16, -s * 0.1, s * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#15151a";
    ctx.lineWidth = s * 0.06;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, s * 0.02, s * 0.24, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (shape === "confetti") {
    if (rng() < 0.55) {
      ctx.fillRect(-s * 0.3, -s * 0.09, s * 0.6, s * 0.18);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/* ---------- designs ---------- */

const DESIGNS = {
  d_hearts: {
    label: "Hearts",
    base: "#ffe3ea",
    pattern: dotsPattern("rgba(255,255,255,0.8)", 4, 34),
    shapes: ["heart"],
    palette: ["#ff4d6d", "#ff7a93", "#ff2e63", "#ffa3b8"],
    density: 1,
  },
  d_stars: {
    label: "Stars",
    base: "#1b1f3b",
    pattern: dotsPattern("rgba(255,255,255,0.18)", 2, 30),
    shapes: ["star", "sparkle"],
    palette: ["#ffd23f", "#ffffff", "#ffe98a", "#ff9fd2"],
    density: 1,
  },
  d_polka: {
    label: "Polka",
    base: "#fff4e0",
    pattern: polkaPattern(["#ff7a93", "#7fd8c3", "#ffd23f", "#8ec5ff"], 7, 46),
    shapes: [],
    palette: [],
    density: 0,
  },
  d_stripes: {
    label: "Candy",
    base: "#ffffff",
    pattern: stripesPattern("#ffc7d6", 22, 56),
    shapes: ["heart", "star"],
    palette: ["#ff4d6d", "#ffd23f", "#4da3ff"],
    density: 0.7,
  },
  d_checker: {
    label: "Smiley",
    base: "#ffffff",
    pattern: checkerPattern("#c9f1e4", 40),
    shapes: ["smile"],
    palette: ["#ffd23f"],
    density: 0.6,
  },
  d_flowers: {
    label: "Flowers",
    base: "#e5f6dc",
    pattern: dotsPattern("rgba(255,255,255,0.6)", 3, 30),
    shapes: ["flower"],
    palette: ["#ff8fb1", "#ffffff", "#ffb86b", "#c9a7ff"],
    density: 1,
  },
  d_clouds: {
    label: "Clouds",
    base: "#bfe3ff",
    pattern: null,
    shapes: ["cloud"],
    palette: ["#ffffff"],
    density: 0.9,
    size: 1.45,
  },
  d_sparkles: {
    label: "Sparkle",
    base: "#e5d9ff",
    pattern: dotsPattern("rgba(255,255,255,0.55)", 3, 28),
    shapes: ["sparkle"],
    palette: ["#ffffff", "#ffd23f", "#ff9fd2"],
    density: 1.2,
  },
  d_film: {
    label: "Film",
    base: "#15151a",
    pattern: filmPattern,
    shapes: [],
    palette: [],
    density: 0,
  },
  d_rainbow: {
    label: "Rainbow",
    base: "#fef6e4",
    pattern: stripesPattern("#ffd23f", 18, 50),
    shapes: ["star", "heart", "sparkle"],
    palette: ["#ff4d6d", "#ffd23f", "#4da3ff", "#19c3a3", "#7b5cff"],
    density: 1.1,
  },
  d_bubbles: {
    label: "Bubbles",
    base: "#eaf7ff",
    pattern: dotsPattern("rgba(255,255,255,0.7)", 5, 40),
    shapes: ["cloud", "sparkle"],
    palette: ["#ffffff", "#cdeeff", "#9fd8ff"],
    density: 0.8,
  },
  d_confetti: {
    label: "Confetti",
    base: "#fffaf0",
    pattern: null,
    shapes: ["confetti"],
    palette: ["#ff4d6d", "#ffd23f", "#4da3ff", "#19c3a3", "#ff9fd2", "#7b5cff"],
    density: 2.4,
    size: 0.9,
  },
};

/* programmatically fill out the rest of the set to 50 modern designs,
   cycling through pattern types, shape sets and generated color stories */
const DESIGN_ADJ = [
  "Modern", "Pastel", "Neon", "Retro", "Dreamy", "Bold", "Soft", "Vivid", "Chic", "Breezy",
  "Cozy", "Mellow", "Electric", "Sunny", "Misty", "Golden", "Frosty", "Velvet", "Citrus", "Minimal",
  "Urban", "Pop", "Festival", "Lush", "Crisp", "Nordic", "Tropical", "Studio", "Pastel+", "Afterglow",
  "Dusk", "Daybreak", "Paper", "Clay", "Ink", "Glow", "Signal", "Prism", "Mono", "Twilight",
];
const DESIGN_NOUN = [
  "Bloom", "Pop", "Wave", "Glow", "Spark", "Drip", "Fizz", "Bliss", "Haze", "Dream",
  "Burst", "Trail", "Swirl", "Flux", "Glaze", "Pulse", "Drift", "Charm", "Flicker", "Luxe",
];
const DESIGN_PATTERNS = [
  (c) => dotsPattern(c, 3, 32),
  (c) => dotsPattern(c, 4, 44),
  (c) => stripesPattern(c, 16, 48),
  (c) => checkerPattern(c, 36),
  (colors) => polkaPattern(colors, 6, 42),
  () => null,
];
const DESIGN_SHAPE_SETS = [
  ["heart"],
  ["star", "sparkle"],
  ["flower"],
  ["cloud"],
  ["smile"],
  ["confetti"],
  ["sparkle"],
  ["heart", "star"],
];

const curatedCount = Object.keys(DESIGNS).length;
for (let i = 0; i < 50 - curatedCount; i++) {
  const hue = (i * 97.3) % 360;
  const base = hslToHex(hue, 55, 92);
  const vivid1 = hslToHex(hue, 75, 60);
  const vivid2 = hslToHex((hue + 150) % 360, 70, 62);
  const vivid3 = hslToHex((hue + 260) % 360, 65, 66);

  const patternIdx = i % DESIGN_PATTERNS.length;
  const patternMaker = DESIGN_PATTERNS[patternIdx];
  const pattern =
    patternIdx === 4
      ? patternMaker([vivid1, vivid2, vivid3, base])
      : patternMaker("rgba(255,255,255,0.6)");

  const shapes = DESIGN_SHAPE_SETS[i % DESIGN_SHAPE_SETS.length];
  const label = `${DESIGN_ADJ[i % DESIGN_ADJ.length]} ${DESIGN_NOUN[(i * 7) % DESIGN_NOUN.length]}`;

  DESIGNS[`d_gen_${String(i + 1).padStart(2, "0")}`] = {
    label,
    base,
    pattern,
    shapes,
    palette: [vivid1, vivid2, vivid3],
    density: 0.6 + (i % 5) * 0.2,
  };
}

/* sticker spots around the photos: gaps between rows + side margins */
function stripSpots(W, H, rng, mult) {
  const { rowH, pad, headerH } = LAYOUT;
  const spots = [];
  const gapYs = [headerH / 2];
  for (let r = 0; r < 3; r++) gapYs.push(headerH + pad + rowH + pad / 2 + r * (rowH + pad));
  gapYs.push(headerH + pad + 4 * rowH + 3 * pad + pad / 2);

  const perGap = Math.max(1, Math.round(3 * mult));
  gapYs.forEach((gy) => {
    for (let i = 0; i < perGap; i++) {
      spots.push({
        x: 30 + ((i + rng()) * (W - 60)) / perGap,
        y: gy + (rng() - 0.5) * 8,
      });
    }
  });

  const step = 190 / Math.max(0.6, mult);
  for (let y = 110; y < H - 110; y += step) {
    spots.push({ x: rng() < 0.5 ? 8 : W - 8, y: y + (rng() - 0.5) * 60 });
  }
  return spots;
}

function placeStickers(ctx, design, spots, rng, u, sizeMul = 1) {
  if (!design.shapes.length || !spots.length) return;
  const base = design.size || 1;
  spots.forEach((p) => {
    const shape = design.shapes[Math.floor(rng() * design.shapes.length)];
    const color = design.palette[Math.floor(rng() * design.palette.length)];
    const s = (26 + rng() * 18) * base * u * sizeMul;
    const rot = (rng() - 0.5) * 0.9;
    drawSticker(ctx, shape, p.x, p.y, s, color, rot, u, rng);
  });
}

/* ---------- swatch thumbnails ---------- */

const swatchCache = new Map();

export function makeSwatch(key, size = 96) {
  const design = DESIGNS[key];
  if (!design) return null;
  const ck = `${key}-${size}`;
  if (swatchCache.has(ck)) return swatchCache.get(ck);

  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const u = size / 140;
  ctx.fillStyle = design.base;
  ctx.fillRect(0, 0, size, size);
  if (design.pattern) design.pattern(ctx, size, size, u);

  const rng = mulberry32(hashStr(key));
  const n = Math.round(5 * design.density);
  const spots = [];
  for (let i = 0; i < n; i++) {
    spots.push({
      x: (((i + 0.5) / n) * 0.9 + 0.05) * size,
      y: ((i * 0.618 + 0.2) % 1) * size * 0.8 + size * 0.1,
    });
  }
  placeStickers(ctx, design, spots, rng, u, 1.15);

  const url = c.toDataURL("image/png");
  swatchCache.set(ck, url);
  return url;
}

export function getDesignLabel(key) {
  return DESIGNS[key]?.label || key;
}

/* ---------- main composer ---------- */

export async function composeStrip({
  shotsP1,
  shotsP2,
  background = "cream",
  customBgSrc = null,
  dateLabel,
  placeholders = false,
  scale = 1,
  single = false,
}) {
  const { colW, pad, gapX, rowH, headerH, footerH, rows } = LAYOUT;
  const W = single ? colW + pad * 2 : colW * 2 + pad * 2 + gapX;
  const H = headerH + rows * rowH + pad * (rows + 1) + footerH;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);

  const design = DESIGNS[background] || null;
  const baseColor = design ? design.base : BG_COLORS[background] || BG_COLORS.cream;
  const rng = mulberry32(hashStr(background));

  let customDrawn = false;
  if (customBgSrc) {
    try {
      const bgImg = await loadImage(customBgSrc);
      drawCover(ctx, bgImg, 0, 0, W, H);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(0, 0, W, H);
      customDrawn = true;
    } catch {}
  }
  if (!customDrawn) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, W, H);
    if (design?.pattern) design.pattern(ctx, W, H, 1);
  }

  const isDark = isDarkColor(baseColor);
  const p1 = shotsP1 || [];
  const p2 = shotsP2 || [];

  const drawCell = async (src, x, y) => {
    if (src) {
      const img = await loadImage(src);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, colW, rowH);
      ctx.clip();
      drawCover(ctx, img, x, y, colW, rowH);
      ctx.restore();
    } else if (placeholders) {
      ctx.fillStyle = isDark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.65)";
      ctx.fillRect(x, y, colW, rowH);
    }
  };

  for (let r = 0; r < rows; r++) {
    const y = headerH + pad + r * (rowH + pad);
    await drawCell(p1[r], pad, y);
    if (!single) await drawCell(p2[r], pad + colW + gapX, y);
  }

  if (design && !customDrawn) {
    const spots = stripSpots(W, H, rng, design.density || 1);
    placeStickers(ctx, design, spots, rng, 1);

    ctx.fillStyle = rgba(design.base, 0.92);
    ctx.beginPath();
    rrPath(ctx, pad, H - 64, W - pad * 2, 50, 14);
    ctx.fill();
  }

  ctx.fillStyle = isDark ? "#ffffff" : "#15151a";
  ctx.font = "600 18px Poppins, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(dateLabel || "", pad + (design ? 16 : 0), H - 32);
  ctx.textAlign = "right";
  ctx.font = "700 24px Caveat, cursive";
  ctx.fillStyle = "#ff4d6d";
  ctx.fillText("Snaplet", W - pad - (design ? 16 : 0), H - 30);

  return canvas.toDataURL("image/jpeg", 0.92);
}

export const BG_PRESETS = Object.keys(BG_COLORS);
export const DESIGN_PRESETS = Object.keys(DESIGNS);
export { BG_COLORS };