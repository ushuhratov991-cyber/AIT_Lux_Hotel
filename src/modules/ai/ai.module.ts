import { Module } from '@nestjs/common';

import GeminiClient from './clients/gemini.client.js';
import AiService from './ai.service.js';
import AiController from './ai.controller.js';

@Module({
  controllers: [AiController],
  providers: [GeminiClient, AiService],
  exports: [AiService],
})
class AiModule {}

export default AiModule;
