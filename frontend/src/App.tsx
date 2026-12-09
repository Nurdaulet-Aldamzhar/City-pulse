import "./styles.css";
import { useEffect, useState } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { api } from "./api";
import { Header } from "./components/Header";
import { AdminPage } from "./pages/AdminPage";
import { AuthPage } from "./pages/AuthPage";
import { ResidentCabinetPage } from "./pages/ResidentCabinetPage";
import { ResidentPage } from "./pages/ResidentPage";
import {
  residentApi,
  residentTokenStore,
  type ResidentUser,
} from "./resident-auth";
import type { AppConfig } from "./types";

export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [offline, setOffline] = useState(false);
  const [resident, setResident] = useState<ResidentUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);

  useEffect(() => {
    api<AppConfig>("/api/config")
      .then(setConfig)
      .catch(() => setOffline(true));
  }, []);

  useEffect(() => {
    const token = residentTokenStore.get();

    if (!token) {
      setAuthChecking(false);
      return;
    }

    residentApi<ResidentUser>("/api/auth/me")
      .then(setResident)
      .catch(() => {
        residentTokenStore.clear();
        setResident(null);
      })
      .finally(() => setAuthChecking(false));
  }, []);

  function logout() {
    residentTokenStore.clear();
    setResident(null);
    window.location.hash = "#/";
  }

  return (
    <HashRouter>
      <div className="wrap">
        <Header isAuthenticated={Boolean(resident)} />

        <Routes>
          <Route path="/" element={<ResidentPage />} />

          <Route path="/admin" element={<AdminPage config={config} />} />

          <Route
            path="/login"
            element={
              resident ? (
                <Navigate to="/account" replace />
              ) : (
                <AuthPage onAuth={setResident} />
              )
            }
          />

          <Route
            path="/account"
            element={
              authChecking ? (
                <main className="resident-account-loading">
                  Проверяем авторизацию...
                </main>
              ) : resident ? (
                <ResidentCabinetPage user={resident} onLogout={logout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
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
