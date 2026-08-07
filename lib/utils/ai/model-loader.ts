// @ts-nocheck
/**
 * TensorFlow.js Model Loader Utility
 * 
 * Provides utilities for loading, caching, and managing TensorFlow.js models
 * for client-side AI inference.
 */

import * as tf from '@tensorflow/tfjs';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface ModelConfig {
  name: string;
  version: string;
  url: string;
  type: 'graph' | 'layers';
  inputShape?: number[];
  outputShape?: number[];
  preprocessor?: (input: any) => tf.Tensor;
  postprocessor?: (output: tf.Tensor) => any;
}

export interface CachedModel {
  model: tf.GraphModel | tf.LayersModel;
  config: ModelConfig;
  loadedAt: Date;
  lastUsedAt: Date;
  usageCount: number;
}

export interface ModelLoadOptions {
  forceReload?: boolean;
  warmup?: boolean;
  onProgress?: (progress: number) => void;
}

export interface ModelPredictionOptions {
  batchSize?: number;
  verbose?: boolean;
}

// ============================================================================
// Model Loader Class
// ============================================================================

class TensorFlowModelLoader {
  private modelCache: Map<string, CachedModel> = new Map();
  private maxCacheSize: number = 5;
  private isInitialized: boolean = false;

  /**
   * Initialize TensorFlow.js backend
   */
  async initialize(backend: 'webgl' | 'wasm' | 'cpu' = 'webgl'): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    try {
      await tf.setBackend(backend);
      await tf.ready();
      this.isInitialized = true;
      console.log(`TensorFlow.js initialized with ${backend} backend`);
    } catch (error) {
      console.error('Failed to initialize TensorFlow.js:', error);
      // Fallback to CPU backend
      if (backend !== 'cpu') {
        console.log('Falling back to CPU backend');
        await tf.setBackend('cpu');
        await tf.ready();
        this.isInitialized = true;
      } else {
        throw error;
      }
    }
  }

  /**
   * Load a TensorFlow.js model
   */
  async loadModel(
    config: ModelConfig,
    options: ModelLoadOptions = {}
  ): Promise<tf.GraphModel | tf.LayersModel> {
    // Ensure TensorFlow is initialized
    if (!this.isInitialized) {
      await this.initialize();
    }

    const cacheKey = `${config.name}_${config.version}`;

    // Check cache
    if (!options.forceReload && this.modelCache.has(cacheKey)) {
      const cached = this.modelCache.get(cacheKey)!;
      cached.lastUsedAt = new Date();
      cached.usageCount++;
      console.log(`Using cached model: ${cacheKey}`);
      return cached.model;
    }

    try {
      console.log(`Loading model: ${cacheKey} from ${config.url}`);

      let model: tf.GraphModel | tf.LayersModel;

      if (config.type === 'graph') {
        model = await tf.loadGraphModel(config.url, {
          onProgress: options.onProgress,
        });
      } else {
        model = await tf.loadLayersModel(config.url, {
          onProgress: options.onProgress,
        });
      }

      // Warmup the model
      if (options.warmup && config.inputShape) {
        await this.warmupModel(model, config.inputShape);
      }

      // Cache the model
      this.cacheModel(cacheKey, model, config);

      console.log(`Model loaded successfully: ${cacheKey}`);
      return model;
    } catch (error) {
      console.error(`Failed to load model ${cacheKey}:`, error);
      throw new Error(`Failed to load model: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Get a cached model
   */
  getCachedModel(name: string, version: string): CachedModel | null {
    const cacheKey = `${name}_${version}`;
    return this.modelCache.get(cacheKey) || null;
  }

  /**
   * Predict using a loaded model
   */
  async predict(
    model: tf.GraphModel | tf.LayersModel,
    input: tf.Tensor | tf.Tensor[],
    options: ModelPredictionOptions = {}
  ): Promise<tf.Tensor | tf.Tensor[]> {
    return tf.tidy(() => {
      if (options.verbose) {
        console.log('Input shape:', Array.isArray(input) ? input.map(t => t.shape) : input.shape);
      }

      const output = model.predict(input, {
        batchSize: options.batchSize,
      });

      if (options.verbose) {
        if (Array.isArray(output)) {
          console.log('Output shapes:', output.map(t => t.shape));
        } else {
          console.log('Output shape:', output.shape);
        }
      }

      return output;
    });
  }

  /**
   * Predict with preprocessing and postprocessing
   */
  async predictWithConfig(
    config: ModelConfig,
    input: any,
    options: ModelPredictionOptions = {}
  ): Promise<any> {
    const model = await this.loadModel(config);

    return tf.tidy(() => {
      // Preprocess input
      const inputTensor = config.preprocessor
        ? config.preprocessor(input)
        : this.defaultPreprocessor(input, config.inputShape);

      // Predict
      const outputTensor = model.predict(inputTensor, {
        batchSize: options.batchSize,
      }) as tf.Tensor;

      // Postprocess output
      const result = config.postprocessor
        ? config.postprocessor(outputTensor)
        : this.defaultPostprocessor(outputTensor);

      return result;
    });
  }

  /**
   * Warmup model with dummy input
   */
  private async warmupModel(
    model: tf.GraphModel | tf.LayersModel,
    inputShape: number[]
  ): Promise<void> {
    console.log('Warming up model...');
    
    return tf.tidy(() => {
      const dummyInput = tf.zeros(inputShape);
      model.predict(dummyInput);
    });
  }

  /**
   * Cache a loaded model
   */
  private cacheModel(
    key: string,
    model: tf.GraphModel | tf.LayersModel,
    config: ModelConfig
  ): void {
    // Check cache size and evict if necessary
    if (this.modelCache.size >= this.maxCacheSize) {
      this.evictLeastRecentlyUsed();
    }

    this.modelCache.set(key, {
      model,
      config,
      loadedAt: new Date(),
      lastUsedAt: new Date(),
      usageCount: 1,
    });
  }

  /**
   * Evict least recently used model from cache
   */
  private evictLeastRecentlyUsed(): void {
    let oldestKey: string | null = null;
    let oldestTime = Date.now();

    for (const [key, cached] of this.modelCache.entries()) {
      if (cached.lastUsedAt.getTime() < oldestTime) {
        oldestTime = cached.lastUsedAt.getTime();
        oldestKey = key;
      }
    }

    if (oldestKey) {
      const cached = this.modelCache.get(oldestKey)!;
      cached.model.dispose();
      this.modelCache.delete(oldestKey);
      console.log(`Evicted model from cache: ${oldestKey}`);
    }
  }

  /**
   * Default input preprocessor
   */
  private defaultPreprocessor(input: any, inputShape?: number[]): tf.Tensor {
    if (input instanceof tf.Tensor) {
      return input;
    }

    if (Array.isArray(input)) {
      return tf.tensor(input, inputShape);
    }

    throw new Error('Unsupported input type. Provide a Tensor or array.');
  }

  /**
   * Default output postprocessor
   */
  private defaultPostprocessor(output: tf.Tensor): any {
    return output.arraySync();
  }

  /**
   * Clear model cache
   */
  clearCache(): void {
    for (const cached of this.modelCache.values()) {
      cached.model.dispose();
    }
    this.modelCache.clear();
    console.log('Model cache cleared');
  }

  /**
   * Dispose a specific model
   */
  disposeModel(name: string, version: string): void {
    const cacheKey = `${name}_${version}`;
    const cached = this.modelCache.get(cacheKey);
    
    if (cached) {
      cached.model.dispose();
      this.modelCache.delete(cacheKey);
      console.log(`Disposed model: ${cacheKey}`);
    }
  }

  /**
   * Get memory usage information
   */
  getMemoryInfo(): {
    numTensors: number;
    numBytes: number;
    cachedModels: number;
  } {
    const memory = tf.memory();
    return {
      numTensors: memory.numTensors,
      numBytes: memory.numBytes,
      cachedModels: this.modelCache.size,
    };
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): Array<{
    name: string;
    version: string;
    loadedAt: Date;
    lastUsedAt: Date;
    usageCount: number;
  }> {
    return Array.from(this.modelCache.entries()).map(([key, cached]) => ({
      name: cached.config.name,
      version: cached.config.version,
      loadedAt: cached.loadedAt,
      lastUsedAt: cached.lastUsedAt,
      usageCount: cached.usageCount,
    }));
  }

  /**
   * Set maximum cache size
   */
  setMaxCacheSize(size: number): void {
    this.maxCacheSize = size;
    
    // Evict models if current size exceeds new max
    while (this.modelCache.size > this.maxCacheSize) {
      this.evictLeastRecentlyUsed();
    }
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

export const modelLoader = new TensorFlowModelLoader();

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Create a simple sequential model
 */
export function createSequentialModel(config: {
  inputShape: number[];
  layers: Array<{
    type: 'dense' | 'dropout' | 'flatten';
    units?: number;
    activation?: string;
    rate?: number;
  }>;
  outputUnits: number;
  outputActivation?: string;
}): tf.Sequential {
  const model = tf.sequential();

  // Add layers
  config.layers.forEach((layerConfig, index) => {
    if (layerConfig.type === 'dense') {
      model.add(
        tf.layers.dense({
          units: layerConfig.units!,
          activation: layerConfig.activation as any,
          inputShape: index === 0 ? config.inputShape : undefined,
        })
      );
    } else if (layerConfig.type === 'dropout') {
      model.add(
        tf.layers.dropout({
          rate: layerConfig.rate!,
        })
      );
    } else if (layerConfig.type === 'flatten') {
      model.add(
        tf.layers.flatten({
          inputShape: index === 0 ? config.inputShape : undefined,
        })
      );
    }
  });

  // Add output layer
  model.add(
    tf.layers.dense({
      units: config.outputUnits,
      activation: config.outputActivation as any,
    })
  );

  return model;
}

/**
 * Normalize data for model input
 */
export function normalizeData(
  data: number[],
  min?: number,
  max?: number
): { normalized: number[]; min: number; max: number } {
  const dataMin = min ?? Math.min(...data);
  const dataMax = max ?? Math.max(...data);
  const range = dataMax - dataMin;

  const normalized = data.map(value => {
    if (range === 0) return 0;
    return (value - dataMin) / range;
  });

  return { normalized, min: dataMin, max: dataMax };
}

/**
 * Denormalize data from model output
 */
export function denormalizeData(
  normalizedData: number[],
  min: number,
  max: number
): number[] {
  const range = max - min;
  return normalizedData.map(value => value * range + min);
}

/**
 * Convert image to tensor
 */
export async function imageToTensor(
  imageElement: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement,
  targetSize: [number, number] = [224, 224]
): Promise<tf.Tensor3D> {
  return tf.tidy(() => {
    const tensor = tf.browser.fromPixels(imageElement);
    const resized = tf.image.resizeBilinear(tensor, targetSize);
    const normalized = resized.div(255.0);
    return normalized as tf.Tensor3D;
  });
}

/**
 * Batch predictions for large datasets
 */
export async function batchPredict(
  model: tf.GraphModel | tf.LayersModel,
  inputs: tf.Tensor[],
  batchSize: number = 32
): Promise<tf.Tensor[]> {
  const results: tf.Tensor[] = [];

  for (let i = 0; i < inputs.length; i += batchSize) {
    const batch = inputs.slice(i, i + batchSize);
    const batchTensor = tf.stack(batch);
    const predictions = model.predict(batchTensor) as tf.Tensor;
    const split = tf.split(predictions, batch.length);
    results.push(...split);
    
    // Clean up
    batchTensor.dispose();
    predictions.dispose();
  }

  return results;
}

/**
 * Calculate model accuracy
 */
export function calculateAccuracy(
  predictions: number[],
  labels: number[]
): number {
  if (predictions.length !== labels.length) {
    throw new Error('Predictions and labels must have the same length');
  }

  let correct = 0;
  for (let i = 0; i < predictions.length; i++) {
    if (Math.round(predictions[i]) === labels[i]) {
      correct++;
    }
  }

  return correct / predictions.length;
}

/**
 * Save model to IndexedDB
 */
export async function saveModelToIndexedDB(
  model: tf.LayersModel,
  name: string
): Promise<void> {
  await model.save(`indexeddb://${name}`);
  console.log(`Model saved to IndexedDB: ${name}`);
}

/**
 * Load model from IndexedDB
 */
export async function loadModelFromIndexedDB(
  name: string
): Promise<tf.LayersModel> {
  const model = await tf.loadLayersModel(`indexeddb://${name}`);
  console.log(`Model loaded from IndexedDB: ${name}`);
  return model;
}

export default modelLoader;
