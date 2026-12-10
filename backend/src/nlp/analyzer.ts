/**
 * Разбор текста обращения без внешних зависимостей:
 * категория, район, срочность и сигнатура для поиска похожих обращений.
 *
 * Модель намеренно прозрачная (словарь с весами + правила), чтобы каждое решение
 * можно было объяснить. Функцию analyze() можно заменить на вызов ML-модели или LLM,
 * не трогая остальной код: достаточно вернуть тот же объект Analysis.
 */
import { Analysis, CategoryId, District, UrgencyLevel } from '../common/types';

type Rule = [RegExp, number];
type UrgencyRule = [RegExp, number, string];

export function normalize(s: unknown): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
        .replace(/[^a-zа-яәғқңөұүһі0-9]+/g, ' ')
    .trim();
}

const B = '(?<![a-zа-я0-9])';
const E = '(?![a-zа-я0-9])';
/** Слово начинается с основы. */
const w = (s: string) => new RegExp(B + '(?:' + s + ')');
/** Слово целиком. */
const x = (s: string) => new RegExp(B + '(?:' + s + ')' + E);

type Scored = Exclude<CategoryId, 'other'>;

/** [шаблон, вес]. Все шаблоны применяются к normalize(text). */
export const LEXICON: Record<Scored, Rule[]> = {
  roads: [
    [w('дорог'), 3], [w('асфальт'), 3], [w('выбоин'), 3],
    [x('ям[аыуе]|ямой|ямами|ямах|ямк[аиуе]'), 3],
    [w('тротуар'), 2], [x('люк|люка|люки|люке|люком|люку'), 2], [w('бордюр'), 2],
    [w('разметк'), 2], [w('светофор'), 2], [w('проезж'), 2], [w('колдоб'), 2],
    [w('пешеходн'), 1], [w('перекрест'), 1],
  ],
  lighting: [
    [w('фонар'), 3], [w('освещ'), 3], [w('лампочк'), 2], [x('лампа|лампы|лампу|ламп'), 2],
    [w('темн'), 1], [x('не горит|не горят|не горело'), 2], [w('перегорел'), 2],
    [w('прожектор'), 2], [w('подсветк'), 1],
  ],
  waste: [
    [w('мусор'), 3], [w('контейнер'), 3], [w('свалк'), 3], [w('вывез'), 2], [w('вывоз'), 2],
    [w('отход'), 2], [x('урна|урны|урну|урне|урн'), 2], [w('помойк'), 3], [w('захламл'), 2],
  ],
  heating: [
    [w('отоплен'), 3], [w('батаре'), 3], [w('радиатор'), 3], [w('тепл'), 2], [w('холодн'), 2],
    [x('не греет|не греют|не греется'), 2], [w('котельн'), 3], [w('теплотрасс'), 3],
    [w('замерза'), 2], [w('горяч'), 1],
  ],
};

/** Минимальный суммарный вес, чтобы назвать категорию. */
const MIN_SCORE = 2;

export interface Classification {
  category: CategoryId;
  confidence: number;
  scores: Record<string, number>;
}

export function classify(text: string): Classification {
  const n = normalize(text);
  const scores: Record<string, number> = {};
  for (const [cat, rules] of Object.entries(LEXICON)) {
    let s = 0;
    for (const [re, wt] of rules) if (re.test(n)) s += wt;
    scores[cat] = s;
  }
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [topCat, top] = ranked[0];
  const second = ranked[1][1];
  if (top < MIN_SCORE) return { category: 'other', confidence: 0.2, scores };
  const share = top / (top + second);
  const strength = 1 - Math.exp(-top / 3);
  return { category: topCat as CategoryId, confidence: Math.round(share * strength * 100) / 100, scores };
}

/** [шаблон, вклад, пояснение] */
const URGENCY_RULES: UrgencyRule[] = [
  [w('авари'), 2, 'авария'],
  [w('прорыв'), 2, 'прорыв'],
  [w('упал'), 2, 'есть пострадавшие или падение'],
  [w('опасн'), 2, 'опасно'],
  [w('срочн'), 2, 'просят срочно'],
  [w('мороз'), 2, 'мороз'],
  [w('провал'), 2, 'провал'],
  [w('пожар'), 2, 'пожар'],
  [w('затоп'), 2, 'затопление'],
  [w('травм'), 2, 'травма'],
  [x('нет тепла|без тепла|нет отоплен[а-я]*|без отоплен[а-я]*|отоплен[а-я]* нет'), 2, 'нет тепла'],
  [w('вторые сутки|третий день|третьи сутки|несколько дней|не первый день'), 2, 'длится несколько дней'],
  [x('дет[иьяе]|детей|детям|детьми|детск[а-я]*|ребен[а-я]*'), 2, 'затронуты дети'],
  [w('школ'), 1, 'рядом школа'],
  [w('больниц|поликлиник'), 1, 'рядом медучреждение'],
  [w('инвалид|пожил|старик|старушк'), 1, 'уязвимые жители'],
  [w('недел'), 1, 'длится неделю'],
  [w('давно'), 1, 'давно'],
  [w('снова|опять'), 1, 'повторяется'],
  [w('иногда|небольш|мелк'), -1, 'проблема небольшая'],
];

