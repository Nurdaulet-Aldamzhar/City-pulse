import { useEffect } from "react";
import { Link } from "react-router-dom";
import "./ResidentPage.css";

const FEATURES = [
  {
    icon: "✦",
    number: "01",
    title: "Понятная подача обращений",
    text: "Опишите городскую проблему, укажите место и приложите фотографии. Отправить сообщение можно без регистрации.",
  },
  {
    icon: "◈",
    number: "02",
    title: "AI помогает анализировать",
    text: "CityPulse AI анализирует текст обращения, определяет его тематику и помогает систематизировать сообщения жителей.",
  },
  {
    icon: "⌖",
    number: "03",
    title: "Единая картина проблем",
    text: "Похожие обращения помогают увидеть повторяющиеся городские вопросы и обратить внимание на проблемные места.",
  },
];

const CATEGORIES = [
  { icon: "⌁", title: "Дороги и тротуары", text: "Ямы, повреждения покрытия, небезопасные переходы" },
  { icon: "☼", title: "Освещение", text: "Неработающие фонари и тёмные улицы" },
  { icon: "♧", title: "Чистота города", text: "Мусор, переполненные контейнеры и уборка" },
  { icon: "⌂", title: "ЖКХ и благоустройство", text: "Отопление, дворы, вода и общественные пространства" },
];

const STEPS = [
  { number: "01", title: "Житель сообщает", text: "Вы описываете ситуацию, добавляете адрес или точку на карте и фотографии." },
  { number: "02", title: "Система анализирует", text: "AI помогает определить тему обращения и связать похожие сообщения." },
  { number: "03", title: "Администрация рассматривает", text: "Обращения доступны для изучения и обработки в административной панели." },
  { number: "04", title: "Житель следит за статусом", text: "В личном кабинете можно посмотреть свои обращения и изменения их статусов." },
];

