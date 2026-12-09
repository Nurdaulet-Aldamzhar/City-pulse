import { useState, type FormEvent } from "react";
import { residentApi } from "../resident-auth";
import "./ResidentFeedbackCard.css";

export interface ResidentFeedback {
  id: number;
  resolutionRating: number;
  speedRating: number;
  platformRating: number;
  comment: string | null;
  createdAt: number;
}

interface Props {
  complaintId: number;
  status?: string | null;
  feedback: ResidentFeedback | null;
  onSubmitted: () => void | Promise<void>;
}

const RATING_FIELDS = [
  {
    key: "resolutionRating",
    title: "Качество решения проблемы",
    description: "Насколько вас устраивает результат?",
  },
  {
    key: "speedRating",
    title: "Скорость решения",
    description: "Насколько быстро рассмотрели обращение?",
  },
  {
    key: "platformRating",
    title: "Удобство платформы",
    description: "Насколько удобно пользоваться CityPulse AI?",
  },
] as const;

type RatingKey = (typeof RATING_FIELDS)[number]["key"];

const RATING_LABELS: Record<number, string> = {
  1: "Очень плохо",
  2: "Плохо",
  3: "Нормально",
  4: "Хорошо",
  5: "Отлично",
};

function isResolved(status?: string | null): boolean {
  const value = (status || "").toLowerCase().trim();

  return value === "resolved" || value === "closed";
}

export function ResidentFeedbackCard({
  complaintId,
  status,
  feedback,
  onSubmitted,
}: Props) {
  const [opened, setOpened] = useState(false);
  const [ratings, setRatings] = useState<Record<RatingKey, number>>({
    resolutionRating: 0,
    speedRating: 0,
    platformRating: 0,
  });
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!isResolved(status)) {
    return null;
  }

  if (feedback) {
    return (
      <section className="resident-feedback resident-feedback--done">
        <div className="resident-feedback__done-icon">✓</div>
        <div className="resident-feedback__done-content">
          <strong>Спасибо за ваш отзыв!</strong>
          <p>
            Вы оценили результат: {feedback.resolutionRating}/5, скорость:{" "}
            {feedback.speedRating}/5, платформу: {feedback.platformRating}/5.
          </p>
        </div>
        <span className="resident-feedback__done-badge">Отправлено</span>
      </section>
    );
  }

  function changeRating(key: RatingKey, value: number) {
    setRatings((current) => ({
      ...current,
      [key]: value,
    }));
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (Object.values(ratings).some((value) => value < 1 || value > 5)) {
      setError("Пожалуйста, поставьте оценку во всех трёх разделах.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      await residentApi<ResidentFeedback>(
        `/api/complaints/${complaintId}/feedback`,
        {
          method: "POST",
          body: JSON.stringify({
            ...ratings,
            comment: comment.trim() || undefined,
          }),
        },
      );

      setOpened(false);
      await onSubmitted();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не удалось отправить отзыв. Попробуйте ещё раз.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="resident-feedback">
      <div className="resident-feedback__intro">
        <div className="resident-feedback__intro-icon">★</div>
        <div>
          <strong>Проблема решена?</strong>
          <p>Оцените результат — ваше мнение поможет улучшить город.</p>
        </div>
        <button
          type="button"
          className="resident-feedback__open-button"
          onClick={() => setOpened((value) => !value)}
        >
          {opened ? "Скрыть" : "Оценить"}
          <span>{opened ? "⌃" : "↗"}</span>
        </button>
      </div>

      {opened && (
        <form className="resident-feedback__form" onSubmit={handleSubmit}>
          {RATING_FIELDS.map((field) => (
            <div className="resident-feedback__rating-row" key={field.key}>
              <div className="resident-feedback__rating-copy">
                <strong>{field.title}</strong>
                <p>{field.description}</p>
              </div>

              <div
                className="resident-feedback__stars"
                role="group"
                aria-label={field.title}
              >
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={
                      value <= ratings[field.key]
                        ? "resident-feedback__star selected"
                        : "resident-feedback__star"
                    }
                    aria-label={`${value} из 5`}
                    aria-pressed={ratings[field.key] === value}
                    disabled={saving}
                    onClick={() => changeRating(field.key, value)}
                  >
                    ★
                  </button>
                ))}
              </div>

              <span className="resident-feedback__rating-label">
                {ratings[field.key] > 0
                  ? RATING_LABELS[ratings[field.key]]
                  : "Выберите оценку"}
              </span>
            </div>
          ))}

          <label className="resident-feedback__comment-label">
            Комментарий
            <span>Необязательно</span>
          </label>

          <textarea
            className="resident-feedback__textarea"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="Поделитесь впечатлениями о решении проблемы..."
            rows={3}
            maxLength={1000}
            disabled={saving}
          />

          <div className="resident-feedback__form-bottom">
            <span>{comment.length}/1000</span>
            <button
              type="submit"
              className="resident-feedback__submit"
              disabled={
                saving || Object.values(ratings).some((value) => value === 0)
              }
            >
              {saving ? "Отправляем..." : "Отправить отзыв"}
              {!saving && <span>↗</span>}
            </button>
          </div>

          {error && (
            <p className="resident-feedback__error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
