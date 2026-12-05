import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  doc,
  onSnapshot,
  updateDoc,
  setDoc,
  arrayUnion,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase.js";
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
const STRIP = (() => {
  const colW = 360, pad = 20, gapX = 6, rowH = 300, headerH = 20, footerH = 70, rows = 4;
  return {
    colW, pad, gapX, rowH, headerH,
    W: colW * 2 + pad * 2 + gapX,
    H: headerH + rows * rowH + pad * (rows + 1) + footerH,
  };
})();
const COUNTDOWN_SECONDS = 3;
const MIN_JOINING_MS = 6000;
const PRINT_MS = 4200;
const HEARTBEAT_MS = 5000;
const DISCONNECT_MS = 20000;

export default function Room() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const [notice, setNotice] = useState(null);
  const [otherOnline, setOtherOnline] = useState(true);
  const [myRole, setMyRole] = useState(() => localStorage.getItem(`ldr-pb-role-${roomId}`));
  const otherRole = myRole === "p1" ? "p2" : "p1";

  const [room, setRoom] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [myName, setMyName] = useState("");
  const [finalStrip, setFinalStrip] = useState(null);
  const [printed, setPrinted] = useState(false);

  const [stylePreview, setStylePreview] = useState(null);
  const [captureBg, setCaptureBg] = useState(null);

  const [countdown, setCountdown] = useState(null);
  const [capturing, setCapturing] = useState(false);
  const [camError, setCamError] = useState(false);
  const [flash, setFlash] = useState(false);
  const [activeFilter, setActiveFilter] = useState("none");
  const overlayCanvasRef = useRef(null);
  const faceLandmarksRef = useRef(null);
  const filterLoopRef = useRef(null);

  const videoRef = useRef(null);
  const attachVideo = useCallback((node) => {
    videoRef.current = node;
    if (node && streamRef.current) {
      node.srcObject = streamRef.current;
      node.play().catch(() => {});
    }
  }, []);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const nameInitRef = useRef(false);
  const finalBlobRef = useRef(null);
  const finalUrlRef = useRef(null);
  const leavingRef = useRef(false);
  const noticeTimerRef = useRef(null);
  const otherSeenRef = useRef({ value: null, at: 0 });
  const otherEverHereRef = useRef(false);
  const prevLeftRef = useRef(false);
  const roomRef = doc(db, "rooms", roomId);
  const presenceRef = doc(db, "rooms", roomId, "presence", "status");

  useEffect(() => {
    if (myRole) return;
    const start = Date.now();
    const unsub = onSnapshot(roomRef, async (snap) => {
      unsub();
      if (!snap.exists()) {
        setNotFound(true);
        return;
      }
      const data = snap.data();
      if (data.closed) {
        setNotFound(true);
        return;
      }
      if (!data.joined?.p2) {
        await updateDoc(roomRef, { "joined.p2": true });
      }
      localStorage.setItem(`ldr-pb-role-${roomId}`, "p2");

      const remaining = Math.max(0, MIN_JOINING_MS - (Date.now() - start));
      await new Promise((res) => setTimeout(res, remaining));
      setMyRole("p2");
    });
  }, [roomId]);

  useEffect(() => {
    if (!myRole) return;
    updateDoc(roomRef, { [`joined.${myRole}`]: true }).catch(() => {});
  }, [myRole, roomId]);

  useEffect(() => {
    if (!myRole) return;
    const unsub = onSnapshot(roomRef, (snap) => {
      if (!snap.exists()) {
        setNotFound(true);
        return;
      }
      setRoom(snap.data());
    });
    return unsub;
  }, [roomId, myRole]);

  useEffect(() => {
    if (!room || nameInitRef.current) return;
    nameInitRef.current = true;
    setMyName(room.names?.[myRole] || "");
  }, [room]);

  function showNotice(text, icon = "fi-sr-check-circle", ms = 2200, warn = false) {
    clearTimeout(noticeTimerRef.current);
    setNotice({ text, icon, warn });
    noticeTimerRef.current = setTimeout(() => setNotice(null), ms);
  }

  const hasRoom = !!room;

  useEffect(() => {
    if (!myRole || !hasRoom || notFound) return;
    const beat = () =>
      setDoc(presenceRef, { [myRole]: serverTimestamp() }, { merge: true }).catch(() => {});
    beat();
    const iv = setInterval(beat, HEARTBEAT_MS);
    const onVis = () => {
      if (document.visibilityState === "visible") beat();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [myRole, hasRoom, notFound, roomId]);

  useEffect(() => {
    if (!myRole) return;
    const unsub = onSnapshot(
      presenceRef,
      (snap) => {
        const ms = snap.data()?.[otherRole]?.toMillis?.();
        if (ms == null) return;
        if (ms !== otherSeenRef.current.value) {
          otherSeenRef.current = { value: ms, at: Date.now() };
        }
      },
      () => {}
    );
    return unsub;
  }, [myRole, roomId]);

  useEffect(() => {
    if (!myRole || !hasRoom) return;
    const iv = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const seen = otherSeenRef.current;
      if (seen.value == null) return;
      setOtherOnline(Date.now() - seen.at <= DISCONNECT_MS);
    }, 2000);
    const onVis = () => {
      if (document.visibilityState === "visible") otherSeenRef.current.at = Date.now();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [myRole, hasRoom]);

  useEffect(() => {
    if (!room || !myRole || leavingRef.current) return;
    if (room.joined?.[otherRole]) otherEverHereRef.current = true;

    if (myRole === "p1" && room.closed) {
      setNotFound(true);
      return;
    }

    const explicitLeft = otherEverHereRef.current && room.joined?.[otherRole] === false;
    const left = explicitLeft || !otherOnline || (myRole === "p2" && !!room.closed);

    if (left && !prevLeftRef.current) {
      prevLeftRef.current = true;
      if (myRole === "p1") {
        showNotice(`${room.names?.p2 || "Partner"} Disconnected`, "fi-sr-info", 3500, true);
      } else {
        leavingRef.current = true;
        showNotice("The host left the room", "fi-sr-info", 2200, true);
        if (!room.closed) updateDoc(roomRef, { closed: true }).catch(() => {});
        setTimeout(() => navigate("/", { replace: true }), 2200);
      }
    } else if (!left) {
      prevLeftRef.current = false;
    }
  }, [room?.joined?.p1, room?.joined?.p2, room?.closed, otherOnline, myRole]);

  useEffect(() => {
    const onPop = () => leaveRoom();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [myRole]);

  const p1Shots = room?.shots?.p1?.length || 0;
  const p2Shots = room?.shots?.p2?.length || 0;
  const p1Done = p1Shots >= ROUNDS;
  const p2Done = p2Shots >= ROUNDS;
  const activeRole = !p1Done ? "p1" : !p2Done ? "p2" : null;
  const amIActive = room?.phase === "capture" && myRole === activeRole;

  const myShots = room?.shots?.[myRole]?.length || 0;

  function cellBgStyle(key) {
    if (!key) return undefined;
    if (BG_COLORS[key]) return { background: BG_COLORS[key] };
    const url = makeSwatch(key, 300);
    return url ? { backgroundImage: `url(${url})`, backgroundSize: "cover" } : undefined;
  }

  useEffect(() => {
    if (!amIActive) {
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
  }, [amIActive]);

  useEffect(() => {
    if (!amIActive || activeFilter === "none") {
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
  }, [amIActive, activeFilter]);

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
        if (dataUrl) {
          updateDoc(roomRef, { [`shots.${myRole}`]: arrayUnion(dataUrl) }).catch(() => {});
        }
        setCapturing(false);
      } else {
        setCountdown(n);
      }
    }, 1000);
  }

  useEffect(() => {
    if (myRole !== "p1" || room?.phase !== "capture") return;
    if (p1Shots >= ROUNDS && p2Shots >= ROUNDS) {
      updateDoc(roomRef, { phase: "done" }).catch(() => {});
    }
  }, [p1Shots, p2Shots, room?.phase, myRole]);

  async function buildFinalStrip() {
    const dataUrl = await composeStrip({
      shotsP1: room.shots?.p1,
      shotsP2: room.shots?.p2,
      background: room.background,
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
    if (room?.phase === "done") {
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
  }, [room?.phase]);

  useEffect(() => {
    if (!finalStrip) return;
    const t = setTimeout(() => setPrinted(true), PRINT_MS + 1000);
    return () => clearTimeout(t);
  }, [finalStrip]);

  useEffect(() => {
    if (room?.phase !== "style") {
      setStylePreview(null);
      return;
    }
    let cancelled = false;
    composeStrip({
      shotsP1: [],
      shotsP2: [],
      background: room.background,
      dateLabel: new Date().toLocaleDateString("en-GB"),
      placeholders: true,
      scale: 0.6,
    }).then((url) => {
      if (!cancelled) setStylePreview(url);
    });
    return () => {
      cancelled = true;
    };
  }, [room?.phase, room?.background]);

  const captureKey = `${room?.background}|${room?.shots?.p1?.length || 0}|${room?.shots?.p2?.length || 0}`;
  useEffect(() => {
    if (room?.phase !== "capture") {
      setCaptureBg(null);
      return;
    }
    let cancelled = false;
    composeStrip({
      shotsP1: room.shots?.p1,
      shotsP2: room.shots?.p2,
      background: room.background,
      dateLabel: new Date().toLocaleDateString("en-GB"),
      placeholders: true,
      scale: 0.7,
    }).then((url) => {
      if (!cancelled) setCaptureBg(url);
    });
    return () => {
      cancelled = true;
    };
  }, [room?.phase, captureKey]);

  function saveName() {
    updateDoc(roomRef, { [`names.${myRole}`]: myName }).catch(() => {});
  }

  function copyLink() {
    navigator.clipboard?.writeText(window.location.href);
    showNotice("Link copied!");
  }

  function goToStyle() {
    updateDoc(roomRef, { phase: "style" }).catch(() => {});
  }

  function goToCapture() {
    updateDoc(roomRef, {
      phase: "capture",
      shots: { p1: [], p2: [] },
    }).catch(() => {});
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
    const fileName = `snaplet-${roomId}.jpg`;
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

  function leaveRoom() {
    if (leavingRef.current) return;
    leavingRef.current = true;
    if (!myRole) return;
    const patch = { [`joined.${myRole}`]: false };
    if (myRole === "p1") patch.closed = true;
    updateDoc(roomRef, patch).catch(() => {});
  }

  function handleBack() {
    leaveRoom();
    navigate("/");
  }

  if (notFound) {
    return (
      <div className="app-shell">
        <div className="logo-row">
          <span className="logo-name">Snaplet</span>
        </div>
        <div className="creating-screen">
          <div className="icon-sq creating-icon" style={{ background: "var(--yellow)" }}>
            <i className="fi fi-ss-issue-loupe"></i>
          </div>
          <h1 className="creating-title">
            Room <span className="accent">not found</span>
          </h1>
          <p className="creating-sub">Make sure the link or code is correct.</p>
          <button className="btn home-btn" onClick={() => navigate("/")}>
            <i className="fi fi-sr-house-chimney" /> Back to Home
          </button>
        </div>
      </div>
    );
  }

  if (!myRole) {
    return (
      <div className="app-shell">
        <div className="logo-row">
          <span className="logo-name">Snaplet</span>
        </div>
        <div className="creating-screen">
          <div className="icon-sq creating-icon" style={{ background: "var(--teal)" }}>
            <i className="fi fi-sr-users" />
          </div>
          <h1 className="creating-title">
            Joining the <span className="accent">room</span>
          </h1>
          <p className="creating-sub">Connecting you to your partner, just a sec...</p>
          <div className="jiggle-dots">
            <span></span>
            <span></span>
            <span></span>
          </div>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="app-shell">
        <div className="hero">
          <h1>Loading...</h1>
        </div>
      </div>
    );
  }

  const bothJoined = room.joined?.p1 && room.joined?.p2;
  const stepIndex = room.phase === "lobby" ? 0 : room.phase === "style" ? 1 : 2;

  return (
    <div className="app-shell">
      <StepHeader step={stepIndex} onBack={handleBack} />

      {room.phase === "lobby" && (
        <div className="hero">
          <h1>
            {bothJoined ? (
              <>
                You're both <span className="accent">here!</span>
              </>
            ) : (
              <>
                Waiting for your <span className="accent">partner</span>
              </>
            )}
          </h1>
          <p>{bothJoined ? "Ready to pick your style together" : "Share this link they just need to click it to join"}</p>

          <div className="card center-col mt" style={{ maxWidth: 440, margin: "24px auto" }}>
            <div className="room-code-display">{roomId}</div>

            <div className="connect-row">
              <div className="connect-node">
                <div className="connect-avatar joined">
                  <i className="fi fi-ss-check-circle" />
                </div>
                <span className="connect-label">{room.names?.[myRole] || "You"}</span>
              </div>

              <div className={`connect-line ${bothJoined ? "active" : ""}`} />

              <div className="connect-node">
                <div className={`connect-avatar ${bothJoined ? "joined" : "pending"}`}>
                  {bothJoined ? <i className="fi fi-ss-check-circle" /> : <span className="connect-pulse" />}
                </div>
                <span className="connect-label">
                  {bothJoined ? room.names?.[otherRole] || "Partner" : "Partner"}
                </span>
              </div>
            </div>

            <input
              className="name-input lobby-name"
              placeholder="Enter your name"
              maxLength={14}
              value={myName}
              onChange={(e) => setMyName(e.target.value)}
              onBlur={saveName}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            />

            <p className="muted" style={{ margin: 0 }}>
              {bothJoined ? "You're both in. Ready when you are." : "Waiting for your partner to join..."}
            </p>

            {myRole === "p2" && bothJoined && (
              <div className="host-notice">
                <i className="fi fi-sr-users" />
                <span>
                  <b>{room.names?.p1 || "The host"}</b> is the host. They control when to
                  continue, pick the background, and go first when taking photos.
                </span>
              </div>
            )}

            <div className="row">
              <button className="btn" onClick={copyLink}>
                <i className="fi fi-sr-link" /> Copy Link
              </button>

              {myRole === "p1" && (
                <button className="btn primary" disabled={!bothJoined} onClick={goToStyle}>
                  Next
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {room.phase === "style" && (
        <div>
          <div className="hero">
            <h1>
              Pick the <span className="accent">look</span> of your strip
            </h1>
            {myRole === "p1" ? (
              <p>Choose a background for your strip. Both of you will see the same one.</p>
            ) : (
              <p>
                {room.names?.p1 || "Your partner"} is choosing a background for your strip.
                You'll both see the same one.
              </p>
            )}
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
            <div className={`swatches ${myRole !== "p1" ? "readonly" : ""}`}>
              {BG_PRESETS.map((key) => (
                <div
                  key={key}
                  className={`swatch ${room.background === key ? "selected" : ""}`}
                  style={{ background: BG_COLORS[key] }}
                  onClick={() => myRole === "p1" && updateDoc(roomRef, { background: key })}
                />
              ))}
            </div>

            <p style={{ margin: "16px 0 10px", fontWeight: 600 }}>Designs</p>
            <div className={`swatches ${myRole !== "p1" ? "readonly" : ""}`}>
              {DESIGN_PRESETS.map((key) => (
                <div
                  key={key}
                  className={`swatch design-swatch ${room.background === key ? "selected" : ""}`}
                  title={getDesignLabel(key)}
                  style={{
                    backgroundImage: `url(${makeSwatch(key)})`,
                    backgroundSize: "cover",
                  }}
                  onClick={() => myRole === "p1" && updateDoc(roomRef, { background: key })}
                />
              ))}
            </div>

            <div className="style-action">
              {myRole === "p1" ? (
                <button className="btn primary" onClick={goToCapture}>
                  Snaplet
                </button>
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  {room.names?.p1 || "Your partner"} will tap "Snaplet" when ready.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {room.phase === "capture" && (
        <div>
          <div className="hero">
            <h1>
              {amIActive ? (
                <>
                  Strike a <span className="accent">pose!</span>
                </>
              ) : myShots >= ROUNDS ? (
                <>
                  You're <span className="accent">all done!</span>
                </>
              ) : (
                <>
                  Get ready for <span className="accent">your turn</span>
                </>
              )}
            </h1>
            {!amIActive && activeRole && (
              <p>
                {myShots >= ROUNDS
                  ? `Nice work! Waiting for ${room.names?.[activeRole] || "your partner"} to finish up...`
                  : `${room.names?.[activeRole] || "Your partner"} is taking their photos...`}
              </p>
            )}
          </div>

          <div className="capture-area">
            <div
              className="mini-strip"
              style={
                captureBg
                  ? { backgroundImage: `url(${captureBg})`, backgroundSize: "100% 100%" }
                  : cellBgStyle(room.background)
              }
            >
              {amIActive && myShots < ROUNDS && (
                <div
                  className="mini-cell live"
                  style={{
                    left: `${((STRIP.pad + (myRole === "p2" ? STRIP.colW + STRIP.gapX : 0)) / STRIP.W) * 100}%`,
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

            {amIActive && (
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
            )}
          </div>

          <canvas ref={canvasRef} style={{ display: "none" }} />
        </div>
      )}

      {notice && (
        <div className={`snackbar ${notice.warn ? "warn" : ""}`}>
          <i className={`fi ${notice.icon}`} />
          <span>{notice.text}</span>
        </div>
      )}

      {room.phase === "done" && (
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
                {myRole === "p1" && (
                  <button className="btn download-btn" onClick={retakeStrip}>
                    <i className="fi fi-br-rotate-right" /> Retake
                  </button>
                )}
              </div>
              {myRole === "p2" && (
                <p className="muted" style={{ margin: "12px 0 0" }}>
                  Not happy with it? {room.names?.p1 || "Your partner"} can retake the whole strip.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}