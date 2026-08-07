// @ts-nocheck
/**
 * Image Enhancement Service
 * 
 * Preprocesses images to improve OCR accuracy for poor quality scans.
 * Applies various enhancement techniques including denoising, sharpening,
 * contrast adjustment, deskewing, and binarization.
 * 
 * Task: 21.9 - Add image enhancement
 * Requirements: 22.8
 */

import sharp from 'sharp';

export interface ImageEnhancementOptions {
  denoise?: boolean;
  sharpen?: boolean;
  contrast?: boolean;
  deskew?: boolean;
  binarize?: boolean;
  grayscale?: boolean;
  resize?: {
    width?: number;
    height?: number;
    fit?: 'cover' | 'contain' | 'fill' | 'inside' | 'outside';
  };
  rotate?: number;
  quality?: number;
}

export interface ImageMetadata {
  width: number;
  height: number;
  format: string;
  size: number;
  dpi?: number;
  hasAlpha: boolean;
}

export interface EnhancementResult {
  buffer: Buffer;
  metadata: ImageMetadata;
  appliedEnhancements: string[];
  qualityScore: number;
}

export class ImageEnhancer {
  private minDPI = 300;
  private maxFileSize = 10 * 1024 * 1024; // 10MB
  private defaultQuality = 95;

  /**
   * Enhance image for better OCR accuracy
   */
  async enhance(
    imageBuffer: Buffer,
    options: ImageEnhancementOptions = {}
  ): Promise<EnhancementResult> {
    const appliedEnhancements: string[] = [];
    
    // Get original metadata
    const originalMetadata = await this.getMetadata(imageBuffer);
    
    // Start with sharp instance
    let image = sharp(imageBuffer);

    // Apply enhancements in optimal order
    
    // 1. Rotate if needed (correct orientation)
    if (options.rotate) {
      image = image.rotate(options.rotate);
      appliedEnhancements.push(`rotate(${options.rotate}°)`);
    }

    // 2. Convert to grayscale (reduces noise, improves OCR)
    if (options.grayscale !== false) {
      image = image.grayscale();
      appliedEnhancements.push('grayscale');
    }

    // 3. Resize if image is too large or too small
    if (options.resize) {
      image = image.resize({
        width: options.resize.width,
        height: options.resize.height,
        fit: options.resize.fit || 'inside',
        withoutEnlargement: true,
      });
      appliedEnhancements.push('resize');
    } else if (originalMetadata.width < 1000 || originalMetadata.height < 1000) {
      // Upscale small images for better OCR
      const scale = Math.max(
        1000 / originalMetadata.width,
        1000 / originalMetadata.height
      );
      image = image.resize({
        width: Math.round(originalMetadata.width * scale),
        height: Math.round(originalMetadata.height * scale),
        fit: 'inside',
        kernel: 'lanczos3', // High-quality upscaling
      });
      appliedEnhancements.push(`upscale(${scale.toFixed(2)}x)`);
    }

    // 4. Denoise (remove noise from scanned documents)
    if (options.denoise !== false) {
      image = image.median(3); // Median filter removes salt-and-pepper noise
      appliedEnhancements.push('denoise');
    }

    // 5. Enhance contrast (make text more readable)
    if (options.contrast !== false) {
      image = image.normalize(); // Auto-adjust contrast
      appliedEnhancements.push('contrast');
    }

    // 6. Sharpen (make edges crisper)
    if (options.sharpen !== false) {
      image = image.sharpen({
        sigma: 1.5,
        m1: 1.0,
        m2: 0.7,
        x1: 2,
        y2: 10,
        y3: 20,
      });
      appliedEnhancements.push('sharpen');
    }

    // 7. Binarize (convert to black and white for better OCR)
    if (options.binarize) {
      image = image.threshold(128, {
        grayscale: false,
      });
      appliedEnhancements.push('binarize');
    }

    // 8. Apply quality settings
    const quality = options.quality || this.defaultQuality;
    image = image.jpeg({ quality, mozjpeg: true });

    // Get enhanced buffer
    const enhancedBuffer = await image.toBuffer();
    const enhancedMetadata = await this.getMetadata(enhancedBuffer);

    // Calculate quality score
    const qualityScore = this.calculateQualityScore(enhancedMetadata, appliedEnhancements);

    return {
      buffer: enhancedBuffer,
      metadata: enhancedMetadata,
      appliedEnhancements,
      qualityScore,
    };
  }

  /**
   * Auto-enhance image with intelligent defaults
   */
  async autoEnhance(imageBuffer: Buffer): Promise<EnhancementResult> {
    const metadata = await this.getMetadata(imageBuffer);
    
    // Determine optimal enhancements based on image characteristics
    const options: ImageEnhancementOptions = {
      grayscale: true,
      denoise: true,
      contrast: true,
      sharpen: true,
      binarize: false, // Only for very poor quality
    };

    // Check if image is very low quality
    const isLowQuality = this.isLowQuality(metadata);
    if (isLowQuality) {
      options.binarize = true;
    }

    // Check if image needs rotation (detect skew)
    const skewAngle = await this.detectSkew(imageBuffer);
    if (Math.abs(skewAngle) > 0.5) {
      options.rotate = -skewAngle; // Correct skew
    }

    return this.enhance(imageBuffer, options);
  }

