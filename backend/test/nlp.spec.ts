import {
  addressKey, classify, findDistrict, signature, similarity, urgency,
} from '../src/nlp/analyzer';
import { TEMPLATES } from '../src/seed/seed.templates';
import { compiledDistricts } from './helpers';

const compiled = compiledDistricts();

describe('разбор текста', () => {
  it('определяет категории из примеров заказчика', () => {
    const cases: Array<[string, string]> = [
      ['во дворе не работает фонарь', 'lighting'],
      ['яма на дороге', 'roads'],
      ['не вывезли мусор', 'waste'],
      ['в квартире холодно, батареи еле тёплые', 'heating'],
      ['Нет отопления вторые сутки', 'heating'],
      ['Не работает светофор на перекрёстке', 'roads'],
      ['Мусоровоз не приезжал, во дворе свалка', 'waste'],
    ];
    for (const [text, cat] of cases) expect(classify(text).category).toBe(cat);
  });

  it('все шаблоны демо-данных попадают в свою категорию', () => {
    for (const [cat, list] of Object.entries(TEMPLATES)) {
      for (const t of list) expect({ t, got: classify(t).category }).toEqual({ t, got: cat });
    }
  });

  it('текст без признаков проблемы попадает в «Прочее»', () => {
    const r = classify('Хочу поблагодарить за новый парк, очень красиво');
    expect(r.category).toBe('other');
    expect(r.confidence).toBeLessThan(0.5);
  });

  it('уверенность выше, когда признаков больше', () => {
    const weak = classify('фонарь').confidence;
    const strong = classify('не работает фонарь, нет освещения, не горит лампочка').confidence;
    expect(strong).toBeGreaterThan(weak);
  });

  it('район находится по названию, улице и по «район X»', () => {
    const d = (text: string, addr = '') => findDistrict(text, addr, compiled);
    expect(d('В районе X холодные батареи')).toBe('x');
    expect(d('не горит фонарь', 'ул. Абая 14')).toBe('center');
    expect(d('Яма на Заводской')).toBe('x');
    expect(d('у нас в Заречном нет света')).toBe('west');
    expect(d('какая-то проблема')).toBeNull();
    // адрес важнее текста
    expect(d('на Абая яма', 'ул. Заводская 3')).toBe('x');
  });

  it('срочность и её причины', () => {
    expect(urgency('Яма на дороге', 'roads').level).toBe(1);
    const hot = urgency('Нет отопления вторые сутки, в доме мороз, дети мёрзнут', 'heating');
    expect(hot.level).toBe(3);
    expect(hot.reasons).toEqual(expect.arrayContaining(['мороз', 'затронуты дети']));
  });

  it('адрес приводится к ключу улица|дом', () => {
    expect(addressKey('ул. Абая 14')).toBe(addressKey('Абая, д. 14'));
    expect(addressKey('ул. Абая 14')).not.toBe(addressKey('ул. Абая 15'));
    expect(addressKey('')).toBe('');
  });

  it('похожие обращения ближе друг к другу, чем разные', () => {
    const a = signature('Во дворе не работает фонарь');
    const b = signature('Фонарь во дворе не горит');
    const c = signature('Яма на дороге у остановки');
    expect(similarity(a, b).sim).toBeGreaterThan(0.4);
    expect(similarity(a, c).shared).toBe(0);
  });
});
