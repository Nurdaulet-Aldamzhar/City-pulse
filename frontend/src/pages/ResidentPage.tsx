import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import "./ResidentPage.css";

const ARROW = (
  <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
    <path
      d="M4 12 12 4M5.5 4H12v6.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const CAPABILITIES = [
  "Обращение без регистрации",
  "AI определяет тему и срочность",
  "Похожие жалобы объединяются",
  "Открытая карта проблем",
];

const CATEGORIES = [
  { icon: "🚧", title: "Дороги", text: "Ямы, разрушенное покрытие, опасные переходы и тротуары", tone: "amber" },
  { icon: "💡", title: "Освещение", text: "Не работают фонари, тёмные дворы и улицы", tone: "yellow" },
  { icon: "♻️", title: "Мусор и чистота", text: "Переполненные контейнеры, стихийные свалки, уборка", tone: "green" },
  { icon: "🔥", title: "Отопление и ЖКХ", text: "Холодные батареи, вода, аварии на сетях", tone: "red" },
];

const STEPS = [
  { title: "Вы сообщаете", text: "Опишите проблему своими словами, укажите адрес и приложите фото." },
  { title: "AI анализирует", text: "Определяет тему, район и срочность, связывает похожие обращения." },
  { title: "Город реагирует", text: "Администрация видит сигналы, приоритеты и меняет статусы." },
  { title: "Вы следите", text: "В личном кабинете видно, что происходит с вашим обращением." },
];

interface LiveStats {
  complaints: number;
  incidents: number;
  merged: number;
}

