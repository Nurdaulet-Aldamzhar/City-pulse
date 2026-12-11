import { useMemo, useState } from "react";
import { ReplyDraft } from "./ReplyDraft";
import { HandoffPanel } from "./HandoffPanel";
import { api } from "../api";
import { STATUS_RU, ago } from "../format";
import type { Cluster, ClusterStatus, Complaint } from "../types";
import { AiBrief } from "./AiBrief";

interface Props {
  clusters: Cluster[];
  onChanged: () => Promise<void> | void;
}

type StatusFilter = "all" | ClusterStatus;

/** Разбор обращения моделью Gemini (приходит только в админском списке). */
interface AiInsight {
  summary: string;
  photoDescription: string;
  photoMatchesText: boolean | null;
  severity: number;
  severityReason: string;
  advice: string;
}
type ComplaintWithAi = Complaint & { ai?: AiInsight | null };

const SEVERITY_RU: Record<number, string> = { 1: "Неудобство", 2: "Заметный риск", 3: "Угроза людям" };

function GeminiCard({ ai }: { ai: AiInsight }) {
  const level = Math.min(3, Math.max(1, ai.severity || 1));
  return (
    <div className="gem">
      <div className="gem-head">
        <span className="gem-title"><i>✦</i> Разбор Gemini</span>
        <span className={`gem-sev gem-sev-${level}`}>
          Опасность {level}/3 · {SEVERITY_RU[level]}
        </span>
      </div>

      {ai.summary && <p className="gem-summary">{ai.summary}</p>}

      <div className="gem-grid">
        {ai.severityReason && (
          <div>
            <span>Почему такая оценка</span>
            <p>{ai.severityReason}</p>
          </div>
        )}
        {ai.photoDescription && (
          <div>
            <span>
              Что на фото
              {ai.photoMatchesText === true && <b className="gem-ok">совпадает с текстом</b>}
              {ai.photoMatchesText === false && <b className="gem-warn">не совпадает с текстом</b>}
            </span>
            <p>{ai.photoDescription}</p>
          </div>
        )}
      </div>

      {ai.advice && (
        <div className="gem-advice">
          <span>Совет администрации</span>
          <p>{ai.advice}</p>
        </div>
      )}
    </div>
  );
}

