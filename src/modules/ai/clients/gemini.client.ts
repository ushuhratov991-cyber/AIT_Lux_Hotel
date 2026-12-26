import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { GoogleGenAI, type GenerateContentResponse } from '@google/genai';

@Injectable()
class GeminiClient {
  private readonly geminiAi: GoogleGenAI;

  constructor() {
    this.geminiAi = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  }

  async generateContent(message: string): Promise<string> {
    try {
      const responseFromAi: GenerateContentResponse =
        await this.geminiAi.models.generateContent({
          model: process.env.GEMINI_MODEL!,
          contents: message,
        });

      const text: string | undefined = responseFromAi.text;

      if (!text) {
        throw new InternalServerErrorException(
          `Gemini has returned an empty response. Please try againlater`,
        );
      }

      return text;
    } catch (error) {
      if (error) {
        throw error;
      }

      throw new InternalServerErrorException(
        `Failied to generate context with Gemini. Please, try again later`,
      );
    }
  }
}

export default GeminiClient;