export function ResidentPage() {
  const [live, setLive] = useState<LiveStats | null>(null);

  useEffect(() => {
    document.title = "CityPulse AI — ваш город, ваш голос";
  }, []);

  // Реальные цифры из публичного API. Если сервер недоступен, блок просто скрывается.
  useEffect(() => {
    let active = true;
    api<{ points: { clusterId: number }[] }>("/api/public/map?hours=168")
      .then((data) => {
        if (!active) return;
        const complaints = data.points.length;
        const incidents = new Set(data.points.map((p) => p.clusterId)).size;
        if (complaints > 0) setLive({ complaints, incidents, merged: complaints - incidents });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const fmt = (n: number) => n.toLocaleString("ru-RU");

  return (
    <main className="hp">
      {/* ───────── HERO ───────── */}
      <section className="hp-hero">
        <div className="hp-hero__glow" aria-hidden="true" />
        <div className="hp-wrap hp-hero__grid">
          <div className="hp-hero__copy">
            <div className="hp-pill">
              <span className="hp-pill__dot" />
              Петропавловск · Северо-Казахстанская область
            </div>
            <h1>
              Город, который
              <br />
              <span>слышит жителей.</span>
            </h1>
            <p className="hp-lead">
              CityPulse AI превращает обращения жителей в понятную картину
              городских проблем: определяет категорию, объединяет похожие жалобы
              и предупреждает администрацию о нарастающих проблемах.
            </p>
            <div className="hp-actions">
              <Link className="hp-btn hp-btn--primary" to="/report">
                Сообщить о проблеме {ARROW}
              </Link>
              <Link className="hp-btn hp-btn--ghost" to="/map">
                Открыть карту
              </Link>
            </div>
            <ul className="hp-trust">
              <li>Без регистрации</li>
              <li>AI-анализ текста</li>
              <li>Статусы в кабинете</li>
            </ul>
          </div>

          <div className="hp-visual" aria-hidden="true">
            <div className="hp-window">
              <div className="hp-window__bar">
                <i /><i /><i />
                <span>citypulse.ai / карта</span>
              </div>
              <div className="hp-map">
                <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">
                  <defs>
                    <pattern id="hp-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <path d="M20 0H0V20" fill="none" stroke="rgba(255,255,255,.05)" />
                    </pattern>
                  </defs>
                  <rect width="400" height="300" fill="url(#hp-grid)" />
                  <g fill="none" stroke="rgba(255,255,255,.13)" strokeWidth="9" strokeLinecap="round">
                    <path d="M-10 210 C90 190 150 120 260 130 S380 60 420 40" />
                    <path d="M60 -10 C80 90 120 170 110 310" />
                    <path d="M230 -10 C250 80 240 200 300 310" />
                    <path d="M-10 80 C100 90 220 60 420 150" />
                  </g>
                  <g fill="none" stroke="rgba(94,234,212,.35)" strokeWidth="1.5" strokeDasharray="4 5">
                    <path d="M200 90 L200 150 L270 170 Z" />
                  </g>
                </svg>
                <span className="hp-pin hp-pin--a"><i /></span>
                <span className="hp-pin hp-pin--b"><i /></span>
                <span className="hp-pin hp-pin--c"><i /></span>
                <span className="hp-pin hp-pin--d"><i /></span>
              </div>
              <div className="hp-window__legend">
                <span><i style={{ background: "#f59e0b" }} />Дороги</span>
                <span><i style={{ background: "#facc15" }} />Свет</span>
                <span><i style={{ background: "#34d399" }} />Мусор</span>
                <span><i style={{ background: "#f87171" }} />Отопление</span>
              </div>
            </div>

            <div className="hp-float hp-float--complaint">
              <div className="hp-float__head">
                <span className="hp-chip hp-chip--teal">Новое обращение</span>
                <small>только что</small>
              </div>
              <p>«Во дворе на Абая 5 уже третий день не горит фонарь»</p>
              <div className="hp-float__tags">
                <span>💡 Освещение</span>
                <span>Центр</span>
                <span className="is-warn">Срочность: средняя</span>
              </div>
            </div>

            <div className="hp-float hp-float--alert">
              <span className="hp-float__icon">⚡</span>
              <div>
                <strong>Нарастающая проблема</strong>
                <small>17 жалоб на отопление за 6 часов</small>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── CAPABILITIES STRIP ───────── */}
      <section className="hp-strip">
        <div className="hp-wrap hp-strip__row">
          {CAPABILITIES.map((c) => (
            <div key={c} className="hp-strip__item">
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                <circle cx="8" cy="8" r="8" fill="#d9f3ef" />
                <path d="m4.6 8.2 2.2 2.2 4.6-4.8" fill="none" stroke="#087d80" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {c}
            </div>
          ))}
        </div>
      </section>

      {/* ───────── LIVE NUMBERS ───────── */}
      {live && (
        <section className="hp-live">
          <div className="hp-wrap hp-live__row">
            <div className="hp-live__label">
              <span className="hp-live__dot" /> Город за 7 дней
              <small>Данные платформы в реальном времени</small>
            </div>
            <div className="hp-live__item"><b>{fmt(live.complaints)}</b><span>обращений жителей</span></div>
            <div className="hp-live__item"><b>{fmt(live.incidents)}</b><span>городских инцидентов</span></div>
            <div className="hp-live__item"><b>{fmt(live.merged)}</b><span>дублей объединено</span></div>
          </div>
        </section>
      )}

      {/* ───────── BENTO ───────── */}
      <section className="hp-section" id="about">
        <div className="hp-wrap">
          <header className="hp-head">
            <p className="hp-eyebrow">Возможности платформы</p>
            <h2>Не форма обратной связи,<br /><span>а система понимания города.</span></h2>
          </header>

          <div className="hp-bento">
            <article className="hp-card hp-card--wide">
              <p className="hp-card__label">01 · AI-анализ</p>
              <h3>Понимает обращение с первого прочтения</h3>
              <p>Житель пишет как привык — система сама находит тему, район и оценивает срочность.</p>
              <div className="hp-demo">
                <div className="hp-demo__in">
                  <small>Текст жителя</small>
                  «Яма на дороге возле школы, дети обходят по проезжей части»
                </div>
                <div className="hp-demo__arrow">→</div>
                <div className="hp-demo__out">
                  <small>Результат AI</small>
                  <span className="hp-chip hp-chip--amber">🚧 Дороги</span>
                  <span className="hp-chip">Район: Центр</span>
                  <span className="hp-chip hp-chip--red">Срочность: высокая</span>
                </div>
              </div>
            </article>

            <article className="hp-card">
              <p className="hp-card__label">02 · Кластеры</p>
              <h3>Дубли становятся одним инцидентом</h3>
              <p>Похожие жалобы рядом объединяются — администрация видит масштаб, а не шум.</p>
              <div className="hp-stack">
                <b>{live ? fmt(live.complaints) : 17}</b><span>обращений</span><em>→</em>
                <b className="is-accent">{live ? fmt(live.incidents) : 1}</b><span>{live ? "инцидентов" : "инцидент"}</span>
              </div>
            </article>

            <article className="hp-card">
              <p className="hp-card__label">03 · Открытая карта</p>
              <h3>Прозрачность для всех</h3>
              <p>Жители видят, о чём уже сообщили соседи, и не дублируют обращения.</p>
              <Link className="hp-link" to="/map">Смотреть карту {ARROW}</Link>
            </article>

            <article className="hp-card hp-card--dark">
              <p className="hp-card__label">04 · Для администрации</p>
              <h3>Сигналы вместо потока писем</h3>
              <p>Панель показывает растущие проблемы, приоритеты и позволяет менять статусы.</p>
              <Link className="hp-link" to="/admin">Панель администрации {ARROW}</Link>
            </article>
          </div>
        </div>
      </section>

      {/* ───────── CATEGORIES ───────── */}
      <section className="hp-section hp-section--tint">
        <div className="hp-wrap">
          <header className="hp-head hp-head--row">
            <div>
              <p className="hp-eyebrow">Что можно сообщить</p>
              <h2>Всё, что влияет на комфорт и безопасность</h2>
            </div>
            <Link className="hp-btn hp-btn--outline" to="/report">Подать обращение {ARROW}</Link>
          </header>
          <div className="hp-cats">
            {CATEGORIES.map((c) => (
              <Link to="/report" key={c.title} className={`hp-cat hp-cat--${c.tone}`}>
                <span className="hp-cat__icon">{c.icon}</span>
                <h3>{c.title}</h3>
                <p>{c.text}</p>
                <span className="hp-cat__go">{ARROW}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── PROCESS ───────── */}
      <section className="hp-section" id="how-it-works">
        <div className="hp-wrap">
          <header className="hp-head">
            <p className="hp-eyebrow">Как это работает</p>
            <h2>От сообщения жителя<br /><span>к решению городской задачи.</span></h2>
          </header>
          <ol className="hp-steps">
            {STEPS.map((s, i) => (
              <li key={s.title} className="hp-step">
                <span className="hp-step__n">{String(i + 1).padStart(2, "0")}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ───────── CTA ───────── */}
      <section className="hp-wrap hp-cta-wrap">
        <div className="hp-cta">
          <div className="hp-cta__glow" aria-hidden="true" />
          <div>
            <p className="hp-eyebrow hp-eyebrow--light">CityPulse AI · Петропавловск</p>
            <h2>Изменения начинаются<br />с одного сообщения.</h2>
            <p>Заметили проблему? Расскажите о ней — это займёт пару минут.</p>
          </div>
          <div className="hp-cta__actions">
            <Link className="hp-btn hp-btn--light" to="/report">Сообщить о проблеме {ARROW}</Link>
            <Link className="hp-btn hp-btn--ghost" to="/login">Личный кабинет</Link>
          </div>
        </div>
      </section>

      <footer className="hp-wrap hp-footer">
        <span>© {new Date().getFullYear()} CityPulse AI</span>
        <span>Платформа обратной связи жителей и городской администрации</span>
      </footer>
    </main>
  );
}