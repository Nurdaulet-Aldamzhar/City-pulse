import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { fmt } from "../format";
import type { OverdueIncident, SlaGroup, SlaReport } from "../opsTypes";
import "./ops.css";

/** Часы в понятном виде: до двух суток в часах, дальше в днях. */
function dur(hours: number | null): string {
  if (hours === null) return "—";
  if (hours < 48) return `${fmt(Math.round(hours * 10) / 10)} ч`;
  return `${fmt(Math.round((hours / 24) * 10) / 10)} дн`;
}

export function SlaPanel({ hours, onOpenIncident }: { hours: number; onOpenIncident?: (id: number) => void }) {
  const [report, setReport] = useState<SlaReport | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setReport(await api<SlaReport>(`/api/stats/sla?hours=${hours}`));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить сроки");
    } finally {
      setBusy(false);
    }
  }, [hours]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => clearInterval(timer);
  }, [load]);

  if (error && !report) return <p className="ops-error">{error}</p>;
  if (!report) return <p className="ops-muted">Считаем сроки…</p>;

  const s = report.summary;

  return (
    <div className="ops-card">
      <div className="ops-kpis">
        <Stat label="Средний срок решения" value={dur(s.avgResolveHours)} hint={`медиана ${dur(s.medianResolveHours)}`} />
        <Stat
          label="Решено в срок"
          value={s.withinSlaPercent === null ? "—" : `${s.withinSlaPercent}%`}
          hint={`решено инцидентов: ${fmt(s.resolved)}`}
        />
        <Stat label="В работе сейчас" value={fmt(s.active)} hint="не решённые инциденты" />
        <Stat label="Просрочено" value={fmt(s.overdue)} hint="дольше норматива" danger={s.overdue > 0} />
      </div>

      <p className="ops-muted">
        Норматив решения: высокая срочность — {report.sla.high} ч, средняя — {report.sla.medium} ч, низкая —{" "}
        {report.sla.low} ч. Решённые считаются за выбранный период, просрочки — по всем открытым инцидентам.
      </p>

      <div className="ops-two">
        <GroupTable title="По районам" groups={report.byDistrict} />
        <GroupTable title="По категориям" groups={report.byCategory} />
      </div>

      <h3 className="ops-h3">Просроченные инциденты</h3>
      {report.overdue.length === 0 ? (
        <p className="ops-ok">Просроченных инцидентов нет.</p>
      ) : (
        <div className="ops-scroll">
          <table className="ops-table">
            <thead>
              <tr>
                <th>№</th>
                <th>Инцидент</th>
                <th>Район</th>
                <th>Обращений</th>
                <th>Возраст</th>
                <th>Норматив</th>
                <th>Просрочка</th>
              </tr>
            </thead>
            <tbody>
              {report.overdue.map((item: OverdueIncident) => (
                <tr key={item.id}>
                  <td>
                    {onOpenIncident ? (
                      <button type="button" className="ops-link" onClick={() => onOpenIncident(item.id)}>
                        #{item.id}
                      </button>
                    ) : (
                      `#${item.id}`
                    )}
                  </td>
                  <td>
                    {item.categoryLabel}
                    <span className="ops-muted"> · {item.status === "in_progress" ? "в работе" : "новый"}</span>
                  </td>
                  <td>{item.district?.name ?? "—"}</td>
                  <td>{item.count}</td>
                  <td>{dur(item.ageHours)}</td>
                  <td>{dur(item.slaHours)}</td>
                  <td className="ops-danger">+{dur(item.overdueHours)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <button type="button" className="ops-btn" onClick={() => void load()} disabled={busy}>
        ↻ Обновить
      </button>
    </div>
  );
}

function Stat({ label, value, hint, danger }: { label: string; value: string; hint?: string; danger?: boolean }) {
  return (
    <div className={`ops-stat${danger ? " ops-stat-danger" : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}

function GroupTable({ title, groups }: { title: string; groups: SlaGroup[] }) {
  return (
    <div>
      <h3 className="ops-h3">{title}</h3>
      {groups.length === 0 ? (
        <p className="ops-muted">Данных пока нет.</p>
      ) : (
        <div className="ops-scroll">
          <table className="ops-table">
            <thead>
              <tr>
                <th>{title === "По районам" ? "Район" : "Категория"}</th>
                <th>Решено</th>
                <th>Средний срок</th>
                <th>Активных</th>
                <th>Просрочено</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.id}>
                  <td>{g.name}</td>
                  <td>{g.resolved}</td>
                  <td>{dur(g.avgHours)}</td>
                  <td>{g.active}</td>
                  <td className={g.overdue > 0 ? "ops-danger" : ""}>{g.overdue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}