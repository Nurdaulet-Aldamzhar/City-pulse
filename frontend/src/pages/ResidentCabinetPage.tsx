import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { ResidentUser } from "../resident-auth";
import { residentApi } from "../resident-auth";
import { NotificationCenter } from "../components/NotificationCenter";
import {
  ComplaintPhotoGallery,
  type ComplaintPhotoItem,
} from "../components/ComplaintPhotoGallery";
import {
  ResidentFeedbackCard,
  type ResidentFeedback,
} from "../components/ResidentFeedbackCard";
import "./ResidentCabinetPage.css";

interface Props {
  user: ResidentUser;
  onLogout: () => void;
}

interface StatusHistoryItem {
  id: number;
  status: string;
  comment: string | null;
  createdAt: number;
}

interface ResidentComplaint {
  id: number;
  text: string;
  address: string | null;
  category: string;
  categoryLabel: string;
  urgency?: number;
  urgencyLabel?: string;
  district?:
    | string
    | {
        id?: string;
        name?: string;
        label?: string;
      }
    | null;
  clusterId?: number | null;
  createdAt: number;
  status?: string | null;
  statusHistory?: StatusHistoryItem[];
  feedback: ResidentFeedback | null;
  photos?: ComplaintPhotoItem[];
}

type FilterType = "all" | "submitted" | "in_progress" | "resolved";

const PENDING_CLAIM_KEY = "cp_pending_complaint_claim_v1";

const STATUS_INFO: Record<string, { label: string; className: string }> = {
  submitted: { label: "Отправлено", className: "submitted" },
  new: { label: "Новое", className: "submitted" },
  received: { label: "Получено", className: "submitted" },
  accepted: { label: "Принято", className: "progress" },
  open: { label: "Принято", className: "progress" },
  in_progress: { label: "В работе", className: "progress" },
  processing: { label: "В работе", className: "progress" },
  resolved: { label: "Решено", className: "resolved" },
  closed: { label: "Решено", className: "resolved" },
  rejected: { label: "Отклонено", className: "rejected" },
};

function normalizeStatus(status?: string | null): string {
  return (status || "submitted")
    .toLowerCase()
    .trim()
    .replace(/-/g, "_")
    .replace(/ /g, "_");
}

function getStatus(status?: string | null) {
  return (
    STATUS_INFO[normalizeStatus(status)] ?? {
      label: "На рассмотрении",
      className: "submitted",
    }
  );
}

function getStatusGroup(status?: string | null): FilterType {
  const normalized = normalizeStatus(status);

  if (["resolved", "closed"].includes(normalized)) {
    return "resolved";
  }

  if (["accepted", "open", "in_progress", "processing"].includes(normalized)) {
    return "in_progress";
  }

  return "submitted";
}

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "Дата не указана";
  }

  return date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatDateTime(timestamp: number): string {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "Дата не указана";
  }

  return date.toLocaleString("ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getDistrictName(district: ResidentComplaint["district"]): string {
  if (!district) return "";
  if (typeof district === "string") return district;

  return district.name || district.label || district.id || "";
}

function getCategoryIcon(category: string): string {
  const value = category.toLowerCase();

  if (value.includes("road") || value.includes("дорог")) return "⌁";
  if (value.includes("light") || value.includes("свет")) return "☼";
  if (value.includes("waste") || value.includes("мусор")) return "♲";
  if (value.includes("heat") || value.includes("отоп")) return "♨";
  if (value.includes("water") || value.includes("вод")) return "≈";
  if (value.includes("snow") || value.includes("снег")) return "❄";

  return "◎";
}

interface PendingClaim {
  id: number;
  claimToken: string;
}

function readPendingClaim(): PendingClaim | null {
  try {
    const raw = sessionStorage.getItem(PENDING_CLAIM_KEY);

    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<PendingClaim>;

    if (
      !Number.isSafeInteger(parsed.id) ||
      typeof parsed.claimToken !== "string" ||
      !/^[a-f0-9]{64}$/i.test(parsed.claimToken)
    ) {
      sessionStorage.removeItem(PENDING_CLAIM_KEY);
      return null;
    }

    return {
      id: parsed.id as number,
      claimToken: parsed.claimToken,
    };
  } catch {
    return null;
  }
}

