import "./styles.css";
import { useEffect, useState } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";

import { api } from "./api";
import { Header } from "./components/Header";
import { AdminPage } from "./pages/AdminPage";
import { AdminComplaintPhotosPage } from "./pages/AdminComplaintPhotosPage";
import { ResidentPage } from "./pages/ResidentPage";
import { ReportPage } from "./pages/ReportPage";
import { PublicMapPage } from "./pages/PublicMapPage";
import { AuthPage } from "./pages/AuthPage";
import { ResidentCabinetPage } from "./pages/ResidentCabinetPage";

import {
  residentApi,
  residentTokenStore,
  type ResidentUser,
} from "./resident-auth";

import type { AppConfig } from "./types";

export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [user, setUser] = useState<ResidentUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const configResult = await api<AppConfig>("/api/config").catch(
          () => null,
        );

        let userResult: ResidentUser | null = null;

        if (residentTokenStore.get()) {
          try {
            userResult = await residentApi<ResidentUser>("/api/auth/me");
          } catch {
            residentTokenStore.clear();
          }
        }

        if (!active) return;

        setConfig(configResult);
        setUser(userResult);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void initialize();

    return () => {
      active = false;
    };
  }, []);

  function handleAuth(authenticatedUser: ResidentUser) {
    setUser(authenticatedUser);
  }

  function handleLogout() {
    residentTokenStore.clear();
    setUser(null);
  }

  if (loading) {
    return (
      <div className="app-loading">
        <div className="app-loading__spinner" />
        <p>Загрузка CityPulse AI...</p>
      </div>
    );
  }

  return (
    <HashRouter>
      <div className="app">
        <Header isAuthenticated={Boolean(user)} />

        <Routes>
          <Route path="/" element={<ResidentPage />} />

          <Route path="/report" element={<ReportPage />} />

          <Route path="/map" element={<PublicMapPage />} />

          <Route path="/admin" element={<AdminPage config={config} />} />

          <Route
            path="/admin/photos"
            element={<AdminComplaintPhotosPage />}
          />

          <Route path="/login" element={<AuthPage onAuth={handleAuth} />} />

          <Route
            path="/account"
            element={
              user ? (
                <ResidentCabinetPage user={user} onLogout={handleLogout} />
              ) : (
                <AuthPage onAuth={handleAuth} />
              )
            }
          />

          <Route path="*" element={<ResidentPage />} />
        </Routes>
      </div>
    </HashRouter>
  );
}

export default App;