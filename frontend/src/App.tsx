import "./styles.css";
import { useEffect, useState } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { api } from "./api";
import { Header } from "./components/Header";
import { AdminPage } from "./pages/AdminPage";
import { ResidentPage } from "./pages/ResidentPage";
import type { AppConfig } from "./types";

export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [offline, setOffline] = useState(false);

  // Районы и название города приходят с бэкенда один раз при старте.
  useEffect(() => {
    api<AppConfig>("/api/config")
      .then(setConfig)
      .catch(() => setOffline(true));
  }, []);

  return (
    <HashRouter>
      <div className="wrap">
        <Header />
        <Routes>
          <Route path="/" element={<ResidentPage />} />
          <Route path="/admin" element={<AdminPage config={config} />} />
          <Route path="*" element={<ResidentPage />} />
        </Routes>
        <footer className="foot">
          <span>
            <b>CityPulse AI</b> · AI-анализ обращений жителей
          </span>
          <span className="muted">
            {offline ? "нет связи с сервером" : (config?.city ?? "")}
          </span>
        </footer>
      </div>
    </HashRouter>
  );
}