export interface UrgencyResult {
  level: UrgencyLevel;
  score: number;
  reasons: string[];
}

export function urgency(text: string, category: CategoryId): UrgencyResult {
  const n = normalize(text);
  let score = category === 'heating' ? 2 : 1;
  const reasons: string[] = [];
  for (const [re, pts, label] of URGENCY_RULES) {
    if (re.test(n)) {
      score += pts;
      if (pts > 0) reasons.push(label);
    }
  }
  const level: UrgencyLevel = score >= 4 ? 3 : score >= 2 ? 2 : 1;
  return { level, score, reasons };
}

// ---------- районы ----------

export interface CompiledDistrict {
  d: District;
  res: RegExp[];
  last: string;
}

export function compileDistricts(districts: District[]): CompiledDistrict[] {
  return districts.map((d) => ({
    d,
    res: d.aliases.map((a) => (a.startsWith('=') ? x(a.slice(1)) : w(a))),
    last: normalize(d.name).split(' ').pop() ?? '',
  }));
}

export function findDistrict(text: string, address: string, compiled: CompiledDistrict[]): string | null {
  for (const src of [address, text]) {
    const n = normalize(src);
    if (!n) continue;
    const m = n.match(/район[а-я]* ([a-zа-я0-9]+)/);
    if (m) {
      const word = m[1];
      const hit = compiled.find(
        (c) => c.last === word || c.d.aliases.some((a) => !a.startsWith('=') && word.startsWith(a)),
      );
      if (hit) return hit.d.id;
    }
    let best: CompiledDistrict | null = null;
    let bestHits = 0;
    for (const c of compiled) {
      let hits = 0;
      for (const re of c.res) if (re.test(n)) hits++;
      if (hits > bestHits) {
        best = c;
        bestHits = hits;
      }
    }
    if (best) return best.d.id;
  }
  return null;
}

// ---------- сигнатура и адрес ----------

const STOP = new Set(
  (
    'и в во на не у с со по к ко а но о об от за из что это как уже еще нет там тут очень при для до же бы ли то ' +
    'его ее их мы вы я он она они нас вас мне нам вам или так все вот был была было были который которая ' +
    'просим пожалуйста здравствуйте добрый день вечер утро наш наша наши этот эта эти тоже можно надо нужно ' +
    'ул улица дом д кв'
  ).split(' '),
);

function stem(t: string): string {
  if (/^\d+$/.test(t)) return t;
  if (t.length >= 6) return t.slice(0, 5);
  if (t.length === 5) return t.slice(0, 4);
  return t;
}

export function signature(text: string): string[] {
  const out = new Set<string>();
  for (const t of normalize(text).split(' ')) {
    if (!t || STOP.has(t)) continue;
    if (t.length < 3) continue;
    if (/^\d+$/.test(t)) continue;
    out.add(stem(t));
  }
  return [...out];
}

const ADDR_WORDS = new Set([
  'ул', 'улица', 'д', 'дом', 'пр', 'проспект', 'пер', 'переулок', 'мкр', 'микрорайон', 'кв', 'г', 'город',
]);

/** "ул. Абая 14" -> "абая|14". Пустая строка, если адреса нет. */
export function addressKey(address: string): string {
  const tokens = normalize(address)
    .split(' ')
    .filter((t) => t && !ADDR_WORDS.has(t));
  const street = tokens.find((t) => !/^\d+[а-я]?$/.test(t));
  const house = tokens.find((t) => /^\d+[а-я]?$/.test(t));
  if (!street && !house) return '';
  return (street ? stem(street) : '') + '|' + (house ?? '');
}

/** Косинусная близость множеств. */
export function similarity(a: string[], b: string[]): { sim: number; shared: number } {
  if (!a.length || !b.length) return { sim: 0, shared: 0 };
  const setB = new Set(b);
  let shared = 0;
  for (const t of a) if (setB.has(t)) shared++;
  return { sim: shared / Math.sqrt(a.length * b.length), shared };
}

export function analyze(text: string, address: string, compiledDistricts: CompiledDistrict[]): Analysis {
  const cls = classify(text);
  const urg = urgency(text, cls.category);
  return {
    category: cls.category,
    confidence: cls.confidence,
    district: findDistrict(text, address, compiledDistricts),
    urgency: urg.level,
    urgencyReasons: urg.reasons,
    sig: signature(text),
    addrKey: addressKey(address),
  };
}
