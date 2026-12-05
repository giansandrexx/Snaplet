import { useNavigate } from "react-router-dom";

const STEPS = ["01 Booth", "02 Style", "03 Snap & Download"];

export default function StepHeader({ step, onBack }) {
  const navigate = useNavigate();
  return (
    <div className="step-header">
      <div className="logo-row">
        <span className="logo-mark"></span>
        <span className="logo-name">Snaplet</span>
      </div>
      <div className="topbar">
        <button className="back-btn" onClick={onBack || (() => navigate(-1))}>
          <i className="fi fi-sr-angle-small-left" />
        </button>
        <div className="steps">
          {STEPS.map((label, i) => (
            <div key={label} style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span className={`step-pill ${i === step ? "active" : ""}`}>{label}</span>
              {i < STEPS.length - 1 && <span className="step-dash" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}