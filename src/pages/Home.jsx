import { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function Home() {
  const navigate = useNavigate();
  const [joinCode, setJoinCode] = useState("");

  function startDuo() {
    navigate("/creating");
  }

  function startSolo() {
    navigate("/solo");
  }

  function joinDuo() {
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    navigate(`/r/${code}`);
  }

  return (
    <div className="app-shell">
      <style>{`
        @media (max-width: 480px) {
          .join-card {
            flex-direction: column;
            align-items: stretch;
            gap: 12px;
          }
          .join-card > div {
            flex: 1 1 auto !important;
            text-align: center;
          }
          .join-card input {
            width: 100%;
            box-sizing: border-box;
          }
          .join-card .btn {
            width: 100%;
          }
          .icon-sq {
            margin: 0 auto !important;
          }
        }
      `}</style>

      <div className="logo-row">
        <span className="logo-name">Snaplet</span>
      </div>

      <div className="hero">
        <h1>
          Choose your <span className="accent">photo </span> booth
        </h1>
        <p>Always free. No watermark. No account needed.</p>
      </div>

      <div className="card-grid">
        <div
          className="card booth-card clickable"
          onClick={startSolo}
          role="button"
          tabIndex={0}
        >
          <div className="icon-sq" style={{ background: "var(--blue)" }}>
            <i className="fi fi-sr-user" />
          </div>
          <h3>Solo</h3>
          <p>Photo booth for one. Pick a design and filter, snap, and download.</p>
        </div>

        <div
          className="card booth-card clickable"
          onClick={startDuo}
          role="button"
          tabIndex={0}
        >
          <div className="icon-sq" style={{ background: "var(--magenta)" }}>
            <i className="fi fi-sr-users" />
          </div>
          <h3>Partner</h3>
          <p>Photo booth for two. Create a room, invite & share the link, and snap together.</p>
        </div>
      </div>

      <div className="card join-card">
        <div className="icon-sq" style={{ background: "var(--teal)", margin: 0 }}>
          <i className="fi fi-sr-lock" />
        </div>
        <div style={{ flex: "0 0 220px" }}>
          <h3 style={{ marginBottom: 4 }}>Got Code?</h3>
          <p style={{ marginBottom: 0 }}>Enter your booth code to join.</p>
        </div>
        <input
          placeholder="Enter Code"
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && joinDuo()}
        />
        <button className="btn primary" onClick={joinDuo}>
          JOIN
        </button>
      </div>
    </div>
  );
}