export function ResidentPage() {
  useEffect(() => {
    document.title = "CityPulse AI — ваш город, ваш голос";
  }, []);

  return (
    <main className="cp-home-v2">
      <section className="cpv-hero">
        <div className="cpv-hero-copy">
          <div className="cpv-location"><span /> Петропавловск · Северо-Казахстанская область</div>
          <p className="cpv-eyebrow">SMART CITY PLATFORM · ИСКУССТВЕННЫЙ ИНТЕЛЛЕКТ</p>
          <h1>Ваш город.<br /><span>Ваш голос.</span><br />Общие изменения.</h1>
          <p className="cpv-lead">CityPulse AI — цифровая платформа обратной связи между жителями и городской администрацией. Помогаем сообщать о городских проблемах, анализировать обращения и лучше понимать, что требует внимания.</p>
          <div className="cpv-actions">
            <Link className="cpv-button cpv-button-primary" to="/report">Сообщить о проблеме <span>↗</span></Link>
            <a className="cpv-text-link" href="#about">Узнать о платформе ↓</a>
          </div>
          <div className="cpv-trust"><span>✓</span> Отправка без регистрации <i /> <span>✦</span> AI-анализ обращений</div>
        </div>

        <div className="cpv-visual" aria-label="Как CityPulse AI помогает городу">
          <div className="cpv-visual-orbit cpv-orbit-one" />
          <div className="cpv-visual-orbit cpv-orbit-two" />
          <div className="cpv-dashboard">
            <div className="cpv-dashboard-head"><div><span className="cpv-live-dot" /> CITYPULSE AI</div><span>ГОРОДСКАЯ СРЕДА</span></div>
            <div className="cpv-dashboard-title">Город начинается<br />с обратной связи</div>
            <p className="cpv-dashboard-subtitle">От сообщения жителя к понятной городской задаче</p>
            <div className="cpv-mini-map"><div className="cpv-map-road road-a" /><div className="cpv-map-road road-b" /><div className="cpv-map-road road-c" /><div className="cpv-map-block block-a" /><div className="cpv-map-block block-b" /><div className="cpv-map-block block-c" /><span className="cpv-map-pin pin-a">⌖</span><span className="cpv-map-pin pin-b">⌖</span><span className="cpv-map-pin pin-c">⌖</span></div>
            <div className="cpv-dashboard-footer"><span>АНАЛИЗ ОБРАЩЕНИЙ</span><strong>AI <b>●</b> ACTIVE</strong></div>
          </div>
          <div className="cpv-floating-note"><span>✦</span><div><strong>Умный анализ</strong><small>Понимание городских задач</small></div></div>
          <div className="cpv-visual-caption">ТЕХНОЛОГИИ ДЛЯ КОМФОРТНОГО ГОРОДА</div>
        </div>
      </section>

      <section className="cpv-about" id="about">
        <div className="cpv-about-heading"><p className="cpv-eyebrow">ЧТО ТАКОЕ CITYPULSE AI</p><h2>Город становится лучше,<br /><span>когда его слышат.</span></h2></div>
        <div className="cpv-about-copy"><p>Каждый день жители замечают то, что можно улучшить: яму на дороге, сломанный фонарь, мусор во дворе или проблему с коммунальными услугами. Важно, чтобы такие сообщения не терялись.</p><p>CityPulse AI собирает обращения в одном цифровом пространстве. Искусственный интеллект помогает структурировать информацию, а администрация получает инструмент для анализа городских проблем и работы с ними.</p><Link to="/report" className="cpv-inline-link">Расскажите о проблеме <span>↗</span></Link></div>
      </section>

      <section className="cpv-features-section">
        <div className="cpv-section-head"><div><p className="cpv-eyebrow">ЕДИНАЯ ЦИФРОВАЯ СРЕДА</p><h2>Для чего нужна платформа?</h2></div><p>Не просто форма обратной связи, а общий инструмент для понимания городских потребностей.</p></div>
        <div className="cpv-feature-grid">{FEATURES.map((item) => <article className="cpv-feature-card" key={item.number}><div className="cpv-feature-meta"><span>{item.icon}</span><small>{item.number}</small></div><h3>{item.title}</h3><p>{item.text}</p><div className="cpv-feature-line" /></article>)}</div>
      </section>

      <section className="cpv-categories">
        <div className="cpv-section-head"><div><p className="cpv-eyebrow">ВОПРОСЫ ГОРОДСКОЙ СРЕДЫ</p><h2>Что можно сообщить?</h2></div><p>Платформа предназначена для городских вопросов, которые влияют на комфорт и безопасность повседневной жизни.</p></div>
        <div className="cpv-category-grid">{CATEGORIES.map((item) => <article className="cpv-category" key={item.title}><span className="cpv-category-icon">{item.icon}</span><div><h3>{item.title}</h3><p>{item.text}</p></div><span className="cpv-category-arrow">↗</span></article>)}</div>
      </section>

      <section className="cpv-process" id="how-it-works">
        <div className="cpv-process-intro"><p className="cpv-eyebrow">ПРОЗРАЧНЫЙ ПУТЬ ОБРАЩЕНИЯ</p><h2>От голоса жителя<br /><span>к городской задаче.</span></h2><p>Процесс создан так, чтобы жителю было легко сообщить о проблеме, а администрации — получить структурированную информацию.</p><Link to="/report" className="cpv-button cpv-button-primary">Как подать обращение <span>↗</span></Link></div>
        <div className="cpv-steps">{STEPS.map((step) => <article className="cpv-step" key={step.number}><span className="cpv-step-number">{step.number}</span><div><h3>{step.title}</h3><p>{step.text}</p></div><span className="cpv-step-check">✓</span></article>)}</div>
      </section>

      <section className="cpv-account-banner"><div className="cpv-account-icon">⌂</div><div><p className="cpv-eyebrow">ЛИЧНЫЙ КАБИНЕТ ЖИТЕЛЯ</p><h2>Ваши обращения — в одном месте.</h2><p>Создайте аккаунт, чтобы сохранять историю обращений, следить за их статусами и оставлять отзыв о рассмотрении.</p></div><Link to="/login" className="cpv-button cpv-button-light">Перейти в кабинет <span>↗</span></Link></section>

      <section className="cpv-bottom-cta"><div><p className="cpv-eyebrow">CITYPULSE AI · ПЕТРОПАВЛОВСК</p><h2>Изменения начинаются<br />с одного сообщения.</h2><p>Заметили проблему в городе? Расскажите о ней — ваш голос важен.</p></div><Link to="/report" className="cpv-button cpv-button-primary">Сообщить о проблеме <span>↗</span></Link></section>
    </main>
  );
}
