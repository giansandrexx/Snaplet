import { useEffect, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import StepHeader from "../components/StepHeader.jsx";
import {
  composeStrip,
  BG_PRESETS,
  BG_COLORS,
  DESIGN_PRESETS,
  makeSwatch,
  getDesignLabel,
} from "../lib/strip.js";
import { FILTERS, detectFaceLandmarks, drawFaceFilter } from "../lib/faceFilters.js";

const ROUNDS = 4;
const COUNTDOWN_SECONDS = 3;
const PRINT_MS = 4200;
const STRIP = (() => {
  const colW = 360, pad = 20, gapX = 6, rowH = 300, headerH = 20, footerH = 70, rows = 4;
  return {
    colW, pad, gapX, rowH, headerH,
    W: colW + pad * 2,
    H: headerH + rows * rowH + pad * (rows + 1) + footerH,
  };
})();

export default function Solo() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState("style");
  const [background, setBackground] = useState("cream");
  const [shots, setShots] = useState([]);
  const [stylePreview, setStylePreview] = useState(null);
  const [captureBg, setCaptureBg] = useState(null);
  const [finalStrip, setFinalStrip] = useState(null);
  const [printed, setPrinted] = useState(false);

  const [countdown, setCountdown] = useState(null);
  const [capturing, setCapturing] = useState(false);
  const [camError, setCamError] = useState(false);
  const [flash, setFlash] = useState(false);
  const [activeFilter, setActiveFilter] = useState("none");

  const overlayCanvasRef = useRef(null);
  const faceLandmarksRef = useRef(null);
  const filterLoopRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const finalBlobRef = useRef(null);
  const finalUrlRef = useRef(null);

  const videoRef = useRef(null);
  const attachVideo = useCallback((node) => {
    videoRef.current = node;
    if (node && streamRef.current) {
      node.srcObject = streamRef.current;
      node.play().catch(() => {});
    }
  }, []);

  const myShots = shots.length;
  const isLive = phase === "capture" && myShots < ROUNDS;

  function cellBgStyle(key) {
    if (!key) return undefined;
    if (BG_COLORS[key]) return { background: BG_COLORS[key] };
    const url = makeSwatch(key, 300);
    return url ? { backgroundImage: `url(${url})`, backgroundSize: "cover" } : undefined;
  }

  useEffect(() => {
    if (phase !== "style") {
      setStylePreview(null);
      return;
    }
    let cancelled = false;
    composeStrip({
      shotsP1: [],
      single: true,
      background,
      dateLabel: new Date().toLocaleDateString("en-GB"),
      placeholders: true,
      scale: 0.6,
    }).then((url) => {
      if (!cancelled) setStylePreview(url);
    });
    return () => {
      cancelled = true;
    };
  }, [phase, background]);

  useEffect(() => {
    if (phase !== "capture") {
      setCaptureBg(null);
      return;
    }
    let cancelled = false;
    composeStrip({
      shotsP1: shots,
      single: true,
      background,
      dateLabel: new Date().toLocaleDateString("en-GB"),
      placeholders: true,
      scale: 0.7,
    }).then((url) => {
      if (!cancelled) setCaptureBg(url);
    });
    return () => {
      cancelled = true;
    };
  }, [phase, background, shots.length]);

  useEffect(() => {
    if (!isLive) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      return;
    }
    let active = true;
    setCamError(false);
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no-camera-api");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      } catch {
        if (active) setCamError(true);
      }
    })();
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [isLive]);

  useEffect(() => {
    if (!isLive || activeFilter === "none") {
      faceLandmarksRef.current = null;
      const ctx = overlayCanvasRef.current?.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      return;
    }
    let cancelled = false;

    async function tick() {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = overlayCanvasRef.current;
      if (video && video.videoWidth && canvas) {
        const landmarks = await detectFaceLandmarks(video);
        if (cancelled) return;
        faceLandmarksRef.current = landmarks;
        const ctx = canvas.getContext("2d");
        canvas.width = 480;
        canvas.height = 400;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (landmarks) {
          drawFaceFilter(ctx, landmarks, activeFilter, video.videoWidth, video.videoHeight, canvas.width, canvas.height);
        }
      }
      filterLoopRef.current = requestAnimationFrame(tick);
    }
    filterLoopRef.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (filterLoopRef.current) cancelAnimationFrame(filterLoopRef.current);
    };
  }, [isLive, activeFilter]);

  const takeSnapshot = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth || !video.videoHeight) return null;
    const w = 480;
    const h = 400;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const vr = video.videoWidth / video.videoHeight;
    const r = w / h;
    let sx, sy, sw, sh;
    if (vr > r) {
      sh = video.videoHeight;
      sw = sh * r;
      sx = (video.videoWidth - sw) / 2;
      sy = 0;
    } else {
      sw = video.videoWidth;
      sh = sw / r;
      sx = 0;
      sy = (video.videoHeight - sh) / 2;
    }
    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
    if (activeFilter !== "none" && faceLandmarksRef.current) {
      drawFaceFilter(ctx, faceLandmarksRef.current, activeFilter, video.videoWidth, video.videoHeight, w, h);
    }
    ctx.restore();
    return canvas.toDataURL("image/jpeg", 0.6);
  }, [activeFilter]);

  function startCapture() {
    if (capturing || countdown != null) return;
    setCapturing(true);
    let n = COUNTDOWN_SECONDS;
    setCountdown(n);
    const iv = setInterval(() => {
      n -= 1;
      if (n <= 0) {
        clearInterval(iv);
        setCountdown(null);
        const dataUrl = takeSnapshot();
        setFlash(true);
        setTimeout(() => setFlash(false), 250);
        if (dataUrl) setShots((prev) => [...prev, dataUrl]);
        setCapturing(false);
      } else {
        setCountdown(n);
      }
    }, 1000);
  }

  useEffect(() => {
    if (phase === "capture" && shots.length >= ROUNDS) setPhase("done");
  }, [shots.length, phase]);

  async function buildFinalStrip() {
    const dataUrl = await composeStrip({
      shotsP1: shots,
      single: true,
      background,
      dateLabel: new Date().toLocaleDateString("en-GB"),
    });
    const blob = await (await fetch(dataUrl)).blob();
    finalBlobRef.current = blob;

    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
    } catch {}

    if (finalUrlRef.current) URL.revokeObjectURL(finalUrlRef.current);
    finalUrlRef.current = url;
    setFinalStrip(url);
  }

  useEffect(() => {
    if (phase === "done") {
      buildFinalStrip();
    } else {
      setFinalStrip(null);
      setPrinted(false);
      finalBlobRef.current = null;
      if (finalUrlRef.current) {
        URL.revokeObjectURL(finalUrlRef.current);
        finalUrlRef.current = null;
      }
    }
  }, [phase]);

  useEffect(() => {
    if (!finalStrip) return;
    const t = setTimeout(() => setPrinted(true), PRINT_MS + 1000);
    return () => clearTimeout(t);
  }, [finalStrip]);

  function goToCapture() {
    setShots([]);
    setPhase("capture");
  }

  function retakeStrip() {
    setFinalStrip(null);
    setPrinted(false);
    finalBlobRef.current = null;
    goToCapture();
  }

  async function downloadStrip() {
    if (!finalStrip || !finalBlobRef.current) return;
    const blob = finalBlobRef.current;
    const fileName = `snaplet-solo-${Date.now()}.jpg`;
    const file = new File([blob], fileName, { type: "image/jpeg" });

    const isTouch = window.matchMedia("(pointer: coarse)").matches;
    if (isTouch && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Snaplet" });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleBack() {
    if (phase === "style") navigate("/");
    else setPhase("style");
  }

  const stepIndex = phase === "style" ? 1 : 2;

  return (
    <div className="app-shell">
      <StepHeader step={stepIndex} onBack={handleBack} />

      {phase === "style" && (
        <div>
          <div className="hero">
            <h1>
              Pick the <span className="accent">look</span> of your strip
            </h1>
            <p>Choose a background for your strip.</p>
          </div>
          {stylePreview && (
            <img
              src={stylePreview}
              alt="Strip preview"
              className="strip-preview"
              style={{ display: "block", margin: "0 auto 20px" }}
            />
          )}

          <div className="card style-card" style={{ maxWidth: 720, margin: "0 auto" }}>
            <p style={{ marginBottom: 10, fontWeight: 600 }}>Colors</p>
            <div className="swatches">
              {BG_PRESETS.map((key) => (
                <div
                  key={key}
                  className={`swatch ${background === key ? "selected" : ""}`}
                  style={{ background: BG_COLORS[key] }}
                  onClick={() => setBackground(key)}
                />
              ))}
            </div>

            <p style={{ margin: "16px 0 10px", fontWeight: 600 }}>Designs</p>
            <div className="swatches">
              {DESIGN_PRESETS.map((key) => (
                <div
                  key={key}
                  className={`swatch design-swatch ${background === key ? "selected" : ""}`}
                  title={getDesignLabel(key)}
                  style={{
                    backgroundImage: `url(${makeSwatch(key)})`,
                    backgroundSize: "cover",
                  }}
                  onClick={() => setBackground(key)}
                />
              ))}
            </div>

            <div className="style-action">
              <button className="btn primary" onClick={goToCapture}>
                Snaplet
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === "capture" && (
        <div>
          <div className="hero">
            <h1>
              Strike a <span className="accent">pose!</span>
            </h1>
          </div>

          <div className="capture-area">
            <div
              className="mini-strip"
              style={{
                width: "clamp(150px, 52vw, 260px)",
                aspectRatio: `${STRIP.W} / ${STRIP.H}`,
                ...(captureBg
                  ? { backgroundImage: `url(${captureBg})`, backgroundSize: "100% 100%" }
                  : cellBgStyle(background)),
              }}
            >
              {isLive && (
                <div
                  className="mini-cell live"
                  style={{
                    left: `${(STRIP.pad / STRIP.W) * 100}%`,
                    top: `${((STRIP.headerH + STRIP.pad + myShots * (STRIP.rowH + STRIP.pad)) / STRIP.H) * 100}%`,
                    width: `${(STRIP.colW / STRIP.W) * 100}%`,
                    height: `${(STRIP.rowH / STRIP.H) * 100}%`,
                  }}
                >
                  <video ref={attachVideo} autoPlay playsInline muted />
                  <canvas ref={overlayCanvasRef} className="filter-canvas" />
                  {camError && <div className="camera-msg small">Camera blocked</div>}
                  {countdown && <div className="countdown-overlay">{countdown}</div>}
                  {flash && <div className="flash-overlay" />}
                </div>
              )}
            </div>

            <div className="capture-side">
              <div className="card filter-card">
                <p className="filter-card-title">Filters</p>
                <div className="filter-picker">
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`filter-chip ${activeFilter === f.id ? "selected" : ""}`}
                      title={f.label}
                      onClick={() => setActiveFilter(f.id)}
                    >
                      {f.icon ? <img src={f.icon} alt={f.label} /> : f.emoji}
                    </button>
                  ))}
                </div>
              </div>
              <button
                className="btn snap-btn"
                disabled={capturing || countdown != null}
                onClick={startCapture}
              >
                <i className="fi fi-sr-camera" />
                Snap
              </button>
            </div>
          </div>

          <canvas ref={canvasRef} style={{ display: "none" }} />
        </div>
      )}

      {phase === "done" && (
        <div className="hero">
          <h1>
            {printed ? (
              <>
                All done! <span className="accent">Looking good.</span>
              </>
            ) : (
              <>
                Printing your <span className="accent">strip...</span>
              </>
            )}
          </h1>
          <p>{printed ? "Download your strip." : "Hang tight, it's coming out."}</p>

          <div className="printer-stage mt">
            <div className={`printer ${printed ? "" : "printing"}`}>
              <div className="printer-top">
                <span className="printer-brand">Snaplet</span>
                <img src="/snaplet.png" alt="Snaplet" className="printer-logo" />
              </div>
              <div className="printer-lip">
                <div className="printer-slot" />
              </div>
            </div>

            <div className={`strip-viewport ${printed ? "printed" : ""}`}>
              {finalStrip && (
                <img
                  src={finalStrip}
                  alt="Your photo strip"
                  className={`strip-print ${printed ? "dropped" : ""}`}
                  onAnimationEnd={(e) => {
                    if (e.animationName === "feedOut") setPrinted(true);
                  }}
                />
              )}
            </div>

            <div className={`print-actions ${printed ? "show" : ""}`}>
              <div className="row download-row">
                <button className="btn download-btn" onClick={downloadStrip}>
                  <i className="fi fi-sr-down-to-line" /> Download
                </button>
                <button className="btn download-btn" onClick={retakeStrip}>
                  <i className="fi fi-br-rotate-right" /> Retake
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}