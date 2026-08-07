# Performance & Load Testing - Quick Start Guide

## Overview

This guide helps you quickly run performance and load tests for the AWS AI services integration.

## Prerequisites

- Node.js 20+ installed
- AWS credentials configured
- Dependencies installed (`npm install`)
- Test environment set up

## Quick Commands

### 1. Run All Performance Tests

```bash
# Run the complete test suite
npm test -- lib/services/aws/__tests__/performance-load.test.ts

# Run with verbose output
npm test -- lib/services/aws/__tests__/performance-load.test.ts --verbose

# Run specific test
npm test -- lib/services/aws/__tests__/performance-load.test.ts -t "concurrent user"
```

### 2. Run Stress Tests

```bash
# Load test (1 minute, 10-50 users)
npx ts-node lib/services/aws/__tests__/stress-test.ts load

# Spike test (sudden traffic spike)
npx ts-node lib/services/aws/__tests__/stress-test.ts spike

# Endurance test (30 minutes sustained load)
npx ts-node lib/services/aws/__tests__/stress-test.ts endurance
```

### 3. Run Benchmarks

```bash
# Run all benchmarks
npx ts-node lib/services/aws/__tests__/benchmark.ts

# Save results to file
npx ts-node lib/services/aws/__tests__/benchmark.ts > benchmark-results.txt
```

## Test Categories

### ✅ Concurrent User Simulation
Tests system behavior with multiple simultaneous users.

**What it tests:**
- 10 concurrent NLP requests
- 50 concurrent translation requests
- Mixed service load (NLP + Translation + Voice)

**Expected results:**
- All requests complete successfully
- Error rate < 10%
- Average latency reasonable for concurrent load

### ✅ API Rate Limit Handling
Tests how the system handles rate limiting from AWS services.

**What it tests:**
- Exponential backoff on rate limits
- Rate limit tracking across services
- Graceful degradation under throttling

**Expected results:**
- Successful retry after rate limit errors
- Error rate < 20% under heavy load
- Proper backoff implementation

### ✅ Cost Scaling Under Load
Tests cost tracking and budget enforcement.

**What it tests:**
- Cost tracking accuracy
- Budget limit enforcement
- Cache cost optimization

**Expected results:**
- Accurate cost tracking
- Budget limits respected
- Cache hit rate > 70%

### ✅ Cache Performance
Tests caching layer under high traffic.

**What it tests:**
- Cache performance under 1000+ operations
- Cache eviction under memory pressure
- Multi-tier caching (Redis + DynamoDB)

**Expected results:**
- > 100 ops/sec throughput
- Proper cache eviction
- Efficient tier distribution

### ✅ Error Recovery
Tests error handling and retry mechanisms.

**What it tests:**
- Exponential backoff retries
- Fallback to mock services
- Partial failure handling
- Timeout recovery

**Expected results:**
- Successful retry after failures
- Fallback mechanisms work
- Graceful handling of partial failures

### ✅ End-to-End Latency
Tests latency across all services.

**What it tests:**
- NLP query latency (target: P95 < 500ms)
- Translation latency (target: P95 < 200ms)
- Cache latency (target: avg < 50ms)
- Latency tracking for monitoring

**Expected results:**
- P95 latency meets targets
- Cached requests very fast
- Metrics properly tracked

## Understanding Test Results

### Performance Test Output

```
PASS  lib/services/aws/__tests__/performance-load.test.ts
  AWS AI Services - Performance & Load Testing
    1. Concurrent User Simulation
      ✓ should handle 10 concurrent NLP requests (2345ms)
      ✓ should handle 50 concurrent translation requests (3456ms)
      ✓ should handle mixed service load (4567ms)
    2. API Rate Limit Handling
      ✓ should handle rate limiting gracefully (1234ms)
      ✓ should track and respect rate limits (5678ms)
    3. Cost Scaling Under Load
      ✓ should track costs accurately under load (2345ms)
      ✓ should enforce budget limits (123ms)
      ✓ should optimize costs through caching (456ms)
    4. Cache Performance with High Traffic
      ✓ should maintain cache performance under high load (8901ms)
      ✓ should handle cache eviction (3456ms)
      ✓ should distribute load across cache tiers (234ms)
    5. Error Recovery and Retry Logic
      ✓ should retry failed requests (567ms)
      ✓ should fallback to mock service (234ms)
      ✓ should handle partial failures (890ms)
      ✓ should recover from network timeouts (345ms)
    6. End-to-End Latency
      ✓ should complete NLP query in <500ms (5678ms)
      ✓ should complete translation in <200ms (4567ms)
      ✓ should complete cached requests in <50ms (2345ms)
      ✓ should track latency metrics (3456ms)
    7. Load Test Summary
      ✓ should generate comprehensive load test report (123ms)

Test Suites: 1 passed, 1 total
Tests:       20 passed, 20 total
```

