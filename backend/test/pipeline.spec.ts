import { INestApplication } from '@nestjs/common';
import { poissonSurvival, AlertsService } from '../src/alerts/alerts.service';
import { ComplaintsService } from '../src/complaints/complaints.service';
import { SeedService } from '../src/seed/seed.service';
import { StatsService } from '../src/stats/stats.service';
import { HOUR, createTestApp } from './helpers';

const NOW = Date.UTC(2026, 10, 3, 7, 0, 0);

describe('объединение, всплески и демо-данные', () => {
  let app: INestApplication;
  let complaints: ComplaintsService;
  let alerts: AlertsService;

  beforeEach(async () => {
    app = await createTestApp();
    complaints = app.get(ComplaintsService);
    alerts = app.get(AlertsService);
  });
  afterEach(() => app.close());

  it('Пуассон: известные значения', () => {
    expect(poissonSurvival(1, 1)).toBeCloseTo(1 - Math.exp(-1), 12);
    expect(poissonSurvival(0, 3)).toBeCloseTo(1, 12);
    const p = poissonSurvival(5, 0.5);
    expect(p).toBeGreaterThan(1.5e-4);
    expect(p).toBeLessThan(2e-4);
    expect(poissonSurvival(17, 0.5)).toBeLessThan(1e-15);
  });

  it('повторные обращения об одном фонаре объединяются, другая улица нет', () => {
    const a = complaints.ingest({ text: 'Во дворе не работает фонарь', address: 'ул. Абая 14' }, NOW);
    const b = complaints.ingest({ text: 'Фонарь во дворе не горит уже неделю', address: 'Абая, д. 14' }, NOW + 5 * 60e3);
    const c = complaints.ingest({ text: 'Во дворе не работает фонарь', address: 'ул. Ленина 3' }, NOW + 6 * 60e3);
    expect(a.merged).toBe(false);
    expect(b.merged).toBe(true);
    expect(b.clusterId).toBe(a.clusterId);
    expect(b.clusterCount).toBe(2);
    expect(c.merged).toBe(false);
    expect(c.clusterId).not.toBe(a.clusterId);
  });

  it('отопление объединяется по району, даже если слова разные', () => {
    const a = complaints.ingest({ text: 'В квартире холодно, батареи еле тёплые', address: 'ул. Заводская 5' }, NOW);
    const b = complaints.ingest({ text: 'Не греют радиаторы во всём подъезде', address: 'ул. Рабочая 9' }, NOW + HOUR);
    const c = complaints.ingest({ text: 'Нет отопления, котельная не запустилась', address: 'ул. Лесная 1' }, NOW + 2 * HOUR);
    expect(b.clusterId).toBe(a.clusterId);
    expect(c.clusterId).not.toBe(a.clusterId); // другой район: другой инцидент
  });

  it('срочность инцидента растёт вместе с числом обращений', () => {
    let last = complaints.ingest({ text: 'В квартире холодно, батареи еле тёплые', address: 'ул. Заводская 1' }, NOW);
    for (let i = 1; i < 5; i++) {
      last = complaints.ingest(
        { text: 'В квартире холодно, батареи еле тёплые', address: 'ул. Заводская ' + (i + 1) },
        NOW + i * 60e3,
      );
    }
    expect(last.clusterCount).toBe(5);
    expect(last.clusterUrgency).toBe(3);
  });

  it('всплеск обнаруживается, обычный фон нет', () => {
    for (let d = 1; d <= 6; d++) {
      complaints.ingest({ text: 'Яма на дороге', address: 'ул. Абая ' + d }, NOW - d * 24 * HOUR);
    }
    expect(alerts.detect(NOW)).toEqual([]);

    for (let i = 0; i < 4; i++) {
      complaints.ingest({ text: 'Холодные батареи в доме', address: 'ул. Заводская ' + i }, NOW - i * 20 * 60e3);
    }
    expect(alerts.detect(NOW)).toEqual([]); // 4 обращения: ниже порога

    complaints.ingest({ text: 'Нет тепла, радиаторы холодные', address: 'ул. Рабочая 2' }, NOW - 5 * 60e3);
    const found = alerts.detect(NOW);
    expect(found).toHaveLength(1);
    expect(found[0].category).toBe('heating');
    expect(found[0].district.id).toBe('x');
    expect(found[0].count).toBe(5);
    expect(found[0].messageEn).toBe(
      'Emerging issue detected: 5 complaints about heating in Район X during the last 6 hours.',
    );
    expect(found[0].series.reduce((a, b) => a + b, 0)).toBe(5);
  });

  it('демо-данные дают числа из задачи и один сигнал', () => {
    const now = Date.now();
    const r = app.get(SeedService).run(now);
    expect(r.mismatches).toBe(0);

    const s = app.get(StatsService).stats({ hours: '168' }, now);
    expect({
      roads: s.byCategory.roads,
      lighting: s.byCategory.lighting,
      waste: s.byCategory.waste,
      heating: s.byCategory.heating,
    }).toEqual({ roads: 184, lighting: 92, waste: 64, heating: 43 });
    expect(s.total).toBe(383);
    expect(s.mergedDuplicates).toBeGreaterThan(20);

    const found = alerts.detect(now);
    expect(found).toHaveLength(1);
    expect(found[0].category).toBe('heating');
    expect(found[0].district.id).toBe('x');
    expect(found[0].count).toBe(17);
    expect(found[0].series).toEqual([0, 1, 2, 3, 5, 6]);
  });
});