export function ResidentCabinetPage({ user, onLogout }: Props) {
  const [complaints, setComplaints] = useState<ResidentComplaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [claimMessage, setClaimMessage] = useState("");
  const [filter, setFilter] = useState<FilterType>("all");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    setError("");
    setClaimMessage("");

    try {
      const pendingClaim = readPendingClaim();

      if (pendingClaim) {
        try {
          await residentApi(`/api/complaints/${pendingClaim.id}/claim`, {
            method: "POST",
            body: JSON.stringify({
              claimToken: pendingClaim.claimToken,
            }),
          });

          sessionStorage.removeItem(PENDING_CLAIM_KEY);
          setClaimMessage(
            `Обращение №${pendingClaim.id} добавлено в ваш аккаунт.`,
          );
        } catch (claimError) {
          setClaimMessage(
            claimError instanceof Error
              ? `Не удалось привязать обращение №${pendingClaim.id}: ${claimError.message}`
              : "Не удалось привязать ранее отправленное обращение.",
          );
        }
      }

      const data = await residentApi<ResidentComplaint[]>("/api/complaints/my");

      if (!Array.isArray(data)) {
        throw new Error("Сервер вернул некорректный список обращений.");
      }

      setComplaints(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не удалось загрузить историю обращений.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Личный кабинет — CityPulse AI";
    void loadComplaints();
  }, [loadComplaints]);

  const stats = useMemo(
    () => ({
      total: complaints.length,
      submitted: complaints.filter(
        (item) => getStatusGroup(item.status) === "submitted",
      ).length,
      inProgress: complaints.filter(
        (item) => getStatusGroup(item.status) === "in_progress",
      ).length,
      resolved: complaints.filter(
        (item) => getStatusGroup(item.status) === "resolved",
      ).length,
    }),
    [complaints],
  );

  const filteredComplaints = useMemo(() => {
    const query = search.trim().toLowerCase();

    return complaints.filter((item) => {
      const matchesFilter =
        filter === "all" || getStatusGroup(item.status) === filter;

      const matchesSearch =
        !query ||
        item.text.toLowerCase().includes(query) ||
        (item.address || "").toLowerCase().includes(query) ||
        (item.categoryLabel || "").toLowerCase().includes(query) ||
        String(item.id).includes(query);

      return matchesFilter && matchesSearch;
    });
  }, [complaints, filter, search]);

  const initial = user.name.trim().charAt(0).toUpperCase() || "Ж";

  const openComplaintFromNotification = useCallback((complaintId: number) => {
    setFilter("all");
    setSearch("");
    setExpandedId(complaintId);
    window.setTimeout(() => {
      document
        .getElementById(`resident-complaint-${complaintId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  }, []);

  return (
    <main className="resident-dashboard">
      <div className="resident-dashboard__container">
        <header className="resident-dashboard__topbar">
          <Link to="/" className="resident-dashboard__brand">
            <span className="resident-dashboard__brand-icon">✳</span>
            <span>
              CityPulse <strong>AI</strong>
            </span>
          </Link>

          <nav className="resident-dashboard__topnav">
            <Link to="/">Главная</Link>
            <Link to="/report">Новое обращение</Link>
          </nav>

          <div className="resident-dashboard__topbar-actions">
            <NotificationCenter onOpenComplaint={openComplaintFromNotification} />
            <button
              type="button"
              className="resident-dashboard__logout"
              onClick={onLogout}
            >
              <span aria-hidden="true">↗</span>
              Выйти
            </button>
          </div>
        </header>

        <section className="resident-dashboard__welcome">
          <div>
            <div className="resident-dashboard__eyebrow">
              <span className="resident-dashboard__live-dot" />
              ЛИЧНЫЙ КАБИНЕТ ЖИТЕЛЯ
            </div>

            <h1>
              Добро пожаловать,
              <br />
              <span>{user.name}!</span>
            </h1>

            <p>
              Здесь собраны ваши обращения и информация о том, как продвигается
              решение городских проблем.
            </p>
          </div>

          <div className="resident-dashboard__welcome-art" aria-hidden="true">
            <div className="resident-dashboard__art-circle">
              <span>✳</span>
            </div>
            <div className="resident-dashboard__art-caption">
              YOUR CITY
              <strong>YOUR VOICE</strong>
            </div>
          </div>
        </section>

        <section className="resident-dashboard__stats">
          <article className="resident-dashboard__stat-card resident-dashboard__stat-card--main">
            <div className="resident-dashboard__stat-top">
              <span>Всего обращений</span>
              <span className="resident-dashboard__stat-icon">◎</span>
            </div>
            <strong>{stats.total}</strong>
            <p>Все ваши сообщения городу</p>
          </article>

          <article className="resident-dashboard__stat-card">
            <div className="resident-dashboard__stat-top">
              <span>Отправлено</span>
              <span className="resident-dashboard__stat-icon">↗</span>
            </div>
            <strong>{stats.submitted}</strong>
            <p>Ожидают рассмотрения</p>
          </article>

          <article className="resident-dashboard__stat-card">
            <div className="resident-dashboard__stat-top">
              <span>В работе</span>
              <span className="resident-dashboard__stat-icon">◷</span>
            </div>
            <strong>{stats.inProgress}</strong>
            <p>Находятся в обработке</p>
          </article>

          <article className="resident-dashboard__stat-card">
            <div className="resident-dashboard__stat-top">
              <span>Решено</span>
              <span className="resident-dashboard__stat-icon">✓</span>
            </div>
            <strong>{stats.resolved}</strong>
            <p>Завершённые обращения</p>
          </article>
        </section>

        <div className="resident-dashboard__layout">
          <aside className="resident-dashboard__sidebar">
            <section className="resident-dashboard__profile-card">
              <div className="resident-dashboard__avatar">
                {initial}
                <span className="resident-dashboard__avatar-status" />
              </div>

              <h2>{user.name}</h2>
              <p className="resident-dashboard__profile-role">
                Житель CityPulse AI
              </p>

              <div className="resident-dashboard__profile-divider" />

              <div className="resident-dashboard__profile-detail">
                <span className="resident-dashboard__detail-icon">@</span>
                <div>
                  <small>Электронная почта</small>
                  <strong>{user.email}</strong>
                </div>
              </div>

              <div className="resident-dashboard__profile-detail">
                <span className="resident-dashboard__detail-icon">⌖</span>
                <div>
                  <small>Город</small>
                  <strong>Петропавловск</strong>
                </div>
              </div>

              <div className="resident-dashboard__profile-note">
                <span>✓</span>
                Аккаунт активен
              </div>
            </section>

            <section className="resident-dashboard__help-card">
              <div className="resident-dashboard__help-icon">?</div>
              <h3>Есть проблема?</h3>
              <p>
                Расскажите о ней, чтобы администрация могла обратить на неё
                внимание.
              </p>
              <Link to="/report" className="resident-dashboard__help-link">
                Создать обращение <span>↗</span>
              </Link>
            </section>
          </aside>

          <section className="resident-dashboard__content" id="my-complaints">
            <div className="resident-dashboard__section-heading">
              <div>
                <div className="resident-dashboard__eyebrow">
                  ВАША АКТИВНОСТЬ
                </div>
                <h2>История обращений</h2>
                <p>Следите за состоянием отправленных сообщений.</p>
              </div>

              <button
                type="button"
                className="resident-dashboard__refresh"
                onClick={() => void loadComplaints()}
                disabled={loading}
                title="Обновить историю"
              >
                <span aria-hidden="true">⟳</span>
                Обновить
              </button>
            </div>

            {claimMessage && (
              <div className="resident-dashboard__privacy">
                <span aria-hidden="true">✓</span>
                {claimMessage}
              </div>
            )}

            <div className="resident-dashboard__filters">
              <div className="resident-dashboard__filter-tabs">
                {(
                  [
                    ["all", "Все"],
                    ["submitted", "Отправлено"],
                    ["in_progress", "В работе"],
                    ["resolved", "Решено"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={
                      filter === value
                        ? "resident-dashboard__filter active"
                        : "resident-dashboard__filter"
                    }
                    onClick={() => setFilter(value)}
                  >
                    {label}
                    {value === "all" && <span>{stats.total}</span>}
                  </button>
                ))}
              </div>

              <label className="resident-dashboard__search">
                <span aria-hidden="true">⌕</span>
                <input
                  type="search"
                  placeholder="Поиск обращений..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
            </div>

            {error && (
              <div className="resident-dashboard__error" role="alert">
                <div>
                  <strong>Не удалось загрузить обращения</strong>
                  <p>{error}</p>
                </div>
                <button type="button" onClick={() => void loadComplaints()}>
                  Повторить
                </button>
              </div>
            )}

            {loading ? (
              <div className="resident-dashboard__loading">
                <span className="resident-dashboard__spinner" />
                <p>Загружаем ваши обращения...</p>
              </div>
            ) : !error && filteredComplaints.length === 0 ? (
              <div className="resident-dashboard__empty">
                <div className="resident-dashboard__empty-icon">◎</div>
                <h3>
                  {complaints.length === 0
                    ? "Пока нет обращений"
                    : "Ничего не найдено"}
                </h3>
                <p>
                  {complaints.length === 0
                    ? "Когда вы отправите обращение, оно появится здесь. Вы сможете следить за его статусом."
                    : "Попробуйте изменить фильтр или поисковый запрос."}
                </p>

                {complaints.length === 0 && (
                  <Link
                    to="/report"
                    className="resident-dashboard__primary-button"
                  >
                    Сообщить о проблеме <span>↗</span>
                  </Link>
                )}
              </div>
            ) : (
              <div className="resident-dashboard__complaint-list">
                {filteredComplaints.map((complaint) => {
                  const status = getStatus(complaint.status);
                  const district = getDistrictName(complaint.district);
                  const expanded = expandedId === complaint.id;
                  const history = complaint.statusHistory ?? [];

                  return (
                    <article
                      className="resident-dashboard__complaint"
                      id={`resident-complaint-${complaint.id}`}
                      key={complaint.id}
                    >
                      <div className="resident-dashboard__complaint-icon">
                        {getCategoryIcon(complaint.category)}
                      </div>

                      <div className="resident-dashboard__complaint-main">
                        <div className="resident-dashboard__complaint-meta">
                          <span>ОБРАЩЕНИЕ №{complaint.id}</span>
                          <span>{formatDate(complaint.createdAt)}</span>
                        </div>

                        <h3>
                          {complaint.categoryLabel || "Городская проблема"}
                        </h3>

                        <p className="resident-dashboard__complaint-text">
                          {complaint.text}
                        </p>

                        {(complaint.address || district) && (
                          <div className="resident-dashboard__complaint-address">
                            <span aria-hidden="true">⌖</span>
                            {[complaint.address, district]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        )}

                        <ComplaintPhotoGallery photos={complaint.photos} />

                        <div className="resident-dashboard__complaint-bottom">
                          <span
                            className={`resident-dashboard__status resident-dashboard__status--${status.className}`}
                          >
                            <span />
                            {status.label}
                          </span>

                          {complaint.urgencyLabel && (
                            <span className="resident-dashboard__urgency">
                              Срочность: {complaint.urgencyLabel}
                            </span>
                          )}

                          <button
                            type="button"
                            className="resident-dashboard__history-toggle"
                            onClick={() =>
                              setExpandedId(expanded ? null : complaint.id)
                            }
                          >
                            {expanded ? "Скрыть историю" : "История статусов"}
                            <span>{expanded ? "⌃" : "⌄"}</span>
                          </button>
                        </div>

                        {expanded && (
                          <div className="resident-dashboard__timeline">
                            {history.length === 0 ? (
                              <p className="resident-dashboard__timeline-empty">
                                История изменений пока отсутствует.
                              </p>
                            ) : (
                              history.map((event, index) => {
                                const eventStatus = getStatus(event.status);

                                return (
                                  <div
                                    className="resident-dashboard__timeline-item"
                                    key={event.id}
                                  >
                                    <span
                                      className={`resident-dashboard__timeline-dot resident-dashboard__timeline-dot--${eventStatus.className}`}
                                    />
                                    <div>
                                      <strong>{eventStatus.label}</strong>
                                      <p>{event.comment}</p>
                                      <time>
                                        {formatDateTime(event.createdAt)}
                                      </time>
                                    </div>
                                    {index < history.length - 1 && (
                                      <span className="resident-dashboard__timeline-line" />
                                    )}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}

                        <ResidentFeedbackCard
                          complaintId={complaint.id}
                          status={complaint.status}
                          feedback={complaint.feedback}
                          onSubmitted={loadComplaints}
                        />
                      </div>

                      <div className="resident-dashboard__complaint-id">
                        #{complaint.id}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            <div className="resident-dashboard__privacy">
              <span aria-hidden="true">⌑</span>
              Ваши обращения видны только вам в личном кабинете.
            </div>
          </section>
        </div>

        <footer className="resident-dashboard__footer">
          <span>© {new Date().getFullYear()} CityPulse AI</span>
          <span>Петропавловск · Умный город начинается с тебя</span>
          <Link to="/">На главную ↗</Link>
        </footer>
      </div>
    </main>
  );
}