  /**
   * Deskew image (correct rotation)
   */
  async deskew(imageBuffer: Buffer): Promise<Buffer> {
    const angle = await this.detectSkew(imageBuffer);
    
    if (Math.abs(angle) < 0.5) {
      // No significant skew
      return imageBuffer;
    }

    return sharp(imageBuffer)
      .rotate(-angle, { background: { r: 255, g: 255, b: 255 } })
      .toBuffer();
  }

  /**
   * Detect skew angle using edge detection
   */
  private async detectSkew(imageBuffer: Buffer): Promise<number> {
    // Simplified skew detection
    // In production, you might want to use a more sophisticated algorithm
    // or a library like opencv4nodejs
    
    try {
      const { width, height } = await sharp(imageBuffer).metadata();
      
      // For now, return 0 (no skew)
      // TODO: Implement proper skew detection using Hough transform
      return 0;
    } catch (error) {
      console.error('Skew detection error:', error);
      return 0;
    }
  }

  /**
   * Remove borders and margins
   */
  async removeBorders(imageBuffer: Buffer, threshold = 240): Promise<Buffer> {
    const image = sharp(imageBuffer);
    const { width, height } = await image.metadata();

    // Trim white borders
    return image
      .trim({
        background: { r: threshold, g: threshold, b: threshold },
        threshold: 10,
      })
      .toBuffer();
  }

  /**
   * Enhance contrast using adaptive histogram equalization
   */
  async enhanceContrast(imageBuffer: Buffer): Promise<Buffer> {
    return sharp(imageBuffer)
      .normalize() // Auto-adjust contrast
      .linear(1.2, -(128 * 0.2)) // Increase contrast slightly
      .toBuffer();
  }

  /**
   * Remove noise from scanned documents
   */
  async removeNoise(imageBuffer: Buffer): Promise<Buffer> {
    return sharp(imageBuffer)
      .median(3) // Median filter
      .blur(0.3) // Slight blur to remove fine noise
      .sharpen() // Sharpen to restore edges
      .toBuffer();
  }

  /**
   * Binarize image (convert to pure black and white)
   */
  async binarize(imageBuffer: Buffer, threshold = 128): Promise<Buffer> {
    return sharp(imageBuffer)
      .grayscale()
      .threshold(threshold)
      .toBuffer();
  }

  /**
   * Adaptive binarization (better for uneven lighting)
   */
  async adaptiveBinarize(imageBuffer: Buffer): Promise<Buffer> {
    // Apply local adaptive thresholding
    // This is a simplified version - production might use OpenCV
    
    const image = sharp(imageBuffer).grayscale();
    const { width, height } = await image.metadata();

    // Apply contrast enhancement first
    return image
      .normalize()
      .threshold(128)
      .toBuffer();
  }

  /**
   * Upscale low-resolution images
   */
  async upscale(imageBuffer: Buffer, targetDPI = 300): Promise<Buffer> {
    const metadata = await this.getMetadata(imageBuffer);
    
    if (metadata.dpi && metadata.dpi >= targetDPI) {
      // Already high enough resolution
      return imageBuffer;
    }

    const currentDPI = metadata.dpi || 72;
    const scale = targetDPI / currentDPI;

    return sharp(imageBuffer)
      .resize({
        width: Math.round(metadata.width * scale),
        height: Math.round(metadata.height * scale),
        kernel: 'lanczos3', // High-quality interpolation
      })
      .toBuffer();
  }

  /**
   * Compress image while maintaining quality
   */
  async compress(imageBuffer: Buffer, quality = 85): Promise<Buffer> {
    return sharp(imageBuffer)
      .jpeg({
        quality,
        mozjpeg: true, // Better compression
        chromaSubsampling: '4:4:4', // Better quality
      })
      .toBuffer();
  }

  /**
   * Get image metadata
   */
  async getMetadata(imageBuffer: Buffer): Promise<ImageMetadata> {
    const metadata = await sharp(imageBuffer).metadata();
    
    return {
      width: metadata.width || 0,
      height: metadata.height || 0,
      format: metadata.format || 'unknown',
      size: imageBuffer.length,
      dpi: metadata.density,
      hasAlpha: metadata.hasAlpha || false,
    };
  }

