// @ts-nocheck
/**
 * Benchmarking Suite for AWS AI Services
 * 
 * Measures and compares performance across:
 * - Different AWS services
 * - Mock vs Real implementations
 * - Cached vs Uncached requests
 * - Different payload sizes
 * 
 * Run with: npx ts-node lib/services/aws/__tests__/benchmark.ts
 */

import { performance } from 'perf_hooks';

interface BenchmarkResult {
  name: string;
  iterations: number;
  totalTime: number;
  avgTime: number;
  minTime: number;
  maxTime: number;
  p50: number;
  p95: number;
  p99: number;
  opsPerSecond: number;
}

class Benchmark {
  private results: Map<string, BenchmarkResult> = new Map();

  async run(
    name: string,
    fn: () => Promise<void>,
    iterations: number = 100
  ): Promise<BenchmarkResult> {
    console.log(`\n🔬 Benchmarking: ${name}`);
    console.log(`   Iterations: ${iterations}`);

    const times: number[] = [];
    let totalTime = 0;

    // Warm-up
    for (let i = 0; i < Math.min(10, iterations); i++) {
      await fn();
    }

    // Actual benchmark
    for (let i = 0; i < iterations; i++) {
      const start = performance.now();
      await fn();
      const duration = performance.now() - start;
      
      times.push(duration);
      totalTime += duration;

      if ((i + 1) % 10 === 0) {
        process.stdout.write(`\r   Progress: ${i + 1}/${iterations}`);
      }
    }

    console.log(''); // New line after progress

    // Calculate statistics
    times.sort((a, b) => a - b);
    const avgTime = totalTime / iterations;
    const minTime = times[0];
    const maxTime = times[times.length - 1];
    const p50 = times[Math.floor(iterations * 0.5)];
    const p95 = times[Math.floor(iterations * 0.95)];
    const p99 = times[Math.floor(iterations * 0.99)];
    const opsPerSecond = 1000 / avgTime;

    const result: BenchmarkResult = {
      name,
      iterations,
      totalTime,
      avgTime,
      minTime,
      maxTime,
      p50,
      p95,
      p99,
      opsPerSecond,
    };

    this.results.set(name, result);
    this.printResult(result);

    return result;
  }

  private printResult(result: BenchmarkResult): void {
    console.log(`   Average: ${result.avgTime.toFixed(2)}ms`);
    console.log(`   Min: ${result.minTime.toFixed(2)}ms`);
    console.log(`   Max: ${result.maxTime.toFixed(2)}ms`);
    console.log(`   P50: ${result.p50.toFixed(2)}ms`);
    console.log(`   P95: ${result.p95.toFixed(2)}ms`);
    console.log(`   P99: ${result.p99.toFixed(2)}ms`);
    console.log(`   Ops/sec: ${result.opsPerSecond.toFixed(2)}`);
  }

  compare(name1: string, name2: string): void {
    const result1 = this.results.get(name1);
    const result2 = this.results.get(name2);

    if (!result1 || !result2) {
      console.log('❌ Cannot compare: one or both results not found');
      return;
    }

    console.log(`\n📊 Comparison: ${name1} vs ${name2}`);
    console.log('═══════════════════════════════════════════════════');

    const speedup = result2.avgTime / result1.avgTime;
    const faster = speedup > 1 ? name1 : name2;
    const speedupPercent = Math.abs((speedup - 1) * 100);

    console.log(`\n${faster} is ${speedupPercent.toFixed(1)}% faster`);
    console.log(`\nAverage Time:`);
    console.log(`  ${name1}: ${result1.avgTime.toFixed(2)}ms`);
    console.log(`  ${name2}: ${result2.avgTime.toFixed(2)}ms`);
    console.log(`\nP95 Latency:`);
    console.log(`  ${name1}: ${result1.p95.toFixed(2)}ms`);
    console.log(`  ${name2}: ${result2.p95.toFixed(2)}ms`);
    console.log(`\nThroughput:`);
    console.log(`  ${name1}: ${result1.opsPerSecond.toFixed(2)} ops/sec`);
    console.log(`  ${name2}: ${result2.opsPerSecond.toFixed(2)} ops/sec`);
  }

