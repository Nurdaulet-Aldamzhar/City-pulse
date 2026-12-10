import type { IngestResult } from '../types';

/** Что система поняла из обращения жителя. */
export function ResultCard({ result: r }: { result: IngestResult }) {
  const reasons = r.urgencyReasons.length
    ? 'Причины: ' + r.urgencyReasons.join(', ')
    : 'Особых признаков срочности нет';
  const note = r.merged
    ? `Похожие обращения уже есть. Ваше добавлено к инциденту №${r.clusterId}, теперь в нём обращений: ${r.clusterCount}.`
    : `Создан новый инцидент №${r.clusterId}. Если другие жители сообщат о том же, обращения объединятся.`;

  return (
    <div className="result" aria-live="polite">
      <h3>Обращение №{r.id} принято</h3>
      <dl>
        <div>
          <dt>Категория</dt>
          <dd>
            {r.categoryLabel}
            <small>уверенность {Math.round(r.confidence * 100)}%</small>
          </dd>
        </div>
        <div>
          <dt>Место</dt>
          <dd>
            {r.address ? r.address : 'адрес не указан'}
            <small>{r.district ? `район: ${r.district.name}` : 'район не определён'}</small>
          </dd>
        </div>
        <div>
          <dt>Срочность</dt>
          <dd className={r.urgency === 3 ? 'hot' : ''}>
            {r.urgencyLabel}
            <small>{reasons}</small>
          </dd>
        </div>
      </dl>
      <p className={'note' + (r.merged && r.clusterUrgency === 3 ? ' hot' : '')}>{note}</p>
    </div>
  );
}