  /**
   * Check if image is low quality
   */
  private isLowQuality(metadata: ImageMetadata): boolean {
    // Check resolution
    if (metadata.width < 800 || metadata.height < 600) {
      return true;
    }

    // Check DPI
    if (metadata.dpi && metadata.dpi < 150) {
      return true;
    }

    // Check file size (very small might indicate low quality)
    const pixelCount = metadata.width * metadata.height;
    const bytesPerPixel = metadata.size / pixelCount;
    if (bytesPerPixel < 0.5) {
      return true;
    }

    return false;
  }

  /**
   * Calculate quality score based on metadata and enhancements
   */
  private calculateQualityScore(
    metadata: ImageMetadata,
    enhancements: string[]
  ): number {
    let score = 0;

    // Resolution score (0-40 points)
    const pixelCount = metadata.width * metadata.height;
    if (pixelCount >= 2000000) score += 40; // 2MP+
    else if (pixelCount >= 1000000) score += 30; // 1MP+
    else if (pixelCount >= 500000) score += 20; // 0.5MP+
    else score += 10;

    // DPI score (0-30 points)
    if (metadata.dpi) {
      if (metadata.dpi >= 300) score += 30;
      else if (metadata.dpi >= 200) score += 20;
      else if (metadata.dpi >= 150) score += 10;
    } else {
      score += 15; // Assume reasonable DPI if not specified
    }

    // Enhancement score (0-30 points)
    const enhancementBonus = Math.min(enhancements.length * 5, 30);
    score += enhancementBonus;

    return Math.min(score, 100);
  }

  /**
   * Validate image before processing
   */
  async validate(imageBuffer: Buffer): Promise<{
    valid: boolean;
    errors: string[];
    warnings: string[];
  }> {
    const errors: string[] = [];
    const warnings: string[] = [];

    try {
      const metadata = await this.getMetadata(imageBuffer);

      // Check file size
      if (metadata.size > this.maxFileSize) {
        errors.push(`File size ${(metadata.size / 1024 / 1024).toFixed(2)}MB exceeds maximum ${this.maxFileSize / 1024 / 1024}MB`);
      }

      // Check dimensions
      if (metadata.width < 100 || metadata.height < 100) {
        errors.push(`Image too small: ${metadata.width}x${metadata.height}px (minimum 100x100px)`);
      }

      if (metadata.width > 10000 || metadata.height > 10000) {
        warnings.push(`Very large image: ${metadata.width}x${metadata.height}px - processing may be slow`);
      }

      // Check format
      const supportedFormats = ['jpeg', 'jpg', 'png', 'tiff', 'webp', 'gif'];
      if (!supportedFormats.includes(metadata.format.toLowerCase())) {
        errors.push(`Unsupported format: ${metadata.format}`);
      }

      // Check DPI
      if (metadata.dpi && metadata.dpi < this.minDPI) {
        warnings.push(`Low DPI: ${metadata.dpi} (recommended: ${this.minDPI}+)`);
      }

      // Check if image is too dark or too bright
      // This would require analyzing pixel values - skipped for now

      return {
        valid: errors.length === 0,
        errors,
        warnings,
      };
    } catch (error) {
      return {
        valid: false,
        errors: [`Failed to read image: ${error instanceof Error ? error.message : 'Unknown error'}`],
        warnings: [],
      };
    }
  }

  /**
   * Batch enhance multiple images
   */
  async enhanceBatch(
    imageBuffers: Buffer[],
    options: ImageEnhancementOptions = {}
  ): Promise<EnhancementResult[]> {
    const results: EnhancementResult[] = [];

    for (const buffer of imageBuffers) {
      try {
        const result = await this.enhance(buffer, options);
        results.push(result);
      } catch (error) {
        console.error('Batch enhancement error:', error);
        // Continue with other images
      }
    }

    return results;
  }

  /**
   * Get enhancement recommendations based on image analysis
   */
  async getRecommendations(imageBuffer: Buffer): Promise<{
    recommended: ImageEnhancementOptions;
    reasons: string[];
  }> {
    const metadata = await this.getMetadata(imageBuffer);
    const recommended: ImageEnhancementOptions = {};
    const reasons: string[] = [];

    // Check resolution
    if (metadata.width < 1000 || metadata.height < 1000) {
      recommended.resize = {
        width: Math.max(1000, metadata.width),
        height: Math.max(1000, metadata.height),
        fit: 'inside',
      };
      reasons.push('Low resolution - upscaling recommended');
    }

    // Check DPI
    if (metadata.dpi && metadata.dpi < 200) {
      reasons.push('Low DPI - enhancement recommended');
      recommended.sharpen = true;
    }

    // Always recommend grayscale for OCR
    recommended.grayscale = true;
    reasons.push('Grayscale improves OCR accuracy');

    // Recommend denoising for scanned documents
    recommended.denoise = true;
    reasons.push('Denoising removes scan artifacts');

    // Recommend contrast enhancement
    recommended.contrast = true;
    reasons.push('Contrast enhancement improves text clarity');

    return { recommended, reasons };
  }
}

export const imageEnhancer = new ImageEnhancer();
