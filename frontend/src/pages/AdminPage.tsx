import { useEffect, useState } from 'react';
import { tokenStore } from '../api';
import { AlertCard } from '../components/AlertCard';
import { AuthForm } from '../components/AuthForm';
import { CategoryList } from '../components/CategoryList';
import { CityMap } from '../components/CityMap';
import { Feed } from '../components/Feed';
import { IncidentsTable } from '../components/IncidentsTable';
import { PERIODS, fmt } from '../format';
import { useAdminData } from '../hooks/useAdminData';
import type { Alert, AppConfig, CategoryId } from '../types';

/** Панель администрации: карта, категории, сигналы AI, инциденты и лента. */
export function AdminPage({ config }: { config: AppConfig | null }) {
  const [hours, setHours] = useState(168);
  const [category, setCategory] = useState<CategoryId | null>(null);
  const [token, setToken] = useState(tokenStore.get());
  const [attempted, setAttempted] = useState(false);
  const { data, status, error, live, reload } = useAdminData(hours, token);

  useEffect(() => {
    document.title = 'Панель администрации · CityPulse AI';
  }, []);

  function login(value: string) {
    tokenStore.set(value);
    setAttempted(true);
    setToken(value);
  }

  function showOnMap(alert: Alert) {
    setCategory(alert.category);
    document.getElementById('map')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  const period = PERIODS.find((p) => p.hours === hours);
  const clusters = data ? (category ? data.clusters.filter((k) => k.category === category) : data.clusters) : [];
  const feed = data ? (category ? data.feed.filter((c) => c.category === category) : data.feed).slice(0, 15) : [];

  return (
    <main>
      <div className="admin-head">
        <div>
          <p className="eyebrow">Панель администрации</p>
          <h1 className="h-admin">Обращения жителей</h1>
        </div>
        <div className="admin-tools">
          <span className="live-pill" data-state={live ? 'on' : 'off'}>
            <span className="live-dot" />
            <span>{live ? 'обновляется сразу' : 'нет связи'}</span>
          </span>
          <label className="sr-only" htmlFor="period">
            Период
          </label>
          <select id="period" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
            {PERIODS.map((p) => (
              <option key={p.hours} value={p.hours}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {status === 'unauthorized' && <AuthForm failed={attempted} onSubmit={login} />}

      {status === 'error' && (
        <section className="card auth">
          <h2>Не удалось загрузить данные</h2>
          <p className="muted">{error}</p>
          <button className="btn primary" type="button" onClick={() => void reload()}>
            Повторить
          </button>
        </section>
      )}

      {status === 'loading' && !data && <p className="muted">Загружаю…</p>}

      {data && (
        <div className="dash">
          <div className="kpis">
            <Kpi value={data.stats.total} label={`обращений ${period?.short ?? ''}`} />
            <Kpi value={data.stats.clusters.distinct} label="инцидентов" />
            <Kpi value={data.stats.mergedDuplicates} label="дублей объединено" />
            <Kpi value={data.alerts.length} label="сигналов AI сейчас" />
          </div>

          <div className="alerts">
            {data.alerts.length === 0 && (
              <p className="alert-ok">
                Нарастающих проблем сейчас нет. Система сравнивает последние 6 часов с обычным уровнем за неделю.
              </p>
            )}
            {data.alerts.map((a) => (
              <AlertCard key={`${a.category}-${a.district.id}`} alert={a} onShowOnMap={showOnMap} />
            ))}
          </div>

          <div className="panel">
            <section className="card" aria-labelledby="map-title">
              <div className="card-head">
                <h2 id="map-title">Карта обращений</h2>
                <span className="mono small muted">
                  {data.map.points.length} точек
                  {data.map.unlocated ? `, без района: ${data.map.unlocated}` : ''}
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
                Точки с адресом стоят на настоящих улицах, остальные размещены внутри района на схеме.
              </p>
            </section>
            <section className="card" aria-labelledby="cat-title">
              <div className="card-head">
                <h2 id="cat-title">По категориям</h2>
              </div>
              <CategoryList
                byCategory={data.stats.byCategory}
                total={data.stats.total}
                active={category}
                onSelect={setCategory}
              />
            </section>
          </div>

          <IncidentsTable clusters={clusters} onChanged={reload} />
          <Feed items={feed} />
        </div>
      )}
    </main>
  );
}

function Kpi({ value, label }: { value: number; label: string }) {
  return (
    <div className="kpi">
      <div className="v">{fmt(value)}</div>
      <div className="k">{label}</div>
    </div>
  );
}
