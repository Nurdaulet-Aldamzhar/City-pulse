import { Injectable } from '@nestjs/common';
import { Analysis } from '../common/types';
import { AppConfigService } from '../core/app-config.service';
import { analyze } from './analyzer';

/**
 * Единственная точка, через которую остальной код разбирает текст.
 * Чтобы подключить ML-модель или LLM, замените тело analyze() и верните тот же объект Analysis.
 */
@Injectable()
export class NlpService {
  constructor(private readonly config: AppConfigService) {}

  analyze(text: string, address = ''): Analysis {
    return analyze(text, address, this.config.compiled);
  }
}
