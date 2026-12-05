import cryImg from "../assets/cry.png";
import bunnyImg from "../assets/bunny.png";
import hearteyeImg from "../assets/hearteye.png";
import mustacheImg from "../assets/mustache.png";
import bitglassImg from "../assets/bitglass.png";
import heartcrownImg from "../assets/heartcrown.png";
import blushImg from "../assets/blush.png";

export const FILTERS = [
  { id: "none", label: "None", emoji: "🚫" },
  { id: "cry", label: "Cry", icon: cryImg },
  { id: "bunny", label: "Bunny", icon: bunnyImg },
  { id: "hearteye", label: "Heart Eyes", icon: hearteyeImg },
  { id: "mustache", label: "Mustache", icon: mustacheImg },
  { id: "bitglass", label: "Bit Glasses", icon: bitglassImg },
  { id: "heartcrown", label: "Heart Crown", icon: heartcrownImg },
  { id: "blush", label: "Blush", icon: blushImg },
];

// anchor: "eyes" | "forehead" | "mouth"
// widthRatio / offsetX / offsetY are fractions of face width
const FILTER_CONFIG = {
  cry: { src: cryImg, anchor: "eyes", widthRatio: 1.35, offsetX: 0, offsetY: 0.45 },
  bunny: { src: bunnyImg, anchor: "forehead", widthRatio: 1.1, offsetX: 0, offsetY: -0.45 },
  hearteye: { src: hearteyeImg, anchor: "eyes", widthRatio: 0.9, offsetX: 0, offsetY: 0 },
  mustache: { src: mustacheImg, anchor: "mouth", widthRatio: 0.55, offsetX: 0, offsetY: -0.03 },
  bitglass: { src: bitglassImg, anchor: "eyes", widthRatio: 1.0, offsetX: 0, offsetY: 0.02 },
  heartcrown: { src: heartcrownImg, anchor: "forehead", widthRatio: 1.0, offsetX: 0, offsetY: -0.25 },
  blush: { src: blushImg, anchor: "eyes", widthRatio: 0.95, offsetX: 0, offsetY: 0.22 },
};

const images = {};
Object.entries(FILTER_CONFIG).forEach(([id, cfg]) => {
  const img = new Image();
  img.src = cfg.src;
  images[id] = img;
});

const WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

let landmarkerPromise = null;

export function getFaceLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import(
        "@mediapipe/tasks-vision"
      );
      const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
      return FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
        runningMode: "VIDEO",
        numFaces: 1,
      });
    })().catch((err) => {
      landmarkerPromise = null;
      throw err;
    });
  }
  return landmarkerPromise;
}

export async function detectFaceLandmarks(video) {
  if (!video || !video.videoWidth) return null;
  try {
    const landmarker = await getFaceLandmarker();
    const result = landmarker.detectForVideo(video, performance.now());
    return result?.faceLandmarks?.[0] || null;
  } catch {
    return null;
  }
}

export function coverCrop(videoW, videoH, w, h) {
  const vr = videoW / videoH;
  const r = w / h;
  let sx, sy, sw, sh;
  if (vr > r) {
    sh = videoH;
    sw = sh * r;
    sx = (videoW - sw) / 2;
    sy = 0;
  } else {
    sw = videoW;
    sh = sw / r;
    sx = 0;
    sy = (videoH - sh) / 2;
  }
  return { sx, sy, sw, sh };
}

function mapPt(lm, videoW, videoH, crop, w, h) {
  const { sx, sy, sw, sh } = crop;
  return {
    x: ((lm.x * videoW - sx) * w) / sw,
    y: ((lm.y * videoH - sy) * h) / sh,
  };
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function drawFaceFilter(ctx, landmarks, filterId, videoW, videoH, w, h) {
  if (!landmarks || filterId === "none") return;
  const cfg = FILTER_CONFIG[filterId];
  const img = images[filterId];
  if (!cfg || !img || !img.complete || !img.naturalWidth) return;

  const crop = coverCrop(videoW, videoH, w, h);
  const P = (i) => mapPt(landmarks[i], videoW, videoH, crop, w, h);

  const leftEyeCenter = {
    x: (P(33).x + P(133).x) / 2,
    y: (P(33).y + P(133).y) / 2,
  };
  const rightEyeCenter = {
    x: (P(362).x + P(263).x) / 2,
    y: (P(362).y + P(263).y) / 2,
  };
  const faceW = dist(P(234), P(454));
  const angle = Math.atan2(
    rightEyeCenter.y - leftEyeCenter.y,
    rightEyeCenter.x - leftEyeCenter.x
  );

  let cx, cy;
  if (cfg.anchor === "forehead") {
    const f = P(10);
    cx = f.x;
    cy = f.y;
  } else if (cfg.anchor === "mouth") {
    const n = P(2);
    const l = P(0);
    cx = (n.x + l.x) / 2;
    cy = (n.y + l.y) / 2;
  } else {
    cx = (leftEyeCenter.x + rightEyeCenter.x) / 2;
    cy = (leftEyeCenter.y + rightEyeCenter.y) / 2;
  }

  const iw = faceW * cfg.widthRatio;
  const ih = iw * (img.naturalHeight / img.naturalWidth);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.translate(faceW * cfg.offsetX, faceW * cfg.offsetY);
  ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
  ctx.restore();
}