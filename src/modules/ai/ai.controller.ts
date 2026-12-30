import { Body, Controller, Post } from '@nestjs/common';

import AiService from './ai.service.js';
import { AiChatRequestDto } from './dto/index.js';

import { Public } from '@nestjs/authentication';

@Controller('ai')
class AiController {
  constructor(private readonly aiService: AiService) {}

  @Public()
  @Post('chatAi')
  async askAiRequest(
    @Body() aiChatRequestDto: AiChatRequestDto,
  ): Promise<string> {
    return await this.aiService.getResultFromAi(aiChatRequestDto.message);
  }
}

export default AiController;
