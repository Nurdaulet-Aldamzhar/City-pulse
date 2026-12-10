import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { CityMap } from "../components/CityMap";
import { CAT_RU } from "../format";
import type { Alert, AppConfig, CategoryId, MapData } from "../types";
import "./PublicMapPage.css";

const PERIODS = [
  { value: 24, label: "За 24 часа" },
  { value: 168, label: "За 7 дней" },
  { value: 720, label: "За 30 дней" },
];

const CATEGORIES: Array<{ id: CategoryId | "all"; label: string; icon: string }> = [
  { id: "all", label: "Все проблемы", icon: "◈" },
  { id: "roads", label: CAT_RU.roads, icon: "⌁" },
  { id: "lighting", label: CAT_RU.lighting, icon: "☼" },
  { id: "waste", label: CAT_RU.waste, icon: "♻" },
  { id: "heating", label: CAT_RU.heating, icon: "♨" },
  { id: "other", label: CAT_RU.other, icon: "⋯" },
];

const NO_ALERTS: Alert[] = [];

export function PublicMapPage() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [mapData, setMapData] = useState<MapData | null>(null);
  const [hours, setHours] = useState(168);
  const [category, setCategory] = useState<CategoryId | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = "Карта проблем города · CityPulse AI";
  }, []);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const [configResult, mapResult] = await Promise.all([
          config ? Promise.resolve(config) : api<AppConfig>("/api/config"),
          api<MapData>(`/api/public/map?hours=${hours}`),
        ]);

        if (!active) return;
        setConfig(configResult);
        setMapData(mapResult);
      } catch (cause) {
        if (!active) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Не удалось загрузить карту. Попробуйте ещё раз.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [hours, reloadKey]);

  const visibleCount = useMemo(() => {
    if (!mapData) return 0;
    return category
      ? mapData.points.filter((point) => point.category === category).length
      : mapData.points.length;
  }, [mapData, category]);

  const exactCount = useMemo(() => {
    if (!mapData) return 0;
    return mapData.points.filter(
      (point) => !point.approx && point.lat !== null && point.lng !== null,
    ).length;
  }, [mapData]);

  return (
    <main className="public-map-page">
      <section className="public-map-hero">
        <div className="public-map-hero-copy">
          <span className="public-map-eyebrow">CITYPULSE AI · ОТКРЫТАЯ КАРТА</span>
          <h1>Городские проблемы<br /><span>на одной карте.</span></h1>
          <p>
            Посмотрите, где жители сообщают о городских проблемах. Выбирайте
            категории и период, чтобы лучше понимать ситуацию в городе.
          </p>
          <div className="public-map-hero-actions">
            <Link to="/report" className="public-map-primary-button">
              Сообщить о проблеме <span>↗</span>
            </Link>
            <span className="public-map-live-note"><i /> Данные из обращений жителей</span>
          </div>
        </div>
        <div className="public-map-hero-stat">
          <span className="public-map-stat-icon">⌖</span>
          <strong>{loading ? "—" : visibleCount.toLocaleString("ru-RU")}</strong>
          <span>обращений на карте</span>
          <small>Выбранный период и категория</small>
        </div>
      </section>

      <section className="public-map-workspace">
        <div className="public-map-section-heading">
          <div>
            <span className="public-map-eyebrow">МОНИТОРИНГ ГОРОДА</span>
            <h2>Интерактивная карта</h2>
            <p>Нажмите на отметку, чтобы посмотреть категорию и место обращения.</p>
          </div>
          <label className="public-map-period">
            <span>Период</span>
            <select value={hours} onChange={(event) => setHours(Number(event.target.value))}>
              {PERIODS.map((period) => (
                <option key={period.value} value={period.value}>{period.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="public-map-filter-row" aria-label="Фильтр по категориям">
          {CATEGORIES.map((item) => {
            const selected = item.id === "all" ? category === null : category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`public-map-filter ${selected ? "is-active" : ""}`}
                onClick={() => setCategory(item.id === "all" ? null : item.id)}
                aria-pressed={selected}
              >
                <span>{item.icon}</span>{item.label}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="public-map-error" role="alert">
            <div><strong>Не удалось загрузить карту</strong><p>{error}</p></div>
            <button type="button" onClick={() => setReloadKey((value) => value + 1)}>Повторить</button>
          </div>
        )}

        {loading && !mapData && (
          <div className="public-map-loading"><span className="public-map-spinner" />Загружаем обращения...</div>
        )}

        {config && mapData && (
          <CityMap
            bounds={config.map.bounds}
            districts={config.districts}
            map={{ ...mapData, points: category ? mapData.points.filter((point) => point.category === category) : mapData.points }}
            alerts={NO_ALERTS}
            active={null}
          />
        )}

        <div className="public-map-summary">
          <div><strong>{visibleCount.toLocaleString("ru-RU")}</strong><span>обращений по фильтру</span></div>
          <div><strong>{exactCount.toLocaleString("ru-RU")}</strong><span>с точным местом</span></div>
          <div><strong>{(mapData?.unlocated ?? 0).toLocaleString("ru-RU")}</strong><span>примерных отметок</span></div>
        </div>
        <p className="public-map-disclaimer">
          Точки на карте могут быть приблизительными, если точный адрес не удалось определить.
          Карта показывает сообщения жителей и не означает, что проблема уже устранена.
        </p>
      </section>
    </main>
  );
}