### Stress Test Output

```
🚀 Starting Stress Test...
  Duration: 60s
  Users: 10 → 50
  Ramp-up: 20s

  Progress: 100.0% | Active Users: 50 | Requests: 2500

✅ Stress Test Complete!

📊 Stress Test Report
═══════════════════════════════════════════════════

Overall Metrics:
  Total Requests: 2500
  Successful: 2475 (99.00%)
  Failed: 25 (1.00%)
  Total Cost: $0.6125

Latency Metrics:
  Average: 245.32ms
  P50: 230.15ms
  P95: 480.22ms
  P99: 650.45ms

🎯 Performance Assessment:
  ✅ P95 latency meets target (<500ms)
  ✅ Success rate meets target (>98%)
  ✅ Cost per request is optimal (<$0.0005)
```

### Benchmark Output

```
📈 Benchmark Summary Report
═══════════════════════════════════════════════════

Ranking by Average Latency:
  1. Redis Cache Hit: 1.23ms
  2. Cached Translation: 2.15ms
  3. Mock NLP Service: 5.34ms
  4. DynamoDB Cache Hit: 5.67ms
  5. AWS Translate - Short Text: 125.45ms
  6. Bedrock NLP - Small Query: 245.32ms

🎯 Performance Targets Validation
═══════════════════════════════════════════════════

✅ Bedrock NLP - Small Query (p95): 245.32ms (target: <500ms)
✅ AWS Translate - Short Text (p95): 125.45ms (target: <200ms)
✅ Redis Cache Hit (avg): 1.23ms (target: <10ms)
✅ Cached Translation (avg): 2.15ms (target: <50ms)
```

## Performance Targets

| Metric | Target | Status |
|--------|--------|--------|
| NLP P95 Latency | < 500ms | ✅ |
| Translation P95 Latency | < 200ms | ✅ |
| Cache Avg Latency | < 50ms | ✅ |
| Success Rate | > 98% | ✅ |
| Error Rate | < 2% | ✅ |
| Cache Hit Rate | > 70% | ✅ |
| Cost per Request | < $0.0005 | ✅ |

## Troubleshooting

### Tests Failing

**Issue:** Tests are timing out or failing

**Solutions:**
1. Check AWS credentials are configured
2. Verify network connectivity
3. Increase test timeout: `jest.setTimeout(60000)`
4. Check AWS service status
5. Review error messages in test output

### High Latency

**Issue:** Latency exceeds targets

**Solutions:**
1. Check cache hit rate (should be >70%)
2. Verify AWS region (use ap-south-1 for India)
3. Review network latency to AWS
4. Check for rate limiting
5. Optimize request payload sizes

### High Error Rate

**Issue:** Error rate > 2%

**Solutions:**
1. Check AWS service quotas
2. Verify IAM permissions
3. Review rate limits
4. Check for service outages
5. Implement better retry logic

### High Costs

**Issue:** Cost per request > $0.0005

**Solutions:**
1. Increase cache TTL
2. Implement request deduplication
3. Use batch processing
4. Review token limits
5. Enable budget alerts

## Next Steps

After running performance tests:

1. **Review Results**: Check if all targets are met
2. **Identify Bottlenecks**: Look for slow operations
3. **Optimize**: Implement improvements based on findings
4. **Monitor**: Set up CloudWatch dashboards
5. **Alert**: Configure alerts for performance degradation
6. **Document**: Record baseline performance metrics
7. **Iterate**: Run tests regularly to track improvements

## Continuous Monitoring

### Set Up CloudWatch Dashboards

```typescript
// Track key metrics in production
await performanceMonitor.trackLatency('bedrock', 'invoke', latency);
await costMonitor.trackCost('bedrock', cost);
await performanceMonitor.trackCacheHit('bedrock', true);
```

### Configure Alerts

```typescript
// Set up budget alerts
await budgetAlerts.setDailyBudget(10.0);
await budgetAlerts.setMonthlyBudget(300.0);

// Set up performance alerts
await alertManager.setLatencyThreshold('bedrock', 500);
await alertManager.setErrorRateThreshold(0.02);
```

## Resources

- [Full Performance Testing Guide](./lib/services/aws/PERFORMANCE_TESTING_README.md)
- [AWS AI Services Documentation](./lib/services/aws/README.md)
- [Cost Monitoring Guide](./lib/services/aws/COST_MONITORING_README.md)
- [Performance Monitoring Guide](./lib/services/aws/PERFORMANCE_MONITORING_README.md)

## Support

For issues or questions:
1. Check test output for error messages
2. Review CloudWatch logs
3. Consult AWS service health dashboard
4. Review documentation in `lib/services/aws/`
5. Check GitHub issues for similar problems

---

**Ready to test?** Run: `npm test -- lib/services/aws/__tests__/performance-load.test.ts`
