import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./index.css";
import { Shell } from "./components/Shell";
import { ConnectionProvider } from "./components/Connection";
import { Home } from "./pages/Home";
import { Reviews } from "./pages/Reviews";
import { NewReview } from "./pages/NewReview";
import { RunPage } from "./pages/RunPage";
import { CouncilPage } from "./pages/Council";
import { CalibrationPage } from "./pages/Calibration";
import { SettingsPage } from "./pages/Settings";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ConnectionProvider>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Home />} />
            <Route path="reviews" element={<Reviews />} />
            <Route path="new" element={<NewReview />} />
            <Route path="runs/:id" element={<RunPage />} />
            <Route path="council" element={<CouncilPage />} />
            <Route path="calibration" element={<CalibrationPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </ConnectionProvider>
    </BrowserRouter>
  </StrictMode>,
);
