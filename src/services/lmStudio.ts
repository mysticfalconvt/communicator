import { env } from '../config/env';
import type {
  LMStudioModelsResponse,
  ChatCompletionRequest,
  ChatCompletionResponse,
} from '../types';

export class LMStudioClient {
  private baseUrl: string;

  constructor() {
    this.baseUrl = env.LM_STUDIO_ENDPOINT;
  }

  /**
   * Get available models from LM Studio
   * Returns empty array if LM Studio is down
   */
  async getModels(): Promise<LMStudioModelsResponse['data']> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        console.error('LM Studio models request failed:', response.statusText);
        return [];
      }

      const data: LMStudioModelsResponse = await response.json();
      return data.data || [];
    } catch (error) {
      console.error('Failed to fetch models from LM Studio:', error);
      return [];
    }
  }

  /**
   * Send a chat completion request to LM Studio
   */
  async chatCompletion(request: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`LM Studio request failed: ${response.statusText}. ${errorText}`);
    }

    return await response.json();
  }

  /**
   * Helper method for simple text completions
   */
  async complete(
    model: string,
    prompt: string,
    systemPrompt?: string,
    temperature: number = 0.7,
    maxTokens?: number
  ): Promise<string> {
    const messages = [];

    if (systemPrompt) {
      messages.push({ role: 'system' as const, content: systemPrompt });
    }

    messages.push({ role: 'user' as const, content: prompt });

    const response = await this.chatCompletion({
      model,
      messages,
      temperature,
      ...(maxTokens && { max_tokens: maxTokens }),
    });

    return response.choices[0]?.message?.content || '';
  }

  /**
   * Chat completion with tool calling support
   */
  async chatCompletionWithTools(
    request: ChatCompletionRequest
  ): Promise<ChatCompletionResponse> {
    return this.chatCompletion(request);
  }
}

// Export singleton instance
export const lmStudio = new LMStudioClient();
