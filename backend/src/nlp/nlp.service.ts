import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Analysis } from '../common/types';
import { AppConfigService } from '../core/app-config.service';
import { analyze, urgency } from './analyzer';
import { NaiveBayesClassifier, TrainingData, decideCategory } from './classifier';

/**
 * Единственная точка, через которую остальной код разбирает текст.
 *
 * Категорию определяет гибрид: обученная модель (наивный Байес) и словарь.
 * Район, срочность и поиск похожих обращений работают как раньше.
 * Если файла с примерами нет, сервис работает только на словаре, как раньше.
 */
@Injectable()
export class NlpService {
  private readonly log = new Logger(NlpService.name);
  private readonly model: NaiveBayesClassifier | null;

  constructor(
    private readonly config: AppConfigService,
    env: ConfigService,
  ) {
    const file = env.get<string>('TRAINING_PATH') || path.join(process.cwd(), 'config', 'training.json');
    this.model = this.loadModel(file);
  }

  analyze(text: string, address = ''): Analysis {
    // Словарь: категория, район, срочность, сигнатура, адрес.
    const base = analyze(text, address, this.config.compiled);

    // Модель: уточняет категорию.
    const decision = decideCategory(text, this.model);
    if (decision.source === 'dictionary') return base;

    // Срочность зависит от категории (у отопления свой базовый балл), поэтому пересчитываем её.
    const urg = urgency(text, decision.category);
    return {
      ...base,
      category: decision.category,
      confidence: decision.confidence,
      urgency: urg.level,
      urgencyReasons: urg.reasons,
    };
  }

  private loadModel(file: string): NaiveBayesClassifier | null {
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8')) as TrainingData;
      const model = new NaiveBayesClassifier(data);
      const examples = Object.values(data).reduce((sum, texts) => sum + texts.length, 0);
      this.log.log(`Модель обучена на ${examples} примерах, знает ${model.vocabularySize} слов`);
      return model;
    } catch {
      this.log.warn(`Файл с примерами ${file} не найден или повреждён: работает только словарь`);
      return null;
    }
  }
}