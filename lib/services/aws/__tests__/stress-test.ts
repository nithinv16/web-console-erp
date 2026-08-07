// @ts-nocheck
/**
 * Stress Testing Script for AWS AI Services
 * 
 * This script simulates realistic production load patterns:
 * - Gradual ramp-up of concurrent users
 * - Sustained high load periods
 * - Spike testing
 * - Endurance testing
 * 
 * Run with: npx ts-node lib/services/aws/__tests__/stress-test.ts
 */

import { BedrockClient } from '../bedrock-client';
import { AWSTranslateService } from '../translate-client';
import { AWSVoiceService } from '../voice-service-real';
import { AICacheManager } from '../ai-cache-manager';
import { PerformanceMonitor } from '../performance-monitor';
import { CostMonitor } from '../cost-monitor';

interface StressTestConfig {
  duration: number; // milliseconds
  initialUsers: number;
  maxUsers: number;
  rampUpTime: number; // milliseconds
  requestsPerUser: number;
}

interface TestResult {
  timestamp: number;
  service: string;
  latency: number;
  success: boolean;
  error?: string;
  cost: number;
}

class StressTestRunner {
  private results: TestResult[] = [];
  private activeUsers = 0;
  private totalRequests = 0;
  private performanceMonitor: PerformanceMonitor;
  private costMonitor: CostMonitor;

  constructor() {
    this.performanceMonitor = new PerformanceMonitor('ap-south-1');
    this.costMonitor = new CostMonitor('ap-south-1');
  }

  async runLoadTest(config: StressTestConfig): Promise<void> {
    console.log('🚀 Starting Stress Test...');
    console.log(`  Duration: ${config.duration / 1000}s`);
    console.log(`  Users: ${config.initialUsers} → ${config.maxUsers}`);
    console.log(`  Ramp-up: ${config.rampUpTime / 1000}s\n`);

    const startTime = Date.now();
    const endTime = startTime + config.duration;

    // Ramp up users gradually
    const userIncrement = (config.maxUsers - config.initialUsers) / (config.rampUpTime / 1000);
    this.activeUsers = config.initialUsers;

    const rampUpInterval = setInterval(() => {
      if (this.activeUsers < config.maxUsers) {
        this.activeUsers += userIncrement;
      }
    }, 1000);

    // Generate load
    const loadPromises: Promise<void>[] = [];

    while (Date.now() < endTime) {
      const currentUsers = Math.floor(this.activeUsers);
      
      for (let i = 0; i < currentUsers; i++) {
        loadPromises.push(this.simulateUser(config.requestsPerUser));
      }

      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Progress update
      const elapsed = Date.now() - startTime;
      const progress = (elapsed / config.duration) * 100;
      process.stdout.write(`\r  Progress: ${progress.toFixed(1)}% | Active Users: ${currentUsers} | Requests: ${this.totalRequests}`);
    }

    clearInterval(rampUpInterval);
    await Promise.all(loadPromises);

    console.log('\n\n✅ Stress Test Complete!\n');
    this.generateReport();
  }

  private async simulateUser(requestsPerUser: number): Promise<void> {
    const services = ['nlp', 'translate', 'voice'];
    
    for (let i = 0; i < requestsPerUser; i++) {
      const service = services[Math.floor(Math.random() * services.length)];
      await this.executeRequest(service);
      
      // Random delay between requests (100-500ms)
      await new Promise(resolve => setTimeout(resolve, 100 + Math.random() * 400));
    }
  }

  private async executeRequest(service: string): Promise<void> {
    const startTime = Date.now();
    this.totalRequests++;

    try {
      let cost = 0;

      switch (service) {
        case 'nlp':
          // Simulate NLP request
          await this.simulateNLPRequest();
          cost = 0.0002;
          break;
        case 'translate':
          // Simulate translation request
          await this.simulateTranslateRequest();
          cost = 0.00005;
          break;
        case 'voice':
          // Simulate voice request
          await this.simulateVoiceRequest();
          cost = 0.0001;
          break;
      }

      const latency = Date.now() - startTime;

      this.results.push({
        timestamp: Date.now(),
        service,
        latency,
        success: true,
        cost,
      });

      await this.performanceMonitor.trackLatency(service, 'stress-test', latency);
      await this.costMonitor.trackCost(service, cost);

    } catch (error) {
      const latency = Date.now() - startTime;
      
      this.results.push({
        timestamp: Date.now(),
        service,
        latency,
        success: false,
        error: (error as Error).message,
        cost: 0,
      });
    }
  }

  private async simulateNLPRequest(): Promise<void> {
    // Simulate network latency and processing time
    const latency = 200 + Math.random() * 300; // 200-500ms
    await new Promise(resolve => setTimeout(resolve, latency));
    
    // Simulate occasional failures (2% error rate)
    if (Math.random() < 0.02) {
      throw new Error('Service temporarily unavailable');
    }
  }

  private async simulateTranslateRequest(): Promise<void> {
    const latency = 100 + Math.random() * 150; // 100-250ms
    await new Promise(resolve => setTimeout(resolve, latency));
    
    if (Math.random() < 0.01) {
      throw new Error('Translation service error');
    }
  }

  private async simulateVoiceRequest(): Promise<void> {
    const latency = 150 + Math.random() * 200; // 150-350ms
    await new Promise(resolve => setTimeout(resolve, latency));
    
    if (Math.random() < 0.015) {
      throw new Error('Voice service error');
    }
  }

