// @ts-nocheck
/**
 * Invoice OCR Service (server-side)
 *
 * Runs the document through a configured OCR provider (AWS Textract, Azure Form
 * Recognizer or Google Document AI, see ocr-config.ts) and parses the recognised text
 * into structured invoice data with InvoiceDataExtractor.
 *
 * No provider configured -> NotConfiguredError. There is no local/Tesseract engine on
 * the server, so 'tesseract' is reported as not configured instead of returning
 * placeholder text.
 */
import { ExtractedInvoiceData, InvoiceDataExtractor } from './invoice-data-extractor'
import { ocrConfig, type OCRConfig, type AWSConfig, type AzureConfig, type GoogleCloudConfig } from './ocr-config'
import { NotConfiguredError, ApiError, ErrorCode } from '@/lib/utils/errors'

export type OCRProviderName = 'google' | 'azure' | 'aws' | 'tesseract' | 'auto'

const PROVIDER_NAMES: readonly OCRProviderName[] = ['google', 'azure', 'aws', 'tesseract', 'auto']

export interface InvoiceOCROptions {
  /** Provider to use; defaults to the service's provider ('auto' = configured priority order). */
  provider?: OCRProviderName
  /** MIME type of the document (Google Document AI needs it). Default image/jpeg. */
  mimeType?: string
  /** Accepted for compatibility; image enhancement is done by the providers. */
  enhance?: boolean
}

/** Largest document accepted (AWS Textract's synchronous limit is 10 MB). */
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024

interface Recognised {
  text: string
  /** Entity-style structured data understood by InvoiceDataExtractor (Google only). */
  structured?: { entities?: unknown[] }
}

export class InvoiceOCRService {
  private extractor: InvoiceDataExtractor
  private provider: OCRProviderName = 'auto'

  constructor() {
    this.extractor = new InvoiceDataExtractor()
  }

  /** Choose the provider used when a call does not name one. */
  setOCRProvider(provider: OCRProviderName): void {
    if (!PROVIDER_NAMES.includes(provider)) {
      throw new ApiError(ErrorCode.INVALID_INPUT, `Unknown OCR provider '${String(provider)}'`)
    }
    this.provider = provider
  }

  getOCRProvider(): OCRProviderName {
    return this.provider
  }

  /**
   * Extract invoice data from an image held in a data: URL (base64). Remote URLs are
   * not fetched here (that would let callers make the server request arbitrary hosts);
   * download the file first and use extractFromFile.
   */
  async extractInvoice(imageUrl: string, options?: InvoiceOCROptions): Promise<ExtractedInvoiceData> {
    const match = /^data:([\w/+.-]+);base64,([\s\S]+)$/.exec(String(imageUrl || ''))
    if (!match) {
      throw new ApiError(
        ErrorCode.INVALID_INPUT,
        'Only base64 data: URLs are accepted; download the document and use extractFromFile'
      )
    }
    return this.extractFromFile(Buffer.from(match[2], 'base64'), { mimeType: match[1], ...options })
  }

  /**
   * Extract invoice data from a file or buffer.
   */
  async extractFromFile(file: File | Buffer, options?: InvoiceOCROptions): Promise<ExtractedInvoiceData> {
    const buffer = Buffer.isBuffer(file) ? file : Buffer.from(await file.arrayBuffer())
    if (buffer.length === 0) {
      throw new ApiError(ErrorCode.VALIDATION_ERROR, 'The document is empty')
    }
    if (buffer.length > MAX_DOCUMENT_BYTES) {
      throw new ApiError(ErrorCode.VALIDATION_ERROR, 'The document exceeds the 10MB OCR limit')
    }
    const mimeType =
      options?.mimeType || (!Buffer.isBuffer(file) && (file as File).type) || 'image/jpeg'
    const recognised = await this.recognise(buffer, options?.provider || this.provider, mimeType)
    return this.extractor.extract(recognised.text, recognised.structured)
  }

  /** Run OCR with the requested provider, or the configured ones in priority order. */
  private async recognise(buffer: Buffer, provider: OCRProviderName, mimeType: string): Promise<Recognised> {
    const configured = ocrConfig.providers.filter(p => p.enabled && p.provider !== 'tesseract')
    const candidates =
      provider === 'auto' ? configured : configured.filter(p => p.provider === provider)

    if (candidates.length === 0) {
      throw new NotConfiguredError(
        provider === 'auto' || provider === 'tesseract'
          ? 'No OCR provider is configured (enable AWS_OCR_ENABLED, AZURE_OCR_ENABLED or GOOGLE_CLOUD_OCR_ENABLED)'
          : `The ${provider} OCR provider is not configured`,
        { integration: 'ocr', provider }
      )
    }

    let lastError: unknown
    for (const config of candidates) {
      try {
        return await this.runProvider(config, buffer, mimeType)
      } catch (error) {
        lastError = error
        if (provider !== 'auto' || !ocrConfig.fallbackEnabled) break
        console.warn(`[ocr] ${config.provider} failed, trying the next provider`)
      }
    }
    throw lastError instanceof Error ? lastError : new Error('OCR processing failed')
  }

  private async runProvider(config: OCRConfig, buffer: Buffer, mimeType: string): Promise<Recognised> {
    switch (config.provider) {
      case 'aws': {
        const { AWSTextractProvider } = await import('./providers/aws-textract')
        const response = await new AWSTextractProvider(config as AWSConfig).analyzeDocument(buffer)
        return { text: response.text }
      }
      case 'azure': {
        const { AzureFormRecognizerProvider } = await import('./providers/azure-form-recognizer')
        const response = await new AzureFormRecognizerProvider(config as AzureConfig).analyzeDocument(buffer)
        return { text: response.text }
      }
      case 'google': {
        const { GoogleDocumentAIProvider } = await import('./providers/google-document-ai')
        const response = await new GoogleDocumentAIProvider(config as GoogleCloudConfig).processDocument(
          buffer,
          mimeType
        )
        return { text: response.text, structured: { entities: response.entities } }
      }
      default:
        throw new NotConfiguredError(`The ${config.provider} OCR provider is not available`, {
          integration: 'ocr',
        })
    }
  }
}
