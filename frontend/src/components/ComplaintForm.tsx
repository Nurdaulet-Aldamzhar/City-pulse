import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import { Link } from "react-router-dom";
import { residentApi, residentTokenStore } from "../resident-auth";
import "./ComplaintForm.css";

interface Props {
  text: string;
  onTextChange: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}

interface ComplaintPhoto {
  id: number;
  url: string;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: number;
}

interface ComplaintResponse {
  id: number;
  category: string;
  categoryLabel: string;
  urgency: number;
  urgencyLabel: string;
  clusterId: number;
  clusterCount: number;
  merged: boolean;
  createdAt: number;
  claimToken?: string | null;
  photos?: ComplaintPhoto[];
}

interface SelectedPhoto {
  file: File;
  preview: string;
}

const MAX_PHOTOS = 5;
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PENDING_CLAIM_KEY = "cp_pending_complaint_claim_v1";

export function ComplaintForm({ text, onTextChange, textareaRef }: Props) {
  const [address, setAddress] = useState("");
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ComplaintResponse | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrls = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      for (const url of previewUrls.current) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  function handlePhotoSelection(files: FileList | null) {
    if (!files) return;

    const incoming = Array.from(files);
    const accepted: SelectedPhoto[] = [];
    let selectionError = "";

    for (const file of incoming) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        selectionError = `${file.name}: разрешены только JPG, PNG и WebP.`;
        continue;
      }

      if (file.size > MAX_PHOTO_SIZE) {
        selectionError = `${file.name}: размер фотографии превышает 5 МБ.`;
        continue;
      }

      const currentCount = photos.length + accepted.length;

      if (currentCount >= MAX_PHOTOS) {
        selectionError = "Можно добавить не более 5 фотографий.";
        break;
      }

      const preview = URL.createObjectURL(file);
      previewUrls.current.push(preview);

      accepted.push({ file, preview });
    }

    if (accepted.length) {
      setPhotos((current) => [...current, ...accepted].slice(0, MAX_PHOTOS));
    }

    setError(selectionError);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function removePhoto(index: number) {
    setPhotos((current) =>
      current.filter((_, photoIndex) => photoIndex !== index),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanText = text.trim();
    const cleanAddress = address.trim();

    if (cleanText.length < 8) {
      setError("Опишите проблему подробнее — минимум 8 символов.");
      return;
    }

    if (photos.length > MAX_PHOTOS) {
      setError("Можно прикрепить не более 5 фотографий.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const formData = new FormData();

      formData.append("text", cleanText);

      if (cleanAddress) {
        formData.append("address", cleanAddress);
      }

      for (const photo of photos) {
        formData.append("photos", photo.file);
      }

      const response = await residentApi<ComplaintResponse>("/api/complaints", {
        method: "POST",
        body: formData,
      });

      if (response.claimToken) {
        try {
          sessionStorage.setItem(
            PENDING_CLAIM_KEY,
            JSON.stringify({
              id: response.id,
              claimToken: response.claimToken,
            }),
          );
        } catch {
          // Регистрация обращения уже выполнена на сервере.
        }
      }

      setResult(response);
      onTextChange("");
      setAddress("");
      setPhotos([]);

      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не удалось отправить обращение. Попробуйте ещё раз.",
      );
    } finally {
      setLoading(false);
    }
  }

  function startNewComplaint() {
    setResult(null);
    setError("");
    setPhotos([]);
    setAddress("");
    onTextChange("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  return (
    <div className="cp-report-form">
      {!result ? (
        <form onSubmit={handleSubmit}>
          <label className="cp-report-form__label" htmlFor="complaint-text">
            ОПИШИТЕ ГОРОДСКУЮ ПРОБЛЕМУ
          </label>

          <textarea
            id="complaint-text"
            ref={textareaRef}
            className="cp-report-form__textarea"
            value={text}
            onChange={(event) => {
              onTextChange(event.target.value);
              setError("");
            }}
            placeholder="Например: возле нашего дома уже несколько дней не работает уличное освещение..."
            rows={6}
            maxLength={1500}
            minLength={8}
            required
            disabled={loading}
          />

          <div className="cp-report-form__counter">
            <span>Опишите, что произошло</span>
            <span>{text.length}/1500</span>
          </div>

          <label
            className="cp-report-form__label cp-report-form__address-label"
            htmlFor="complaint-address"
          >
            АДРЕС ИЛИ МЕСТО ПРОБЛЕМЫ
            <span>НЕОБЯЗАТЕЛЬНО</span>
          </label>

          <input
            id="complaint-address"
            className="cp-report-form__input"
            type="text"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="Улица, дом или ориентир"
            maxLength={200}
            disabled={loading}
          />

          <div className="cp-report-form__upload-section">
            <div className="cp-report-form__upload-heading">
              <div>
                <label
                  className="cp-report-form__label"
                  htmlFor="complaint-photos"
                >
                  ФОТОГРАФИИ ПРОБЛЕМЫ
                </label>
                <p>Помогите администрации лучше понять ситуацию.</p>
              </div>
              <span>
                {photos.length}/{MAX_PHOTOS}
              </span>
            </div>

            <input
              ref={fileInputRef}
              id="complaint-photos"
              className="cp-report-form__file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={loading || photos.length >= MAX_PHOTOS}
              onChange={(event) => handlePhotoSelection(event.target.files)}
            />

            <label
              htmlFor="complaint-photos"
              className={
                photos.length >= MAX_PHOTOS
                  ? "cp-report-form__dropzone disabled"
                  : "cp-report-form__dropzone"
              }
            >
              <span className="cp-report-form__dropzone-icon">＋</span>
              <strong>
                {photos.length >= MAX_PHOTOS
                  ? "Максимум фотографий добавлен"
                  : "Добавить фотографии"}
              </strong>
              <small>JPG, PNG или WebP · до 5 МБ на фото</small>
            </label>

            {photos.length > 0 && (
              <div className="cp-report-form__photo-grid">
                {photos.map((photo, index) => (
                  <div
                    className="cp-report-form__photo"
                    key={`${photo.file.name}-${photo.file.lastModified}-${index}`}
                  >
                    <img
                      src={photo.preview}
                      alt={`Фото проблемы ${index + 1}`}
                    />
                    <button
                      type="button"
                      onClick={() => removePhoto(index)}
                      disabled={loading}
                      aria-label="Удалить фотографию"
                      title="Удалить"
                    >
                      ×
                    </button>
                    <span>{(photo.file.size / 1024 / 1024).toFixed(1)} МБ</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div className="cp-report-form__error" role="alert">
              <span>!</span>
              {error}
            </div>
          )}

          <button
            className="cp-report-form__submit"
            type="submit"
            disabled={loading || text.trim().length < 8}
          >
            {loading ? (
              <>
                <span className="cp-report-form__spinner" />
                Отправляем обращение...
              </>
            ) : (
              <>
                Отправить обращение
                <span>↗</span>
              </>
            )}
          </button>

          <div className="cp-report-form__anonymous">
            <span>✓</span>
            Можно отправить без регистрации
          </div>
        </form>
      ) : (
        <section className="cp-report-success" aria-live="polite">
          <div className="cp-report-success__icon">✓</div>

          <span className="cp-report-success__eyebrow">
            ОБРАЩЕНИЕ ЗАРЕГИСТРИРОВАНО
          </span>

          <h2>Спасибо! Мы получили ваше обращение.</h2>

          <p className="cp-report-success__description">
            Система сохранила сообщение и выполнила первичный анализ. Ваше
            обращение передано в систему обработки.
          </p>

          <div className="cp-report-success__receipt">
            <span>НОМЕР ОБРАЩЕНИЯ</span>
            <strong>#{result.id}</strong>

            <div>
              <span>Категория</span>
              <strong>{result.categoryLabel}</strong>
            </div>

            <div>
              <span>Срочность по анализу AI</span>
              <strong>{result.urgencyLabel}</strong>
            </div>

            <div>
              <span>Прикреплено фотографий</span>
              <strong>{result.photos?.length ?? 0}</strong>
            </div>

            <div className="cp-report-success__status">
              <span>●</span>
              Зарегистрировано в системе
            </div>
          </div>

          {result.photos && result.photos.length > 0 && (
            <div className="cp-report-success__photos">
              <strong>Прикреплённые фотографии</strong>
              <div>
                {result.photos.map((photo) => (
                  <a
                    key={photo.id}
                    href={photo.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <img src={photo.url} alt={photo.originalName} />
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="cp-report-success__notice">
            <strong>Хотите знать, что будет дальше?</strong>
            <p>
              Войдите или создайте аккаунт, чтобы отслеживать статус обращения,
              историю изменений и ответ администрации.
            </p>
            <Link to="/login" className="cp-report-success__account-link">
              Войти или зарегистрироваться <span>↗</span>
            </Link>

            {result.claimToken && (
              <small>
                Номер обращения сохранён для привязки к аккаунту. Продолжите
                регистрацию в этой вкладке браузера.
              </small>
            )}

            {!result.claimToken && residentTokenStore.get() && (
              <Link to="/account" className="cp-report-success__account-link">
                Открыть личный кабинет <span>↗</span>
              </Link>
            )}
          </div>

          <div className="cp-report-success__disclaimer">
            Это подтверждение регистрации обращения в системе. Оно не означает,
            что проблема уже решена или рассмотрена администрацией.
          </div>

          <button
            type="button"
            className="cp-report-success__new"
            onClick={startNewComplaint}
          >
            Отправить ещё одно обращение
          </button>
        </section>
      )}
    </div>
  );
}
