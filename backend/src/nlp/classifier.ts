import { CategoryId } from '../common/types';
import { classify, signature } from './analyzer';

/** Примеры для обучения: категория → список текстов жалоб. */
export type TrainingData = Record<string, string[]>;

export interface Prediction {
  category: CategoryId;
  /** Насколько модель уверена в выбранной категории, от 0 до 1. */
  probability: number;
}

/**
 * Наивный байесовский классификатор (Naive Bayes).
 *
 * Обучение: по примерам считаем, как часто каждое слово встречается в каждой категории.
 * Предсказание: для нового текста берём его слова и для каждой категории перемножаем
 * вероятности этих слов (в логарифмах, чтобы числа не стали слишком маленькими).
 * Категория с наибольшим результатом побеждает.
 */
export class NaiveBayesClassifier {
  private readonly classes: string[];
  private readonly logPrior = new Map<string, number>();
  private readonly wordCounts = new Map<string, Map<string, number>>();
  private readonly totalWords = new Map<string, number>();
  private readonly vocabulary = new Set<string>();

  constructor(data: TrainingData) {
    this.classes = Object.keys(data);
    const totalDocs = Object.values(data).reduce((sum, texts) => sum + texts.length, 0);

    for (const cls of this.classes) {
      const counts = new Map<string, number>();
      let total = 0;
      for (const text of data[cls]) {
        for (const word of signature(text)) {
          counts.set(word, (counts.get(word) ?? 0) + 1);
          this.vocabulary.add(word);
          total++;
        }
      }
      this.wordCounts.set(cls, counts);
      this.totalWords.set(cls, total);
      // Априорная вероятность категории: какую долю примеров она занимает.
      this.logPrior.set(cls, Math.log(data[cls].length / totalDocs));
    }
  }

  /** Сколько разных слов знает модель. */
  get vocabularySize(): number {
    return this.vocabulary.size;
  }

  predict(text: string): Prediction | null {
    // Слова, которых не было в обучении, игнорируем.
    const words = signature(text).filter((w) => this.vocabulary.has(w));
    if (words.length === 0) return null; // ни одного знакомого слова: сказать нечего

    const V = this.vocabulary.size;
    const logScores = this.classes.map((cls) => {
      const counts = this.wordCounts.get(cls)!;
      const total = this.totalWords.get(cls)!;
      let score = this.logPrior.get(cls)!;
      for (const w of words) {
        // +1 в числителе и V в знаменателе: сглаживание Лапласа, чтобы незнакомое
        // для категории слово не обнуляло всё произведение.
        score += Math.log(((counts.get(w) ?? 0) + 1) / (total + V));
      }
      return score;
    });

    // Из логарифмов обратно в вероятности (softmax): в сумме они дают 1.
    const max = Math.max(...logScores);
    const exps = logScores.map((s) => Math.exp(s - max));
    const sum = exps.reduce((a, b) => a + b, 0);
    let best = 0;
    for (let i = 1; i < exps.length; i++) if (exps[i] > exps[best]) best = i;
    return { category: this.classes[best] as CategoryId, probability: exps[best] / sum };
  }
}

export interface CategoryDecision {
  category: CategoryId;
  confidence: number;
  source: 'ml' | 'dictionary';
}

/**
 * Гибрид: категорию называет тот, кто в ней увереннее, модель или словарь.
 * Так модель расширяет охват (казахский язык, слова не из словаря) и исправляет ошибки словаря
 * («холодная вода» это не отопление), а словарь отвечает, когда модели нет или все слова ей незнакомы.
 */
export function decideCategory(text: string, model: NaiveBayesClassifier | null): CategoryDecision {
  const dictionary = classify(text);
  const ml = model?.predict(text) ?? null;
  if (ml && ml.probability > dictionary.confidence) {
    // Если оба согласны, уверенность берём наибольшую.
    const confidence = ml.category === dictionary.category ? Math.max(ml.probability, dictionary.confidence) : ml.probability;
    return { category: ml.category, confidence: Math.round(confidence * 100) / 100, source: 'ml' };
  }
  return { category: dictionary.category, confidence: dictionary.confidence, source: 'dictionary' };
}