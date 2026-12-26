import { Injectable } from '@nestjs/common';

import GeminiClient from './clients/gemini.client.js';

@Injectable()
class AiService {
  constructor(private readonly geminiClient: GeminiClient) {}

  async getResultFromAi(message: string): Promise<string> {
    return await this.geminiClient.generateContent(message);
  }
}

export default AiService;
