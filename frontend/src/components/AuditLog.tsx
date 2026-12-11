import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { STATUS_RU } from "../format";
import type { AuditEntry, AuditResponse } from "../opsTypes";
import type { ClusterStatus } from "../types";
import "./ops.css";

const ACTION_RU: Record<string, string> = {
  cluster_status: "Смена статуса",
  reply_sent: "Ответ жителю",
  handoff_sent: "Передача в службу",
  handoff_recorded: "Передача (только запись)",
  handoff_failed: "Передача не удалась",
};

const PAGE = 50;

const statusRu = (value: unknown) =>
  STATUS_RU[value as ClusterStatus] ?? String(value ?? "—");

function describe(entry: AuditEntry): string {
  const d = entry.details;
  const target = entry.entityId
    ? `${entry.entityType === "cluster" ? "Инцидент" : "Обращение"} №${entry.entityId}`
    : "";

  switch (entry.action) {
    case "cluster_status": {
      const reason = d.reason ? ` (${String(d.reason)})` : "";
      return `${target}: ${statusRu(d.from)} → ${statusRu(d.to)}${reason}`;
    }
    case "reply_sent":
      return `${target}: ${String(d.message ?? "")}`;
    case "handoff_sent":
    case "handoff_recorded":
    case "handoff_failed": {
      const channels = Array.isArray(d.channels)
        ? (d.channels as Array<{ channel: string; ok: boolean; error?: string }>)
            .map((c) => `${c.channel}: ${c.ok ? "ок" : (c.error ?? "ошибка")}`)
            .join(", ")
        : "";
      return `${target} → ${String(d.service ?? "служба")}${channels ? ` [${channels}]` : ""}`;
    }
    default:
      return target;
  }
}

export function AuditLog() {
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [action, setAction] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const q = new URLSearchParams({ limit: String(limit) });
      if (action) q.set("action", action);
      const data = await api<AuditResponse>(`/api/audit?${q.toString()}`);
      setItems(data.items);
      setTotal(data.total);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить журнал");
    } finally {
      setBusy(false);
    }
  }, [action, limit]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <div className="ops-card">
      <div className="ops-toolbar">
        <select
          value={action}
          onChange={(event) => {
            setAction(event.target.value);
            setLimit(PAGE);
          }}
          aria-label="Тип действия"
        >
          <option value="">Все действия</option>
          {Object.entries(ACTION_RU).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <span className="ops-muted">Записей: {total}</span>
        <button type="button" className="ops-btn" onClick={() => void load()} disabled={busy}>
          ↻ Обновить
        </button>
      </div>

      {error && <p className="ops-error">{error}</p>}

      {!error && items.length === 0 && !busy && (
        <p className="ops-muted">Действий пока нет. Записи появятся после первой смены статуса или ответа жителю.</p>
      )}

      {items.length > 0 && (
        <div className="ops-scroll">
          <table className="ops-table">
            <thead>
              <tr>
                <th>Когда</th>
                <th>Кто</th>
                <th>Действие</th>
                <th>Подробности</th>
              </tr>
            </thead>
            <tbody>
              {items.map((entry) => (
                <tr key={entry.id}>
                  <td className="ops-nowrap">{new Date(entry.at).toLocaleString("ru-RU")}</td>
                  <td>{entry.actor}</td>
                  <td>
                    <span className={`ops-tag ops-tag-${entry.action}`}>
                      {ACTION_RU[entry.action] ?? entry.action}
                    </span>
                  </td>
                  <td className="ops-details">{describe(entry)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {items.length < total && (
        <button type="button" className="ops-btn" onClick={() => setLimit((n) => n + PAGE)} disabled={busy}>
          Показать ещё
        </button>
      )}
    </div>
  );
}