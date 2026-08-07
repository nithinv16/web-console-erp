// @ts-nocheck
/**
 * AWS Bedrock Streaming Support
 * 
 * Provides streaming capabilities for Bedrock responses
 * Useful for real-time conversational interfaces
 */

import { BedrockClient, BedrockRequest, StreamChunk } from './bedrock-client';

export interface StreamingConfig {
  onChunk?: (chunk: string) => void;
  onComplete?: (fullText: string) => void;
  onError?: (error: Error) => void;
  bufferSize?: number;
}

export interface StreamingResponse {
  text: string;
  chunks: string[];
  totalChunks: number;
  duration: number;
}

/**
 * Bedrock Streaming Handler
 * Manages streaming responses from Bedrock with buffering and callbacks
 */
export class BedrockStreamingHandler {
  private client: BedrockClient;
  private config: StreamingConfig;

  constructor(client: BedrockClient, config: StreamingConfig = {}) {
    this.client = client;
    this.config = {
      bufferSize: 10,
      ...config,
    };
  }

  /**
   * Stream response from Bedrock with callbacks
   */
  async stream(request: BedrockRequest): Promise<StreamingResponse> {
    const startTime = Date.now();
    const chunks: string[] = [];
    let fullText = '';

    try {
      const stream = this.client.invokeStream(request);

      for await (const chunk of stream) {
        if (!chunk.isComplete && chunk.text) {
          chunks.push(chunk.text);
          fullText += chunk.text;

          // Call chunk callback
          if (this.config.onChunk) {
            this.config.onChunk(chunk.text);
          }
        }
      }

      // Call complete callback
      if (this.config.onComplete) {
        this.config.onComplete(fullText);
      }

      return {
        text: fullText,
        chunks,
        totalChunks: chunks.length,
        duration: Date.now() - startTime,
      };
    } catch (error) {
      // Call error callback
      if (this.config.onError) {
        this.config.onError(error as Error);
      }
      throw error;
    }
  }

  /**
   * Stream with buffering for smoother output
   */
  async streamWithBuffer(request: BedrockRequest): Promise<StreamingResponse> {
    const startTime = Date.now();
    const chunks: string[] = [];
    let fullText = '';
    let buffer: string[] = [];

    try {
      const stream = this.client.invokeStream(request);

      for await (const chunk of stream) {
        if (!chunk.isComplete && chunk.text) {
          buffer.push(chunk.text);

          // Flush buffer when it reaches buffer size
          if (buffer.length >= (this.config.bufferSize || 10)) {
            const bufferedText = buffer.join('');
            chunks.push(bufferedText);
            fullText += bufferedText;

            if (this.config.onChunk) {
              this.config.onChunk(bufferedText);
            }

            buffer = [];
          }
        }
      }

      // Flush remaining buffer
      if (buffer.length > 0) {
        const bufferedText = buffer.join('');
        chunks.push(bufferedText);
        fullText += bufferedText;

        if (this.config.onChunk) {
          this.config.onChunk(bufferedText);
        }
      }

      // Call complete callback
      if (this.config.onComplete) {
        this.config.onComplete(fullText);
      }

      return {
        text: fullText,
        chunks,
        totalChunks: chunks.length,
        duration: Date.now() - startTime,
      };
    } catch (error) {
      if (this.config.onError) {
        this.config.onError(error as Error);
      }
      throw error;
    }
  }

  /**
   * Create a readable stream for Server-Sent Events (SSE)
   */
  async *createSSEStream(request: BedrockRequest): AsyncGenerator<string> {
    try {
      const stream = this.client.invokeStream(request);

      for await (const chunk of stream) {
        if (!chunk.isComplete && chunk.text) {
          // Format as SSE
          yield `data: ${JSON.stringify({ text: chunk.text, done: false })}\n\n`;
        }
      }

      // Send completion event
      yield `data: ${JSON.stringify({ text: '', done: true })}\n\n`;
    } catch (error) {
      // Send error event
      yield `data: ${JSON.stringify({ error: (error as Error).message, done: true })}\n\n`;
    }
  }

  /**
   * Stream to a writable stream (for Node.js streams)
   */
  async streamToWritable(
    request: BedrockRequest,
    writable: NodeJS.WritableStream
  ): Promise<void> {
    try {
      const stream = this.client.invokeStream(request);

      for await (const chunk of stream) {
        if (!chunk.isComplete && chunk.text) {
          writable.write(chunk.text);
        }
      }

      writable.end();
    } catch (error) {
      // Handle error - writable stream doesn't have destroy method in all environments
      if ('destroy' in writable && typeof (writable as any).destroy === 'function') {
        (writable as any).destroy(error as Error);
      }
      throw error;
    }
  }

  /**
   * Collect full response from stream
   */
  async collectStream(request: BedrockRequest): Promise<string> {
    let fullText = '';

    const stream = this.client.invokeStream(request);

    for await (const chunk of stream) {
      if (!chunk.isComplete && chunk.text) {
        fullText += chunk.text;
      }
    }

    return fullText;
  }
}

/**
 * Helper function to create streaming handler
 */
export function createStreamingHandler(
  client: BedrockClient,
  config?: StreamingConfig
): BedrockStreamingHandler {
  return new BedrockStreamingHandler(client, config);
}

/**
 * Helper function for simple streaming with callbacks
 */
export async function streamBedrock(
  client: BedrockClient,
  request: BedrockRequest,
  onChunk: (chunk: string) => void,
  onComplete?: (fullText: string) => void,
  onError?: (error: Error) => void
): Promise<StreamingResponse> {
  const handler = new BedrockStreamingHandler(client, {
    onChunk,
    onComplete,
    onError,
  });

  return handler.stream(request);
}