export function IncidentsTable({ clusters, onChanged }: Props) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [selected, setSelected] = useState<Cluster | null>(null);
  const [complaints, setComplaints] = useState<ComplaintWithAi[]>([]);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const filteredClusters = useMemo(() => {
    const query = search.trim().toLowerCase();

    return clusters.filter((cluster) => {
      const matchesSearch =
        !query ||
        String(cluster.id).includes(query) ||
        cluster.title.toLowerCase().includes(query) ||
        cluster.categoryLabel.toLowerCase().includes(query) ||
        (cluster.district?.name ?? "").toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "all" || cluster.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [clusters, search, statusFilter]);

  async function openDetails(cluster: Cluster) {
    setSelected(cluster);
    setComplaints([]);
    setDetailsError("");
    setLoadingDetails(true);

    try {
      const result = await api<ComplaintWithAi[]>(
        `/api/complaints?cluster=${cluster.id}`,
      );
      setComplaints(result);
    } catch (error) {
      setDetailsError(
        error instanceof Error
          ? error.message
          : "Не удалось загрузить обращения",
      );
    } finally {
      setLoadingDetails(false);
    }
  }

  async function changeStatus(cluster: Cluster, status: ClusterStatus) {
    if (cluster.status === status) return;

    setUpdatingId(cluster.id);

    try {
      await api(`/api/clusters/${cluster.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });

      await onChanged();

      if (selected?.id === cluster.id) {
        setSelected({ ...cluster, status });
      }
    } catch (error) {
      alert(
        error instanceof Error ? error.message : "Не удалось изменить статус",
      );
    } finally {
      setUpdatingId(null);
    }
  }

  function exportToCSV() {
    if (filteredClusters.length === 0) return;

    const headers = [
      "ID",
      "Название",
      "Категория",
      "Район",
      "Количество обращений",
      "Срочность",
      "Статус",
      "Первое обращение",
      "Последнее обращение",
    ];

    const escapeCSV = (value: string | number) =>
      `"${String(value).replace(/"/g, '""')}"`;

    const rows = filteredClusters.map((cluster) => [
      cluster.id,
      cluster.title,
      cluster.categoryLabel,
      cluster.district?.name ?? "Не определён",
      cluster.count,
      cluster.urgencyLabel,
      STATUS_RU[cluster.status],
      new Date(cluster.firstAt).toLocaleString("ru-RU"),
      new Date(cluster.lastAt).toLocaleString("ru-RU"),
    ]);

    const csv = [
      headers.map(escapeCSV).join(";"),
      ...rows.map((row) => row.map(escapeCSV).join(";")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `citypulse-incidents-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <section className="incidents-section">
      <div className="incidents-header">
        <div>
          <h2>Инциденты</h2>
          <p>Обращения жителей, объединённые по проблемам</p>
        </div>

        <div className="incidents-header-actions">
          <span className="incident-count">
            {filteredClusters.length} из {clusters.length}
          </span>

          <button
            type="button"
            className="incident-export-button"
            onClick={exportToCSV}
            disabled={filteredClusters.length === 0}
          >
            <span>↓</span> Экспорт CSV
          </button>
        </div>
      </div>

      <div className="incident-filters">
        <input
          type="search"
          placeholder="Поиск по названию, району или ID..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <select
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as StatusFilter)
          }
        >
          <option value="all">Все статусы</option>
          <option value="open">Открытые</option>
          <option value="in_progress">В работе</option>
          <option value="resolved">Решённые</option>
        </select>
      </div>

      <div className="incidents-table-wrap">
        <table className="incidents-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Инцидент</th>
              <th>Категория</th>
              <th>Район</th>
              <th>Обращения</th>
              <th>Срочность</th>
              <th>Статус</th>
              <th>Последнее обращение</th>
              <th>Действие</th>
            </tr>
          </thead>

          <tbody>
            {filteredClusters.map((cluster) => (
              <tr key={cluster.id}>
                <td>#{cluster.id}</td>
                <td className="incident-title-cell">{cluster.title}</td>
                <td>{cluster.categoryLabel}</td>
                <td>{cluster.district?.name ?? "Не определён"}</td>
                <td>{cluster.count}</td>
                <td>
                  <span className={`urg urg-${cluster.urgency}`}>{cluster.urgencyLabel}</span>
                </td>

                <td>
                  <select
                    className="incident-status-select"
                    value={cluster.status}
                    disabled={updatingId === cluster.id}
                    onChange={(event) =>
                      changeStatus(cluster, event.target.value as ClusterStatus)
                    }
                    aria-label={`Статус инцидента ${cluster.id}`}
                  >
                    <option value="open">{STATUS_RU.open}</option>
                    <option value="in_progress">{STATUS_RU.in_progress}</option>
                    <option value="resolved">{STATUS_RU.resolved}</option>
                  </select>
                </td>

                <td>{ago(cluster.lastAt)}</td>

                <td>
                  <button
                    type="button"
                    className="incident-details-button"
                    onClick={() => openDetails(cluster)}
                  >
                    Подробнее
                  </button>
                </td>
              </tr>
            ))}

            {filteredClusters.length === 0 && (
              <tr>
                <td colSpan={9} className="incidents-empty">
                  Инциденты не найдены
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <div
          className="incident-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelected(null);
            }
          }}
        >
          <section
            className="incident-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="incident-modal-title"
          >
            <div className="incident-modal-header">
              <div>
                <span className="incident-modal-eyebrow">
                  Инцидент #{selected.id}
                </span>
                <h2 id="incident-modal-title">{selected.title}</h2>
              </div>

              <button
                type="button"
                className="incident-modal-close"
                onClick={() => setSelected(null)}
                aria-label="Закрыть"
              >
                ×
              </button>
            </div>

            <div className="incident-details-grid">
              <div>
                <span>Категория</span>
                <strong>{selected.categoryLabel}</strong>
              </div>

              <div>
                <span>Район</span>
                <strong>{selected.district?.name ?? "Не определён"}</strong>
              </div>

              <div>
                <span>Количество обращений</span>
                <strong>{selected.count}</strong>
              </div>

              <div>
                <span>Срочность</span>
                <strong>
                  <span className={`urg urg-${selected.urgency}`}>{selected.urgencyLabel}</span>
                </strong>
              </div>

              <div>
                <span>Статус</span>
                <strong>{STATUS_RU[selected.status]}</strong>
              </div>

              <div>
                <span>Последнее обращение</span>
                <strong>{ago(selected.lastAt)}</strong>
              </div>
            </div>

            <AiBrief
              url={`/api/ai/clusters/${selected.id}/brief`}
              field="brief"
              label="Сводка и кому передать"
            />
                        <HandoffPanel
              cluster={selected}
              onDone={onChanged}
              onStatusChanged={(status) =>
                setSelected((prev) => (prev ? { ...prev, status } : prev))
              }
            />

            <div className="incident-complaints-heading">
              <h3>Обращения жителей</h3>
              <span>{complaints.length}</span>
            </div>

            {loadingDetails && (
              <p className="incident-details-message">Загружаем обращения...</p>
            )}

            {detailsError && (
              <p className="incident-details-error">{detailsError}</p>
            )}

            {!loadingDetails && !detailsError && complaints.length === 0 && (
              <p className="incident-details-message">
                Обращения для этого инцидента не найдены.
              </p>
            )}

            {!loadingDetails && complaints.length > 0 && (
              <div className="incident-complaints-list">
                {complaints.map((complaint) => (
                  <article
                    className="incident-complaint-card"
                    key={complaint.id}
                  >
                    <div className="incident-complaint-top">
                      <strong>Обращение #{complaint.id}</strong>
                      <span>{ago(complaint.createdAt)}</span>
                    </div>

                    <p className="incident-complaint-text">{complaint.text}</p>

                    <div className="incident-complaint-meta">
                      <span>Категория: {complaint.categoryLabel}</span>
                      <span>Адрес: {complaint.address ?? "Не указан"}</span>
                      <span>
                        Район: {complaint.district?.name ?? "Не определён"}
                      </span>
                      <span>Срочность: {complaint.urgencyLabel}</span>
                    </div>

                    {complaint.ai && <GeminiCard ai={complaint.ai} />}

                                       <ReplyDraft complaintId={complaint.id} />

                    {complaint.urgencyReasons.length > 0 && (
                      <div className="incident-ai-reasons">
                        <strong>Почему ИИ определил такую срочность:</strong>
                        <ul>
                          {complaint.urgencyReasons.map((reason, index) => (
                            <li key={index}>{reason}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </section>
  );
}