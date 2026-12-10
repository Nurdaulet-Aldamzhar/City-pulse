import { useCallback, useEffect, useState } from "react";
import { residentApi } from "../resident-auth";
import "./NotificationCenter.css";

interface NotificationItem {
  id: number;
  complaintId: number | null;
  message: string;
  isRead: boolean;
  createdAt: number;
}

interface NotificationResponse {
  items: NotificationItem[];
  unreadCount: number;
}

interface Props {
  onOpenComplaint?: (complaintId: number) => void;
}

function formatNotificationDate(timestamp: number): string {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) return "Дата не указана";

  return date.toLocaleString("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function NotificationCenter({ onOpenComplaint }: Props) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadNotifications = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);

    try {
      const response = await residentApi<NotificationResponse>(
        "/api/notifications",
      );
      setItems(Array.isArray(response.items) ? response.items : []);
      setUnreadCount(Number(response.unreadCount) || 0);
      setError("");
    } catch (requestError) {
      if (!silent) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Не удалось загрузить уведомления.",
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();

    const interval = window.setInterval(() => {
      void loadNotifications(true);
    }, 15000);

    const refreshOnFocus = () => void loadNotifications(true);
    window.addEventListener("focus", refreshOnFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [loadNotifications]);

  async function markAsRead(item: NotificationItem) {
    if (item.isRead || busyId === item.id) return;

    setBusyId(item.id);
    try {
      await residentApi(`/api/notifications/${item.id}/read`, {
        method: "PATCH",
      });
      setItems((current) =>
        current.map((notification) =>
          notification.id === item.id
            ? { ...notification, isRead: true }
            : notification,
        ),
      );
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Не удалось отметить уведомление.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function markAllAsRead() {
    if (unreadCount === 0) return;

    setBusyId(-1);
    try {
      await residentApi("/api/notifications/read-all", { method: "PATCH" });
      setItems((current) =>
        current.map((item) => ({ ...item, isRead: true })),
      );
      setUnreadCount(0);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Не удалось обновить уведомления.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function openNotification(item: NotificationItem) {
    await markAsRead(item);
    if (item.complaintId && onOpenComplaint) {
      onOpenComplaint(item.complaintId);
      setIsOpen(false);
    }
  }

  return (
    <div className="cp-notifications">
      <button
        type="button"
        className={`cp-notifications__trigger${isOpen ? " is-open" : ""}`}
        aria-label={`Уведомления. Непрочитанных: ${unreadCount}`}
        aria-expanded={isOpen}
        onClick={() => {
          const next = !isOpen;
          setIsOpen(next);
          if (next) void loadNotifications();
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
        </svg>
        <span>Уведомления</span>
        {unreadCount > 0 && (
          <b className="cp-notifications__badge">
            {unreadCount > 99 ? "99+" : unreadCount}
          </b>
        )}
      </button>

      {isOpen && (
        <>
          <button
            type="button"
            className="cp-notifications__backdrop"
            aria-label="Закрыть уведомления"
            onClick={() => setIsOpen(false)}
          />
          <section className="cp-notifications__panel" aria-label="Ваши уведомления">
            <header className="cp-notifications__header">
              <div>
                <strong>Уведомления</strong>
                <span>
                  {unreadCount > 0
                    ? `${unreadCount} непрочитанных`
                    : "Всё просмотрено"}
                </span>
              </div>
              <button
                type="button"
                className="cp-notifications__close"
                onClick={() => setIsOpen(false)}
                aria-label="Закрыть"
              >
                ×
              </button>
            </header>

            {unreadCount > 0 && (
              <button
                type="button"
                className="cp-notifications__mark-all"
                onClick={() => void markAllAsRead()}
                disabled={busyId === -1}
              >
                Отметить все как прочитанные
              </button>
            )}

            {error && <p className="cp-notifications__error">{error}</p>}

            {loading ? (
              <div className="cp-notifications__empty">Загружаем уведомления…</div>
            ) : items.length === 0 ? (
              <div className="cp-notifications__empty">
                <span>♧</span>
                <strong>Пока нет уведомлений</strong>
                <p>Здесь появятся новости о движении ваших обращений.</p>
              </div>
            ) : (
              <div className="cp-notifications__list">
                {items.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={`cp-notifications__item${item.isRead ? " is-read" : " is-unread"}`}
                    onClick={() => void openNotification(item)}
                    disabled={busyId === item.id}
                  >
                    <span className="cp-notifications__item-icon">
                      {item.isRead ? "✓" : "●"}
                    </span>
                    <span className="cp-notifications__item-content">
                      <strong>{item.message}</strong>
                      <time>{formatNotificationDate(item.createdAt)}</time>
                      {item.complaintId && (
                        <small>Открыть обращение №{item.complaintId}</small>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <footer className="cp-notifications__footer">
              <span>Обновление автоматически · каждые 15 секунд</span>
              <button type="button" onClick={() => void loadNotifications()}>
                Обновить
              </button>
            </footer>
          </section>
        </>
      )}
    </div>
  );
}
