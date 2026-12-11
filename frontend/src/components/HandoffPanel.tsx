import { useState } from "react";
import { api } from "../api";
import type { Cluster, ClusterStatus } from "../types";
import type { HandoffOverview, HandoffSendResult } from "../opsTypes";
import "./ops.css";

interface Props {
  cluster: Cluster;
  /** Обновить таблицу инцидентов после передачи. */
  onDone: () => Promise<void> | void;
  /** Сообщить таблице, что статус сменился (открытое окно инцидента). */
  onStatusChanged?: (status: ClusterStatus) => void;
}

const MODE_RU: Record<string, string> = {
  sent: "доставлено",
  failed: "не доставлено",
  recorded: "только записано",
};

/** Передача инцидента в профильную службу: письмо и/или webhook, с записью в журнал. */
export function HandoffPanel({ cluster, onDone, onStatusChanged }: Props) {
  const [info, setInfo] = useState<HandoffOverview | null>(null);
  const [open, setOpen] = useState(false);
  const [serviceId, setServiceId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = await api<HandoffOverview>(`/api/handoff/clusters/${cluster.id}`);
      setInfo(data);
      setServiceId(data.suggestedServiceId ?? data.services[0]?.id ?? "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить службы");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!serviceId) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await api<HandoffSendResult>(`/api/handoff/clusters/${cluster.id}`, {
        method: "POST",
        body: JSON.stringify({ serviceId, note: note.trim() || undefined }),
      });

      if (result.recordedOnly) {
        setMessage(
          "Передача записана в журнал, но отправка не настроена: добавьте webhookUrl в config/services.json или SMTP в .env.",
        );
      } else if (result.delivered) {
        setMessage(`Передано: ${result.serviceName}.${result.movedToInProgress ? " Статус изменён на «В работе»." : ""}`);
      } else {
        const why = result.results.map((r) => `${r.channel}: ${r.error ?? "ошибка"}`).join("; ");
        setError(`Не удалось доставить. ${why}`);
      }

      setInfo((prev) => (prev ? { ...prev, history: result.history } : prev));
      if (result.movedToInProgress) onStatusChanged?.("in_progress");
      setNote("");
      await onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось передать");
    } finally {
      setBusy(false);
    }
  }

  const service = info?.services.find((s) => s.id === serviceId);
  const noChannels = service ? !service.channels.webhook && !service.channels.email : false;

  return (
    <div className="ops-handoff">
      <button type="button" className="ops-btn ops-btn-primary" onClick={() => void toggle()}>
        {open ? "Скрыть передачу" : "➜ Передать в службу"}
      </button>

      {open && (
        <div className="ops-handoff-body">
          {busy && !info && <p className="ops-muted">Загружаем…</p>}

          {info && info.services.length === 0 && (
            <p className="ops-error">Список служб пуст. Заполните backend/config/services.json.</p>
          )}

          {info && info.services.length > 0 && (
            <>
              <label className="ops-label" htmlFor={`svc-${cluster.id}`}>
                Служба
              </label>
              <select id={`svc-${cluster.id}`} value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
                {info.services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.id === info.suggestedServiceId ? " (по категории)" : ""}
                  </option>
                ))}
              </select>

              {noChannels && (
                <p className="ops-muted">
                  У этой службы не настроена отправка: передача только запишется в журнал.
                </p>
              )}

              <label className="ops-label" htmlFor={`note-${cluster.id}`}>
                Комментарий для службы (необязательно)
              </label>
              <textarea
                id={`note-${cluster.id}`}
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />

              <details className="ops-preview">
                <summary>Что будет отправлено</summary>
                <strong>{info.preview.subject}</strong>
                <pre>{info.preview.body}</pre>
              </details>

              <button type="button" className="ops-btn ops-btn-primary" onClick={() => void send()} disabled={busy || !serviceId}>
                {busy ? "Отправляем…" : "Передать"}
              </button>
            </>
          )}

          {message && <p className="ops-ok">{message}</p>}
          {error && <p className="ops-error">{error}</p>}

          {info && info.history.length > 0 && (
            <div className="ops-history">
              <strong>История передач</strong>
              <ul>
                {info.history.map((h) => (
                  <li key={h.id}>
                    {new Date(h.createdAt).toLocaleString("ru-RU")} · {h.serviceName} · {MODE_RU[h.mode] ?? h.mode} ·{" "}
                    {h.actor}
                    {h.note ? ` · «${h.note}»` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}