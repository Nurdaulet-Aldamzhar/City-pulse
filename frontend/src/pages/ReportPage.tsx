import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ComplaintForm } from "../components/ComplaintForm";
import "./ReportPage.css";

const GUIDE = [
  { number: "01", icon: "✎", title: "Опишите проблему", text: "Расскажите, что случилось, когда заметили проблему и чем она мешает жителям." },
  { number: "02", icon: "⌖", title: "Укажите место", text: "Добавьте улицу, номер дома или понятный ориентир. Так будет проще найти место." },
  { number: "03", icon: "▧", title: "Прикрепите фото", text: "Добавьте до пяти фотографий JPG, PNG или WebP размером до 5 МБ каждая." },
  { number: "04", icon: "✓", title: "Отправьте обращение", text: "Получите номер обращения. Статус обработки можно отслеживать в личном кабинете." },
];

export function ReportPage() {
  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  return (
    <main className="report-page">
      <div className="report-page__container">
        <Link to="/" className="report-page__back"><span>←</span> На главную</Link>

        <section className="report-page__hero">
          <div className="report-page__hero-copy">
            <div className="report-page__badge"><span className="report-page__badge-dot" /> CITYPULSE AI · ОБРАЩЕНИЯ ЖИТЕЛЕЙ</div>
            <h1>Изменения начинаются<br /><span>с одного обращения.</span></h1>
            <p>Сообщите о городской проблеме в Петропавловске. Чем точнее описание и адрес, тем проще разобраться в ситуации.</p>
            <div className="report-page__trust"><span>✓</span> Можно отправить без регистрации <i /> <span>✦</span> AI-анализ обращения</div>
          </div>
          <div className="report-page__hero-art" aria-hidden="true"><div className="report-page__art-orbit orbit-a"/><div className="report-page__art-orbit orbit-b"/><div className="report-page__art-core">✳</div><span className="report-page__art-tag tag-a">ВАШ ГОРОД</span><span className="report-page__art-tag tag-b">ВАШ ГОЛОС</span></div>
        </section>

        <section className="report-page__content" id="complaint-form">
          <div className="report-page__form-card">
            <div className="report-page__card-heading"><div><span className="report-page__kicker">НОВОЕ ОБРАЩЕНИЕ</span><h2>Расскажите, что произошло</h2><p>Заполните три простых пункта — это займёт пару минут.</p></div><span className="report-page__card-mark">01 / 03</span></div>
            <ComplaintForm text={text} onTextChange={setText} textareaRef={textareaRef} />
            <div className="report-page__privacy"><span>♢</span><p>Отправляя обращение, не публикуйте личные данные, номера документов и другую конфиденциальную информацию.</p></div>
          </div>

          <aside className="report-page__guide-card">
            <span className="report-page__kicker">КАК ПОДАТЬ ЗАЯВКУ</span>
            <h2>Всего четыре шага</h2>
            <p className="report-page__guide-intro">Следуйте короткой инструкции — и обращение попадёт в систему.</p>
            <div className="report-page__guide-list">{GUIDE.map((step) => <article className="report-page__guide-step" key={step.number}><div className="report-page__guide-icon">{step.icon}</div><div className="report-page__guide-copy"><span>{step.number}</span><h3>{step.title}</h3><p>{step.text}</p></div></article>)}</div>
            <div className="report-page__tip"><span>✦</span><div><strong>Совет</strong><p>Укажите точный адрес и добавьте фото общего плана и крупным планом. Не фотографируйте людей без их согласия.</p></div></div>
          </aside>
        </section>

        <section className="report-page__bottom"><div><span className="report-page__kicker">ПОСЛЕ ОТПРАВКИ</span><h2>Обращение не потеряется</h2><p>Система присвоит ему номер. Создайте аккаунт или войдите, чтобы видеть историю и изменения статуса в личном кабинете.</p></div><Link to="/login">Войти в личный кабинет <span>↗</span></Link></section>
      </div>
    </main>
  );
}
