import { useEffect, useRef, useState } from "react";
import { ComplaintForm } from "../components/ComplaintForm";

const EXAMPLES = [
  "Во дворе не работает уличное освещение",
  "На дороге возле школы большая яма",
  "Не вывозят мусор уже третий день",
  "В районе холодные батареи, нет отопления",
];

const FEATURES = [
  {
    number: "01",
    icon: "◎",
    title: "Простое обращение",
    description:
      "Расскажите о городской проблеме обычными словами. Не нужно заполнять сложные анкеты.",
  },
  {
    number: "02",
    icon: "✳",
    title: "Интеллектуальный анализ",
    description:
      "AI определяет категорию, район и срочность обращения, помогая быстрее разобраться в ситуации.",
  },
  {
    number: "03",
    icon: "⌖",
    title: "Общая картина города",
    description:
      "Похожие сообщения объединяются, чтобы администрация видела реальные проблемы районов.",
  },
];

const STEPS = [
  {
    number: "01",
    title: "Сообщите",
    description:
      "Опишите проблему своими словами и укажите место, где она произошла.",
  },
  {
    number: "02",
    title: "AI проанализирует",
    description:
      "Система определит категорию, район и уровень срочности обращения.",
  },
  {
    number: "03",
    title: "Обращение появится в системе",
    description:
      "Информация будет доступна администрации для анализа и обработки.",
  },
  {
    number: "04",
    title: "Администрация рассмотрит",
    description:
      "Обращения помогают выявлять повторяющиеся проблемы и определять приоритеты.",
  },
];

/** Главная страница CityPulse AI для жителей Петропавловска. */
export function ResidentPage() {
  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    document.title = "CityPulse AI — проблемы города под контролем";
  }, []);

  function fillExample(example: string) {
    setText(example);
    textareaRef.current?.focus();

    document.getElementById("report")?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  return (
    <main className="home-page">
      <section className="cp-hero">
        <div className="cp-hero-copy">
          <div className="cp-location">
            <span className="cp-location-dot" />
            Петропавловск · Северо-Казахстанская область
          </div>

          <p className="eyebrow cp-eyebrow">
            SMART CITY · ARTIFICIAL INTELLIGENCE
          </p>

          <h1>
            Город начинается
            <br />
            <span>с твоего голоса.</span>
          </h1>

          <p className="cp-lead">
            Замечаете городскую проблему? Расскажите о ней. CityPulse AI
            использует искусственный интеллект, чтобы анализировать обращения
            жителей и помогать администрации видеть, что действительно
            происходит в городе.
          </p>

          <div className="cp-hero-actions">
            <a className="btn primary cp-main-btn" href="#report">
              Сообщить о проблеме
              <span aria-hidden="true">↗</span>
            </a>

            <a className="cp-secondary-link" href="#how">
              Как это работает <span aria-hidden="true">↓</span>
            </a>
          </div>

          <div className="cp-trust">
            <span className="cp-trust-icon">✓</span>
            Можно сообщить без регистрации
            <span className="cp-trust-divider" />
            <span className="cp-trust-icon">✳</span>
            AI-анализ обращения
          </div>
        </div>

        <div className="cp-hero-form" id="report">
          <div className="cp-form-top">
            <div>
              <span className="cp-form-label">ВАШ ГОРОД. ВАШ ГОЛОС.</span>
              <h2>Что нужно изменить?</h2>
            </div>

            <div className="cp-form-icon" aria-hidden="true">
              ↗
            </div>
          </div>

          <p className="cp-form-description">
            Каждое обращение помогает лучше понимать потребности города.
          </p>

          <ComplaintForm
            text={text}
            onTextChange={setText}
            textareaRef={textareaRef}
          />

          <div className="cp-examples">
            <span className="cp-examples-label">
              НЕ ЗНАЕТЕ, С ЧЕГО НАЧАТЬ? ВЫБЕРИТЕ ПРИМЕР:
            </span>

            <div className="cp-example-list">
              {EXAMPLES.map((example) => (
                <button
                  className="cp-example-button"
                  type="button"
                  key={example}
                  onClick={() => fillExample(example)}
                >
                  <span aria-hidden="true">+</span>
                  {example}
                </button>
              ))}
            </div>
          </div>

          <div className="cp-form-bottom">
            <span>01 / ОБРАЩЕНИЕ ЖИТЕЛЯ</span>
            <span>POWERED BY AI</span>
          </div>
        </div>

        <div className="cp-hero-decoration" aria-hidden="true">
          <span className="cp-decoration-circle circle-one" />
          <span className="cp-decoration-circle circle-two" />
        </div>
      </section>

      <section className="cp-intro">
        <div className="cp-intro-left">
          <p className="eyebrow">ОДИН ГОРОД — ОБЩАЯ ЦЕЛЬ</p>
          <h2>
            Проблемы не должны
            <br />
            <span>оставаться незамеченными.</span>
          </h2>
        </div>

        <div className="cp-intro-right">
          <p>
            Разбитые дороги, неработающие фонари, мусор и проблемы с отоплением
            — городские вопросы начинаются с повседневных ситуаций. Мы создаём
            единое пространство, где голос каждого жителя может быть услышан.
          </p>
        </div>
      </section>

      <section className="cp-features">
        <div className="cp-section-heading">
          <div>
            <p className="eyebrow">ВОЗМОЖНОСТИ ПЛАТФОРМЫ</p>
            <h2>Больше, чем просто жалоба.</h2>
          </div>

          <p>
            Технологии помогают превращать отдельные сообщения в понятную
            картину городских проблем.
          </p>
        </div>

        <div className="cp-feature-grid">
          {FEATURES.map((feature) => (
            <article className="cp-feature-card" key={feature.number}>
              <div className="cp-feature-top">
                <span className="cp-feature-icon">{feature.icon}</span>
                <span className="cp-feature-number">{feature.number}</span>
              </div>

              <h3>{feature.title}</h3>
              <p>{feature.description}</p>

              <span className="cp-feature-arrow" aria-hidden="true">
                ↗
              </span>
            </article>
          ))}
        </div>
      </section>

      <section className="cp-how" id="how">
        <div className="cp-how-heading">
          <p className="eyebrow">ПРОСТОЙ ПУТЬ К ИЗМЕНЕНИЯМ</p>

          <h2>
            От сообщения
            <br />
            <span>до понимания проблемы.</span>
          </h2>

          <p>
            Никаких сложных форм. Только описание ситуации, интеллектуальный
            анализ и единая система обращений.
          </p>
        </div>

        <div className="cp-timeline">
          {STEPS.map((step) => (
            <article className="cp-timeline-item" key={step.number}>
              <div className="cp-timeline-number">{step.number}</div>

              <div>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>

              <span className="cp-timeline-arrow" aria-hidden="true">
                ↗
              </span>
            </article>
          ))}
        </div>
      </section>

      <section className="cp-bottom-cta">
        <div>
          <p className="eyebrow">CITYPULSE AI · ПЕТРОПАВЛОВСК</p>

          <h2>
            Твой город.
            <br />
            Твой голос. Твои изменения.
          </h2>

          <p>
            Не оставайтесь в стороне. Расскажите о проблеме, которую важно
            решить.
          </p>
        </div>

        <a href="#report" className="btn cp-cta-btn">
          Отправить обращение <span aria-hidden="true">↗</span>
        </a>
      </section>
    </main>
  );
}
