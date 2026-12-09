import { useEffect, useState } from "react";
import { tokenStore } from "../api";
import { AlertCard } from "../components/AlertCard";
import { AuthForm } from "../components/AuthForm";
import { CategoryList } from "../components/CategoryList";
import { CityMap } from "../components/CityMap";
import { Feed } from "../components/Feed";
import { IncidentsTable } from "../components/IncidentsTable";
import { PERIODS, fmt } from "../format";
import { useAdminData } from "../hooks/useAdminData";
import type { Alert, AppConfig, CategoryId } from "../types";

export function AdminPage({ config }: { config: AppConfig | null }) {
  const [hours, setHours] = useState(168);
  const [category, setCategory] = useState<CategoryId | null>(null);
  const [token, setToken] = useState(tokenStore.get());
  const [attempted, setAttempted] = useState(false);

  const { data, status, error, live, reload } = useAdminData(hours, token);

  useEffect(() => {
    document.title = "Администрация · CityPulse AI";
  }, []);

  function login(value: string) {
    tokenStore.set(value);
    setAttempted(true);
    setToken(value);
  }

  function showOnMap(alert: Alert) {
    setCategory(alert.category);
    document.getElementById("map")?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  function goToSection(id: string) {
    document.getElementById(id)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  const period = PERIODS.find((p) => p.hours === hours);

  const clusters = data
    ? category
      ? data.clusters.filter((item) => item.category === category)
      : data.clusters
    : [];

  const feed = data
    ? (category
        ? data.feed.filter((item) => item.category === category)
        : data.feed
      ).slice(0, 15)
    : [];

  return (
    <main className="admin-layout">
      <aside className="admin-sidebar">
        <a className="admin-brand" href="#admin-overview">
          <span className="admin-brand-icon">CP</span>
          <span className="admin-brand-text">
            <strong>CityPulse</strong>
            <small>AI PLATFORM</small>
          </span>
        </a>

        <div className="admin-sidebar-label">РАБОЧЕЕ ПРОСТРАНСТВО</div>

        <nav className="admin-nav" aria-label="Навигация администрации">
          <button
            type="button"
            className="admin-nav-item active"
            onClick={() => goToSection("admin-overview")}
          >
            <span className="admin-nav-icon">⌂</span>
            Обзор
          </button>

          <button
            type="button"
            className="admin-nav-item"
            onClick={() => goToSection("map")}
          >
            <span className="admin-nav-icon">⌖</span>
            Карта города
          </button>

          <button
            type="button"
            className="admin-nav-item"
            onClick={() => goToSection("incidents")}
          >
            <span className="admin-nav-icon">▤</span>
            Инциденты
            {data && (
              <span className="admin-nav-count">
                {data.stats.clusters.distinct}
              </span>
            )}
          </button>

          <button
            type="button"
            className="admin-nav-item"
            onClick={() => goToSection("ai-alerts")}
          >
            <span className="admin-nav-icon">✧</span>
            AI-сигналы
            {data && data.alerts.length > 0 && (
              <span className="admin-nav-count alert-count">
                {data.alerts.length}
              </span>
            )}
          </button>

          <button
            type="button"
            className="admin-nav-item"
            onClick={() => goToSection("categories")}
          >
            <span className="admin-nav-icon">▥</span>
            Категории
          </button>

          <button
            type="button"
            className="admin-nav-item"
            onClick={() => goToSection("activity")}
          >
            <span className="admin-nav-icon">◷</span>
            Последние обращения
          </button>
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-system-status">
            <span className="admin-system-dot" />
            <div>
              <strong>Система CityPulse</strong>
              <small>{live ? "Подключена" : "Нет соединения"}</small>
            </div>
          </div>

          <div className="admin-sidebar-version">CITYPULSE AI · ADMIN</div>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-breadcrumb">
            <span>CityPulse AI</span>
            <span className="breadcrumb-divider">/</span>
            <strong>Администрация</strong>
          </div>

          <div className="admin-topbar-actions">
            <span className="live-pill" data-state={live ? "on" : "off"}>
              <span className="live-dot" />
              {live ? "Онлайн" : "Нет связи"}
            </span>

            <button
              type="button"
              className="admin-refresh-button"
              onClick={() => void reload()}
              disabled={status === "loading"}
            >
              <span>↻</span>
              Обновить
            </button>
          </div>
        </header>

        <div className="admin-content">
          <section className="admin-page-heading" id="admin-overview">
            <div>
              <p className="eyebrow">УПРАВЛЕНИЕ ГОРОДОМ</p>
              <h1>Панель администрации</h1>
              <p className="admin-page-description">
                Мониторинг обращений жителей и городских проблем
              </p>
            </div>

            <div className="admin-period-control">
              <label htmlFor="period">Период данных</label>
              <select
                id="period"
                value={hours}
                onChange={(event) => setHours(Number(event.target.value))}
              >
                {PERIODS.map((item) => (
                  <option key={item.hours} value={item.hours}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {status === "unauthorized" && (
            <AuthForm failed={attempted} onSubmit={login} />
          )}

          {status === "error" && (
            <section className="card auth admin-error-card">
              <h2>Не удалось загрузить данные</h2>
              <p className="muted">{error}</p>
              <button
                className="btn primary"
                type="button"
                onClick={() => void reload()}
              >
                Повторить загрузку
              </button>
            </section>
          )}

          {status === "loading" && !data && (
            <div className="admin-loading">
              <div className="admin-loading-spinner" />
              <p>Загружаем данные CityPulse AI...</p>
            </div>
          )}

          {data && (
            <div className="dash">
              <section className="admin-section" aria-label="Общая статистика">
                <div className="admin-section-heading">
                  <div>
                    <h2>Общая статистика</h2>
                    <p>Основные показатели за выбранный период</p>
                  </div>
                  <span className="admin-period-label">
                    {period?.label ?? "Выбранный период"}
                  </span>
                </div>

                <div className="kpis">
                  <Kpi
                    value={data.stats.total}
                    label="Всего обращений"
                    icon="▤"
                    color="blue"
                  />
                  <Kpi
                    value={data.stats.clusters.distinct}
                    label="Активных инцидентов"
                    icon="⌖"
                    color="purple"
                  />
                  <Kpi
                    value={data.stats.mergedDuplicates}
                    label="Объединено дублей"
                    icon="⧉"
                    color="green"
                  />
                  <Kpi
                    value={data.alerts.length}
                    label="Сигналов AI"
                    icon="✧"
                    color="orange"
                  />
                </div>
              </section>

              <section className="admin-section" id="ai-alerts">
                <div className="admin-section-heading">
                  <div>
                    <h2>AI-мониторинг</h2>
                    <p>Автоматическое обнаружение роста городских проблем</p>
                  </div>
                  <span className="admin-ai-badge">✧ AI ANALYTICS</span>
                </div>

                <div className="alerts">
                  {data.alerts.length === 0 && (
                    <p className="alert-ok">
                      Нарастающих проблем сейчас нет. Система сравнивает
                      последние 6 часов с обычным уровнем за неделю.
                    </p>
                  )}

                  {data.alerts.map((alert) => (
                    <AlertCard
                      key={`${alert.category}-${alert.district.id}`}
                      alert={alert}
                      onShowOnMap={showOnMap}
                    />
                  ))}
                </div>
              </section>

              {category && (
                <div className="admin-filter-notice">
                  <span>
                    Активный фильтр: <strong>{category}</strong>
                  </span>
                  <button type="button" onClick={() => setCategory(null)}>
                    Сбросить фильтр ×
                  </button>
                </div>
              )}

              <div className="panel admin-data-grid">
                <section
                  className="card admin-map-card"
                  id="map"
                  aria-labelledby="map-title"
                >
                  <div className="card-head">
                    <div>
                      <h2 id="map-title">Карта города</h2>
                      <p className="admin-card-description">
                        География обращений и проблемных зон
                      </p>
                    </div>
                    <span className="admin-map-counter">
                      {data.map.points.length} точек
                    </span>
                  </div>

                  {config && (
                    <CityMap
                      bounds={config.map.bounds}
                      districts={config.districts}
                      map={data.map}
                      alerts={data.alerts}
                      active={category}
                    />
                  )}

                  <p className="foot-note">
                    Точки с адресом стоят на настоящих улицах, остальные
                    размещены внутри района на схеме.
                    {data.map.unlocated
                      ? ` Без определённого района: ${data.map.unlocated}.`
                      : ""}
                  </p>
                </section>

                <section
                  className="card admin-category-card"
                  id="categories"
                  aria-labelledby="cat-title"
                >
                  <div className="card-head">
                    <div>
                      <h2 id="cat-title">Категории обращений</h2>
                      <p className="admin-card-description">
                        Распределение проблем по направлениям
                      </p>
                    </div>
                  </div>

                  <CategoryList
                    byCategory={data.stats.byCategory}
                    total={data.stats.total}
                    active={category}
                    onSelect={setCategory}
                  />

                  {category && (
                    <button
                      type="button"
                      className="admin-clear-filter"
                      onClick={() => setCategory(null)}
                    >
                      Показать все категории
                    </button>
                  )}
                </section>
              </div>

              <section className="admin-section" id="incidents">
                <div className="admin-section-heading">
                  <div>
                    <h2>Управление инцидентами</h2>
                    <p>Поиск, фильтрация, просмотр и изменение статусов</p>
                  </div>
                </div>

                <IncidentsTable clusters={clusters} onChanged={reload} />
              </section>

              <section className="admin-section" id="activity">
                <div className="admin-section-heading">
                  <div>
                    <h2>Последние обращения</h2>
                    <p>Новые сообщения жителей за выбранный период</p>
                  </div>
                  <span className="admin-period-label">До 15 записей</span>
                </div>

                <Feed items={feed} />
              </section>

              <footer className="admin-footer">
                <span>CityPulse AI</span>
                <span>Система мониторинга городских обращений</span>
              </footer>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function Kpi({
  value,
  label,
  icon,
  color,
}: {
  value: number;
  label: string;
  icon: string;
  color: "blue" | "purple" | "green" | "orange";
}) {
  return (
    <article className={`kpi admin-kpi admin-kpi-${color}`}>
      <div className="admin-kpi-top">
        <span className="admin-kpi-icon">{icon}</span>
        <span className="admin-kpi-indicator">●</span>
      </div>
      <div className="v">{fmt(value)}</div>
      <div className="k">{label}</div>
    </article>
  );
}
