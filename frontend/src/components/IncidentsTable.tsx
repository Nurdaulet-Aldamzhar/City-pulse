import { useState } from 'react';
import { api } from '../api';
import { STATUS_RU, ago } from '../format';
import type { Cluster, ClusterStatus } from '../types';
import { CategoryChip } from './CategoryChip';

interface Props {
  clusters: Cluster[];
  /** Вызывается после смены статуса, чтобы перезагрузить данные. */
  onChanged: () => Promise<void> | void;
}

/** Инциденты: объединённые обращения. Статус можно менять прямо в таблице. */
export function IncidentsTable({ clusters, onChanged }: Props) {
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  async function changeStatus(id: number, status: ClusterStatus) {
    setBusyId(id);
    setError('');
    try {
      await api(`/api/clusters/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить статус');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="card" aria-labelledby="inc-title">
      <div className="card-head">
        <h2 id="inc-title">Инциденты</h2>
        <span className="muted small">
          {error || `Показано ${clusters.length}. Сначала самые срочные и крупные.`}
        </span>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>№</th>
              <th>Проблема</th>
              <th>Категория</th>
              <th>Район</th>
              <th className="num">Обращений</th>
              <th>Срочность</th>
              <th>Статус</th>
              <th>Последнее</th>
            </tr>
          </thead>
          <tbody>
            {clusters.length === 0 && (
              <tr>
                <td colSpan={8} className="empty">
                  Инцидентов за выбранный период нет.
                </td>
              </tr>
            )}
            {clusters.map((k) => (
              <tr key={k.id} className={k.status === 'resolved' ? 'resolved' : ''}>
                <td className="mono">{k.id}</td>
                <td className="title">{k.title}</td>
                <td>
                  <CategoryChip category={k.category} />
                </td>
                <td>{k.district ? k.district.name : 'не определён'}</td>
                <td className="num">{k.count}</td>
                <td>
                  <span className="urg" data-l={k.urgency}>
                    {k.urgencyLabel}
                  </span>
                </td>
                <td>
                  <select
                    aria-label={`Статус инцидента ${k.id}`}
                    value={k.status}
                    disabled={busyId === k.id}
                    onChange={(e) => void changeStatus(k.id, e.target.value as ClusterStatus)}
                  >
                    {(Object.keys(STATUS_RU) as ClusterStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {STATUS_RU[s]}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="small muted">{ago(k.lastAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
