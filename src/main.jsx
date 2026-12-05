import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import "./index.css";
import "./cursor.css";
import Home from "./pages/Home.jsx";
import Room from "./pages/Room.jsx";
import CreatingRoom from "./pages/CreatingRoom.jsx";
import Solo from "./pages/Solo.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/r/:roomId" element={<Room />} />
        <Route path="/creating" element={<CreatingRoom />} />
        <Route path="/solo" element={<Solo />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>
);
