import { oneIn } from '../format';
import type { Alert } from '../types';
import { AiBrief } from './AiBrief';
import { Sparkline } from './Sparkline';

interface Props {
  alert: Alert;
  onShowOnMap: (alert: Alert) => void;
}

/** Сигнал ИИ: «Emerging issue detected». */
export function AlertCard({ alert: a, onShowOnMap }: Props) {
  return (
    <article className="alert" aria-label="ИИ-сигнал">
      <div>
        <div className="alert-head">
          <span className="live" />
          Emerging issue detected
        </div>
        <h3>{a.messageRu}</h3>
        <p className="en">{a.messageEn}</p>
        <p className="why">
          Обычно за {a.windowHours} ч здесь около {a.expected}, сейчас {a.count}. Шанс, что это совпадение:{' '}
          {oneIn(a.probability)}.
        </p>
        <button className="btn" type="button" onClick={() => onShowOnMap(a)}>
          Показать на карте
        </button>
        {a.clusterId && (
          <AiBrief
            url={`/api/ai/clusters/${a.clusterId}/brief`}
            field="brief"
            label="Сводка и кому передать"
          />
        )}
      </div>
      <div>
        <Sparkline series={a.series} expected={a.expected} windowHours={a.windowHours} category={a.category} />
        <p className="spark-key">
          <i />
          обычный уровень: ~{(a.expected / a.windowHours).toFixed(1)} обращения в час
        </p>
      </div>
    </article>
  );
}