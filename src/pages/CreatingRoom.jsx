import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase.js";
import { makeRoomCode } from "../lib/id.js";

const MIN_LOADING_MS = 8000;

export default function CreatingRoom() {
  const navigate = useNavigate();
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    (async () => {
      const roomId = makeRoomCode();
      const start = Date.now();

      try {
        await setDoc(doc(db, "rooms", roomId), {
          createdAt: serverTimestamp(),
          status: "waiting",
          background: "cream",
          names: { p1: "", p2: "" },
          shots: { p1: [], p2: [] },
          joined: { p1: true, p2: false },
          phase: "lobby",
        });
        localStorage.setItem(`ldr-pb-role-${roomId}`, "p1");

        const elapsed = Date.now() - start;
        const remaining = Math.max(0, MIN_LOADING_MS - elapsed);
        await new Promise((res) => setTimeout(res, remaining));

        navigate(`/r/${roomId}`, { replace: true });
      } catch (err) {
        navigate("/", { replace: true });
      }
    })();
  }, [navigate]);

  return (
    <div className="app-shell">
      <div className="logo-row">
        <span className="logo-name">Snaplet</span>
      </div>

      <div className="creating-screen">
        <div className="icon-sq creating-icon">
          <i className="fi fi-sr-users" />
        </div>
        <h1 className="creating-title">
          Creating your <span className="accent">room</span>
        </h1>
        <p className="creating-sub">Setting things up, just a sec...</p>
        <div className="jiggle-dots">
          <span></span>
          <span></span>
          <span></span>
        </div>
      </div>
    </div>
  );
}