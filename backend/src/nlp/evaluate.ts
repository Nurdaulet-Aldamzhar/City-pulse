/**
 * Измеряет точность: словарь против обученной модели на примерах, которых модель не видела.
 * Запуск: npm run eval -w backend
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { classify } from './analyzer';
import { NaiveBayesClassifier, TrainingData, decideCategory } from './classifier';

const read = (name: string) =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), 'config', name), 'utf8')) as TrainingData;

const model = new NaiveBayesClassifier(read('training.json'));
const evalSet = read('eval.json');

let total = 0;
let dictionaryRight = 0;
let mlAnswered = 0;
let mlRight = 0;
let hybridRight = 0;
const mistakes: string[] = [];

for (const [expected, texts] of Object.entries(evalSet)) {
  for (const text of texts) {
    total++;
    if (classify(text).category === expected) dictionaryRight++;

    const ml = model.predict(text);
    if (ml) {
      mlAnswered++;
      if (ml.category === expected) mlRight++;
    }

    const hybrid = decideCategory(text, model);
    if (hybrid.category === expected) hybridRight++;
    else mistakes.push(`ожидали ${expected}, получили ${hybrid.category}: ${text}`);
  }
}

const pct = (n: number, of: number) => `${((n / of) * 100).toFixed(1)}%`.padStart(6);
console.log(`Проверочных примеров: ${total} (модель их не видела при обучении)\n`);
console.log(`Словарь:            ${pct(dictionaryRight, total)}  (${dictionaryRight} из ${total})`);
console.log(`Модель отдельно:    ${pct(mlRight, mlAnswered)}  (${mlRight} из ${mlAnswered}, знакомые слова нашлись в ${mlAnswered} из ${total})`);
console.log(`Гибрид:             ${pct(hybridRight, total)}  (${hybridRight} из ${total})`);
if (mistakes.length) {
  console.log('\nОшибки гибрида:');
  for (const m of mistakes) console.log('  - ' + m);
}