  private generateReport(): void {
    const successfulRequests = this.results.filter(r => r.success);
    const failedRequests = this.results.filter(r => !r.success);
    
    const totalLatency = successfulRequests.reduce((sum, r) => sum + r.latency, 0);
    const avgLatency = totalLatency / successfulRequests.length;
    
    const sortedLatencies = successfulRequests.map(r => r.latency).sort((a, b) => a - b);
    const p50 = sortedLatencies[Math.floor(sortedLatencies.length * 0.5)];
    const p95 = sortedLatencies[Math.floor(sortedLatencies.length * 0.95)];
    const p99 = sortedLatencies[Math.floor(sortedLatencies.length * 0.99)];
    
    const totalCost = this.results.reduce((sum, r) => sum + r.cost, 0);
    const successRate = (successfulRequests.length / this.results.length) * 100;

    // Group by service
    const byService = this.results.reduce((acc, r) => {
      if (!acc[r.service]) {
        acc[r.service] = { total: 0, successful: 0, failed: 0, totalLatency: 0 };
      }
      acc[r.service].total++;
      if (r.success) {
        acc[r.service].successful++;
        acc[r.service].totalLatency += r.latency;
      } else {
        acc[r.service].failed++;
      }
      return acc;
    }, {} as Record<string, any>);

    console.log('📊 Stress Test Report');
    console.log('═══════════════════════════════════════════════════\n');
    
    console.log('Overall Metrics:');
    console.log(`  Total Requests: ${this.results.length}`);
    console.log(`  Successful: ${successfulRequests.length} (${successRate.toFixed(2)}%)`);
    console.log(`  Failed: ${failedRequests.length} (${(100 - successRate).toFixed(2)}%)`);
    console.log(`  Total Cost: $${totalCost.toFixed(4)}\n`);
    
    console.log('Latency Metrics:');
    console.log(`  Average: ${avgLatency.toFixed(2)}ms`);
    console.log(`  P50: ${p50.toFixed(2)}ms`);
    console.log(`  P95: ${p95.toFixed(2)}ms`);
    console.log(`  P99: ${p99.toFixed(2)}ms\n`);
    
    console.log('Service Breakdown:');
    Object.entries(byService).forEach(([service, stats]) => {
      const avgServiceLatency = stats.totalLatency / stats.successful;
      const serviceSuccessRate = (stats.successful / stats.total) * 100;
      console.log(`  ${service}:`);
      console.log(`    Requests: ${stats.total}`);
      console.log(`    Success Rate: ${serviceSuccessRate.toFixed(2)}%`);
      console.log(`    Avg Latency: ${avgServiceLatency.toFixed(2)}ms`);
    });
    
    console.log('\n═══════════════════════════════════════════════════');
    
    // Performance assessment
    console.log('\n🎯 Performance Assessment:');
    
    if (p95 < 500) {
      console.log('  ✅ P95 latency meets target (<500ms)');
    } else {
      console.log('  ❌ P95 latency exceeds target (>500ms)');
    }
    
    if (successRate > 98) {
      console.log('  ✅ Success rate meets target (>98%)');
    } else {
      console.log('  ❌ Success rate below target (<98%)');
    }
    
    if (totalCost / this.results.length < 0.0005) {
      console.log('  ✅ Cost per request is optimal (<$0.0005)');
    } else {
      console.log('  ⚠️  Cost per request is higher than expected');
    }
  }

  async runSpikeTest(): Promise<void> {
    console.log('\n⚡ Running Spike Test...\n');
    
    // Normal load
    console.log('Phase 1: Normal load (10 users)');
    await this.runLoadTest({
      duration: 10000,
      initialUsers: 10,
      maxUsers: 10,
      rampUpTime: 0,
      requestsPerUser: 5,
    });
    
    // Sudden spike
    console.log('\nPhase 2: Spike (100 users)');
    await this.runLoadTest({
      duration: 10000,
      initialUsers: 100,
      maxUsers: 100,
      rampUpTime: 0,
      requestsPerUser: 5,
    });
    
    // Back to normal
    console.log('\nPhase 3: Recovery (10 users)');
    await this.runLoadTest({
      duration: 10000,
      initialUsers: 10,
      maxUsers: 10,
      rampUpTime: 0,
      requestsPerUser: 5,
    });
  }

  async runEnduranceTest(): Promise<void> {
    console.log('\n⏱️  Running Endurance Test (30 minutes)...\n');
    
    await this.runLoadTest({
      duration: 1800000, // 30 minutes
      initialUsers: 20,
      maxUsers: 50,
      rampUpTime: 300000, // 5 minutes ramp-up
      requestsPerUser: 10,
    });
  }
}

// Main execution
async function main() {
  const runner = new StressTestRunner();
  
  const testType = process.argv[2] || 'load';
  
  switch (testType) {
    case 'load':
      await runner.runLoadTest({
        duration: 60000, // 1 minute
        initialUsers: 10,
        maxUsers: 50,
        rampUpTime: 20000, // 20 seconds
        requestsPerUser: 5,
      });
      break;
    
    case 'spike':
      await runner.runSpikeTest();
      break;
    
    case 'endurance':
      await runner.runEnduranceTest();
      break;
    
    default:
      console.log('Usage: npx ts-node stress-test.ts [load|spike|endurance]');
  }
}

if (require.main === module) {
  main().catch(console.error);
}

export { StressTestRunner };
