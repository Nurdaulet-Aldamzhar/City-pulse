import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import {
  ComplaintPhotoGallery,
  type ComplaintPhotoItem,
} from "../components/ComplaintPhotoGallery";
import "./AdminComplaintPhotosPage.css";

interface AiInsight {
  summary: string;
  photoDescription: string;
  photoMatchesText: boolean | null;
  severity: number;
  severityReason: string;
  advice: string;
}

const SEVERITY_LABELS: Record<number, string> = {
  1: "Неудобство",
  2: "Заметный риск",
  3: "Угроза жизни или здоровью",
};

interface AdminComplaint {
  id: number;
  text: string;
  address: string | null;
  categoryLabel: string;
  createdAt: number;
  photos: ComplaintPhotoItem[];
  ai?: AiInsight | null;
}

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "Дата не указана";
  }

  return date.toLocaleString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AdminComplaintPhotosPage() {
  const [complaints, setComplaints] = useState<AdminComplaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await api<AdminComplaint[]>("/api/complaints?limit=200");

      if (!Array.isArray(data)) {
        throw new Error("Сервер вернул некорректный список обращений.");
      }

      setComplaints(
        data.filter((complaint) => (complaint.photos?.length ?? 0) > 0),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не удалось загрузить фотообращения.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Фотообращения — CityPulse AI";
    void loadComplaints();
  }, [loadComplaints]);

  const filtered = complaints.filter((complaint) => {
    const query = search.trim().toLowerCase();

    if (!query) return true;

    return (
      String(complaint.id).includes(query) ||
      complaint.text.toLowerCase().includes(query) ||
      (complaint.address || "").toLowerCase().includes(query) ||
      (complaint.categoryLabel || "").toLowerCase().includes(query)
    );
  });

  const photoCount = complaints.reduce(
    (total, complaint) => total + (complaint.photos?.length ?? 0),
    0,
  );

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <Link className="admin-brand" to="/admin">
          <span className="admin-brand-icon">CP</span>
          <span className="admin-brand-text">
            <strong>CityPulse</strong>
            <small>AI PLATFORM</small>
          </span>
        </Link>

        <div className="admin-sidebar-label">РАБОЧЕЕ ПРОСТРАНСТВО</div>

        <nav className="admin-nav" aria-label="Навигация администрации">
          <Link className="admin-nav-item" to="/admin">
            <span className="admin-nav-icon">⌂</span>
            Обзор
          </Link>

          <Link className="admin-nav-item" to="/admin">
            <span className="admin-nav-icon">⌖</span>
            Карта города
          </Link>

          <Link className="admin-nav-item" to="/admin">
            <span className="admin-nav-icon">▤</span>
            Инциденты
          </Link>

          <Link className="admin-nav-item" to="/admin">
            <span className="admin-nav-icon">✧</span>
            AI-сигналы
          </Link>

          <Link className="admin-nav-item" to="/admin">
            <span className="admin-nav-icon">▥</span>
            Категории
          </Link>

          <Link className="admin-nav-item" to="/admin">
            <span className="admin-nav-icon">◷</span>
            Последние обращения
          </Link>

          <Link className="admin-nav-item active" to="/admin/photos">
            <span className="admin-nav-icon">▧</span>
            Фотообращения и ИИ
          </Link>
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-sidebar-version">CITYPULSE AI · ADMIN</div>
        </div>
      </aside>

      <div className="admin-main">
        <main className="admin-photos-page">
          <div className="admin-photos-page__container">
            <div className="admin-photos-page__breadcrumb">
              <Link to="/admin">Администрация</Link>
              <span>/</span>
              <strong>Фотообращения</strong>
            </div>

            <header className="admin-photos-page__heading">
              <div>
                <span className="admin-photos-page__eyebrow">
                  CITYPULSE AI · МАТЕРИАЛЫ ОБРАЩЕНИЙ
                </span>
                <h1>Фотографии жителей</h1>
                <p>
                  Просматривайте визуальные материалы, прикреплённые к
                  городским обращениям.
                </p>
              </div>

              <button
                type="button"
                className="admin-photos-page__refresh"
                onClick={() => void loadComplaints()}
                disabled={loading}
              >
                ⟳ Обновить
              </button>
            </header>

            <section className="admin-photos-page__stats">
              <article>
                <span>Обращения с фото</span>
                <strong>{complaints.length}</strong>
              </article>
              <article>
                <span>Всего фотографий</span>
                <strong>{photoCount}</strong>
              </article>
            </section>

            <div className="admin-photos-page__toolbar">
              <label>
                <span>⌕</span>
                <input
                  type="search"
                  placeholder="Поиск по номеру, тексту или адресу..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
            </div>

            {error && (
              <div className="admin-photos-page__error" role="alert">
                <div>
                  <strong>Не удалось загрузить фотообращения</strong>
                  <p>{error}</p>
                  <small>
                    Убедитесь, что вы вошли в административную панель.
                  </small>
                </div>
                <button type="button" onClick={() => void loadComplaints()}>
                  Повторить
                </button>
              </div>
            )}

            {loading ? (
              <div className="admin-photos-page__empty">
                Загружаем фотографии...
              </div>
            ) : !error && filtered.length === 0 ? (
              <div className="admin-photos-page__empty">
                <span>▧</span>
                <strong>
                  {complaints.length === 0
                    ? "Пока нет обращений с фотографиями"
                    : "Ничего не найдено"}
                </strong>
                <p>
                  Здесь будут отображаться фотографии, которые жители
                  прикрепляют к обращениям.
                </p>
              </div>
            ) : (
              <div className="admin-photos-page__list">
                {filtered.map((complaint) => (
                  <article
                    className="admin-photos-page__card"
                    key={complaint.id}
                  >
                    <div className="admin-photos-page__card-header">
                      <div>
                        <span>ОБРАЩЕНИЕ №{complaint.id}</span>
                        <h2>{complaint.categoryLabel}</h2>
                      </div>
                      <time>{formatDate(complaint.createdAt)}</time>
                    </div>

                    <p className="admin-photos-page__description">
                      {complaint.text}
                    </p>

                    {complaint.address && (
                      <div className="admin-photos-page__address">
                        <span>⌖</span>
                        {complaint.address}
                      </div>
                    )}

                    <ComplaintPhotoGallery photos={complaint.photos} />

                    {complaint.ai && (
                      <section className="admin-photos-page__ai">
                        <div className="admin-photos-page__ai-header">
                          <strong>Разбор ИИ</strong>
                          <span
                            className={`admin-photos-page__ai-badge is-level-${complaint.ai.severity}`}
                          >
                            Опасность {complaint.ai.severity}/3 ·{" "}
                            {SEVERITY_LABELS[complaint.ai.severity] ?? ""}
                          </span>
                        </div>

                        {complaint.ai.summary && (
                          <p className="admin-photos-page__ai-summary">
                            {complaint.ai.summary}
                          </p>
                        )}

                        <dl className="admin-photos-page__ai-list">
                          {complaint.ai.photoDescription && (
                            <div>
                              <dt>Что на фото</dt>
                              <dd>{complaint.ai.photoDescription}</dd>
                            </div>
                          )}
                          {complaint.ai.photoMatchesText !== null && (
                            <div>
                              <dt>Фото и текст</dt>
                              <dd>
                                {complaint.ai.photoMatchesText
                                  ? "Фото совпадает с текстом обращения"
                                  : "Фото не совпадает с текстом обращения"}
                              </dd>
                            </div>
                          )}
                          {complaint.ai.severityReason && (
                            <div>
                              <dt>Почему такая оценка</dt>
                              <dd>{complaint.ai.severityReason}</dd>
                            </div>
                          )}
                          {complaint.ai.advice && (
                            <div>
                              <dt>Что сделать</dt>
                              <dd>{complaint.ai.advice}</dd>
                            </div>
                          )}
                        </dl>
                      </section>
                    )}

                    <div className="admin-photos-page__card-footer">
                      <span>{complaint.photos.length} фотографий</span>
                      <span>Материалы обращения</span>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <footer className="admin-photos-page__footer">
              <Link to="/admin">← Вернуться в панель администрации</Link>
              <span>CityPulse AI · Петропавловск</span>
            </footer>
          </div>
        </main>
      </div>
    </div>
  );
}