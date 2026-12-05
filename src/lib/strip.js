const BG_COLORS = {
  cream: "#f3f3ee",
  pink: "#ffd6e0",
  mint: "#d7f5ec",
  sun: "#fff2c7",
  night: "#1d1d24",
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

export async function composeStrip({
  shotsP1,
  shotsP2,
  background = "cream",
  customBgSrc = null,
  dateLabel,
}) {
  const colW = 360;
  const pad = 20;
  const gapX = 6;
  const rowH = 300;
  const headerH = 20;
  const footerH = 70;
  const rows = 4;

  const canvas = document.createElement("canvas");
  canvas.width = colW * 2 + pad * 2 + gapX;
  canvas.height = headerH + rows * rowH + pad * (rows + 1) + footerH;
  const ctx = canvas.getContext("2d");

  if (customBgSrc) {
    try {
      const bgImg = await loadImage(customBgSrc);
      drawCover(ctx, bgImg, 0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } catch {
      ctx.fillStyle = BG_COLORS[background] || BG_COLORS.cream;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  } else {
    ctx.fillStyle = BG_COLORS[background] || BG_COLORS.cream;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const isDark = background === "night";

  const p1 = shotsP1 || [];
  const p2 = shotsP2 || [];

  for (let r = 0; r < rows; r++) {
    const y = headerH + pad + r * (rowH + pad);
    const x1 = pad;
    const x2 = pad + colW + gapX;

    ctx.save();
    ctx.strokeStyle = isDark ? "#444" : "#15151a";
    ctx.lineWidth = 2;

    if (p1[r]) {
      const img = await loadImage(p1[r]);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x1, y, colW, rowH);
      ctx.clip();
      drawCover(ctx, img, x1, y, colW, rowH);
      ctx.restore();
    }
    ctx.strokeRect(x1, y, colW, rowH);

    if (p2[r]) {
      const img = await loadImage(p2[r]);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x2, y, colW, rowH);
      ctx.clip();
      drawCover(ctx, img, x2, y, colW, rowH);
      ctx.restore();
    }
    ctx.strokeRect(x2, y, colW, rowH);
    ctx.restore();
  }

  ctx.fillStyle = isDark ? "#fff" : "#15151a";
  ctx.font = "600 18px Poppins, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(dateLabel || "", pad, canvas.height - 26);
  ctx.textAlign = "right";
  ctx.font = "700 24px Caveat, cursive";
  ctx.fillStyle = "#ff4d6d";
  ctx.fillText("Snaplet", canvas.width - pad, canvas.height - 24);

  return canvas.toDataURL("image/jpeg", 0.92);
}

export const BG_PRESETS = Object.keys(BG_COLORS);
export { BG_COLORS };