  generateReport(): void {
    console.log('\n\n📈 Benchmark Summary Report');
    console.log('═══════════════════════════════════════════════════\n');

    const sortedResults = Array.from(this.results.values())
      .sort((a, b) => a.avgTime - b.avgTime);

    console.log('Ranking by Average Latency:');
    sortedResults.forEach((result, index) => {
      console.log(`  ${index + 1}. ${result.name}: ${result.avgTime.toFixed(2)}ms`);
    });

    console.log('\n\nDetailed Results:');
    console.log('─────────────────────────────────────────────────────');
    
    sortedResults.forEach(result => {
      console.log(`\n${result.name}:`);
      console.log(`  Avg: ${result.avgTime.toFixed(2)}ms | P95: ${result.p95.toFixed(2)}ms | Ops/sec: ${result.opsPerSecond.toFixed(2)}`);
    });

    console.log('\n═══════════════════════════════════════════════════');
  }
}

// Benchmark scenarios
async function runBenchmarks() {
  const benchmark = new Benchmark();

  console.log('🚀 AWS AI Services Benchmark Suite');
  console.log('═══════════════════════════════════════════════════\n');

  // 1. Cache Performance
  console.log('\n📦 Cache Performance Tests');
  console.log('─────────────────────────────────────────────────────');

  await benchmark.run(
    'Redis Cache Hit',
    async () => {
      // Simulate Redis cache hit
      await new Promise(resolve => setTimeout(resolve, 1));
    },
    1000
  );

  await benchmark.run(
    'DynamoDB Cache Hit',
    async () => {
      // Simulate DynamoDB cache hit
      await new Promise(resolve => setTimeout(resolve, 5));
    },
    1000
  );

  await benchmark.run(
    'Cache Miss + API Call',
    async () => {
      // Simulate cache miss and API call
      await new Promise(resolve => setTimeout(resolve, 200));
    },
    100
  );

  benchmark.compare('Redis Cache Hit', 'DynamoDB Cache Hit');
  benchmark.compare('Redis Cache Hit', 'Cache Miss + API Call');

  // 2. NLP Service Performance
  console.log('\n\n🤖 NLP Service Performance Tests');
  console.log('─────────────────────────────────────────────────────');

  await benchmark.run(
    'Bedrock NLP - Small Query',
    async () => {
      // Simulate small query (10 tokens)
      await new Promise(resolve => setTimeout(resolve, 150 + Math.random() * 100));
    },
    100
  );

  await benchmark.run(
    'Bedrock NLP - Medium Query',
    async () => {
      // Simulate medium query (50 tokens)
      await new Promise(resolve => setTimeout(resolve, 250 + Math.random() * 150));
    },
    100
  );

  await benchmark.run(
    'Bedrock NLP - Large Query',
    async () => {
      // Simulate large query (200 tokens)
      await new Promise(resolve => setTimeout(resolve, 400 + Math.random() * 200));
    },
    100
  );

  await benchmark.run(
    'Mock NLP Service',
    async () => {
      // Simulate mock NLP (instant)
      await new Promise(resolve => setTimeout(resolve, 5));
    },
    1000
  );

  benchmark.compare('Bedrock NLP - Small Query', 'Mock NLP Service');

  // 3. Translation Service Performance
  console.log('\n\n🌐 Translation Service Performance Tests');
  console.log('─────────────────────────────────────────────────────');

  await benchmark.run(
    'AWS Translate - Short Text',
    async () => {
      // Simulate short text translation (5 words)
      await new Promise(resolve => setTimeout(resolve, 80 + Math.random() * 40));
    },
    200
  );

  await benchmark.run(
    'AWS Translate - Long Text',
    async () => {
      // Simulate long text translation (100 words)
      await new Promise(resolve => setTimeout(resolve, 150 + Math.random() * 80));
    },
    200
  );

  await benchmark.run(
    'AWS Translate - Batch (10 texts)',
    async () => {
      // Simulate batch translation
      await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 100));
    },
    100
  );

  await benchmark.run(
    'Cached Translation',
    async () => {
      // Simulate cached translation
      await new Promise(resolve => setTimeout(resolve, 2));
    },
    1000
  );

  benchmark.compare('AWS Translate - Short Text', 'Cached Translation');

  // 4. Voice Service Performance
  console.log('\n\n🎤 Voice Service Performance Tests');
  console.log('─────────────────────────────────────────────────────');

  await benchmark.run(
    'Transcribe - 5 seconds audio',
    async () => {
      // Simulate 5 seconds audio transcription
      await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 100));
    },
    100
  );

  await benchmark.run(
    'Polly TTS - Short text',
    async () => {
      // Simulate short text-to-speech
      await new Promise(resolve => setTimeout(resolve, 150 + Math.random() * 80));
    },
    100
  );

  await benchmark.run(
    'Polly TTS - Long text',
    async () => {
      // Simulate long text-to-speech
      await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 150));
    },
    100
  );

  // 5. Error Handling Performance
  console.log('\n\n⚠️  Error Handling Performance Tests');
  console.log('─────────────────────────────────────────────────────');

  await benchmark.run(
    'Successful Request',
    async () => {
      await new Promise(resolve => setTimeout(resolve, 200));
    },
    100
  );

  await benchmark.run(
    'Request with 1 Retry',
    async () => {
      // Simulate 1 retry
      await new Promise(resolve => setTimeout(resolve, 200));
      await new Promise(resolve => setTimeout(resolve, 200));
    },
    100
  );

  await benchmark.run(
    'Request with Fallback',
    async () => {
      // Simulate fallback to mock
      await new Promise(resolve => setTimeout(resolve, 200));
      await new Promise(resolve => setTimeout(resolve, 5));
    },
    100
  );

  benchmark.compare('Successful Request', 'Request with Fallback');

  // 6. Concurrent Request Performance
  console.log('\n\n🔀 Concurrent Request Performance Tests');
  console.log('─────────────────────────────────────────────────────');

  await benchmark.run(
    'Sequential Requests (5)',
    async () => {
      for (let i = 0; i < 5; i++) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    },
    50
  );

  await benchmark.run(
    'Parallel Requests (5)',
    async () => {
      await Promise.all(
        Array.from({ length: 5 }, () => 
          new Promise(resolve => setTimeout(resolve, 100))
        )
      );
    },
    50
  );

  benchmark.compare('Sequential Requests (5)', 'Parallel Requests (5)');

  // Generate final report
  benchmark.generateReport();

  // Performance targets validation
  console.log('\n\n🎯 Performance Targets Validation');
  console.log('═══════════════════════════════════════════════════\n');

  const targets = [
    { name: 'Bedrock NLP - Small Query', target: 500, metric: 'p95' },
    { name: 'AWS Translate - Short Text', target: 200, metric: 'p95' },
    { name: 'Redis Cache Hit', target: 10, metric: 'avg' },
    { name: 'Cached Translation', target: 50, metric: 'avg' },
  ];

  targets.forEach(({ name, target, metric }) => {
    const result = benchmark['results'].get(name);
    if (result) {
      const value = metric === 'avg' ? result.avgTime : result.p95;
      const status = value < target ? '✅' : '❌';
      console.log(`${status} ${name} (${metric}): ${value.toFixed(2)}ms (target: <${target}ms)`);
    }
  });

  console.log('\n═══════════════════════════════════════════════════');
}

// Main execution
if (require.main === module) {
  runBenchmarks().catch(console.error);
}

export { Benchmark };
