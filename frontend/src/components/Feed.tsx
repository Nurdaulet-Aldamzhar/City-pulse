import { ago } from '../format';
import type { Complaint } from '../types';
import { CategoryChip } from './CategoryChip';

/** Лента последних обращений. */
export function Feed({ items }: { items: Complaint[] }) {
  return (
    <section className="card" aria-labelledby="feed-title">
      <div className="card-head">
        <h2 id="feed-title">Последние обращения</h2>
      </div>
      <ul className="feed">
        {items.length === 0 && <li className="empty">Обращений пока нет.</li>}
        {items.map((c) => (
          <li key={c.id}>
            <div className="t">{c.text}</div>
            <div className="meta">
              <CategoryChip category={c.category} />
              <span>{c.address ? c.address : 'адрес не указан'}</span>
              <span>{c.district ? c.district.name : 'район не определён'}</span>
              <span>срочность: {c.urgencyLabel}</span>
              <span>инцидент №{c.clusterId}</span>
              <span>{ago(c.createdAt)}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}