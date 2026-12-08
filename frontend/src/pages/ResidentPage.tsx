import { useEffect, useRef, useState } from 'react';
import { ComplaintForm } from '../components/ComplaintForm';

const EXAMPLES = [
  'Во дворе не работает фонарь',
  'Яма на дороге у школы',
  'Не вывезли мусор третий день',
  'В районе X холодные батареи, нет тепла',
];

const STEPS = [
  ['Приём', 'Жители пишут как говорят, без форм и выпадающих списков.'],
  ['Разбор текста', 'Система определяет категорию, район и срочность и объясняет своё решение.'],
  ['Объединение', 'Похожие обращения о том же месте собираются в один инцидент.'],
  ['Сигнал', 'Если жалоб в районе стало намного больше обычного, администрация получает предупреждение.'],
];

/** Страница жителя: описание системы и форма обращения. */
export function ResidentPage() {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    document.title = 'CityPulse AI';
  }, []);

  function fillExample(example: string) {
    setText(example);
    textareaRef.current?.focus();
  }

  return (
    <main>
      <div className="hero">
        <div>
          <p className="eyebrow">AI-анализ обращений жителей</p>
          <h1>
            City<span>Pulse</span> AI
          </h1>
          <p className="lead">
            Интеллектуальная система выявления городских проблем на основе обращений жителей. Опишите проблему
            своими словами: система сама определит категорию, район и срочность.
          </p>
          <p className="examples-label">Например:</p>
          <ul className="examples">
            {EXAMPLES.map((ex) => (
              <li key={ex}>
                <button type="button" className="pre" onClick={() => fillExample(ex)}>
                  {ex}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <ComplaintForm text={text} onTextChange={setText} textareaRef={textareaRef} />
      </div>

      <section id="how" className="section">
        <div className="sec-head">
          <p className="eyebrow">Путь обращения</p>
          <h2>От одной строки жителя до сигнала администрации</h2>
        </div>
        <ol className="steps">
          {STEPS.map(([title, text], i) => (
            <li key={title}>
              <span className="eyebrow">Шаг {i + 1}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
