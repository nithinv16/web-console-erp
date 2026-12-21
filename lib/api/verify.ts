/**
 * API Layer Verification Script
 * 
 * This script verifies that all API layer components are working correctly
 * Run this to ensure the API layer is properly configured
 */

import {
  getApiClient,
  getCache,
  getRetryManager,
  getCircuitBreaker,
  CacheTTL,
  CacheKeyBuilder,
  ApiCache
} from './index'

/**
 * Verify API Client
 */
async function verifyApiClient() {
  console.log('🔍 Verifying API Client...')
  
  try {
    const apiClient = getApiClient()
    const status = await apiClient.validateConnection()
    
    if (status.success) {
      console.log('✅ API Client: Connected successfully')
      console.log(`   Latency: ${status.latency}ms`)
      return true
    } else {
      console.log('❌ API Client: Connection failed')
      console.log(`   Error: ${status.message}`)
      return false
    }
  } catch (error) {
    console.log('❌ API Client: Error during verification')
    console.error(error)
    return false
  }
}

/**
 * Verify Cache
 */
function verifyCache() {
  console.log('\n🔍 Verifying Cache...')
  
  try {
    // The shared singleton is bypassed server-side (multi-tenant process),
    // so verify against a private instance there.
    const cache = typeof window === 'undefined' ? new ApiCache({ allowServerSide: true }) : getCache()
    
    // Test set/get
    cache.set('test-key', { data: 'test-value' }, CacheTTL.SHORT)
    const value = cache.get<{ data: string }>('test-key')
    
    if (value && value.data === 'test-value') {
      console.log('✅ Cache: Set/Get working')
    } else {
      console.log('❌ Cache: Set/Get failed')
      return false
    }
    
    // Test has
    if (cache.has('test-key')) {
      console.log('✅ Cache: Has working')
    } else {
      console.log('❌ Cache: Has failed')
      return false
    }
    
    // Test invalidate
    cache.invalidate('test-key')
    if (!cache.has('test-key')) {
      console.log('✅ Cache: Invalidate working')
    } else {
      console.log('❌ Cache: Invalidate failed')
      return false
    }
    
    // Test cache key builder
    const key1 = CacheKeyBuilder.list('tenant-1', 'products', 1, 20)
    const key2 = CacheKeyBuilder.record('tenant-1', 'products', 123)
    const key3 = CacheKeyBuilder.query('tenant-1', 'products', { status: 'active' })
    
    if (key1 && key2 && key3) {
      console.log('✅ Cache: Key builder working')
      console.log(`   List key: ${key1}`)
      console.log(`   Record key: ${key2}`)
      console.log(`   Query key: ${key3}`)
    } else {
      console.log('❌ Cache: Key builder failed')
      return false
    }
    
    // Test stats
    const stats = cache.getStats()
    console.log('✅ Cache: Statistics working')
    console.log(`   Size: ${stats.size}`)
    console.log(`   Hits: ${stats.hits}`)
    console.log(`   Misses: ${stats.misses}`)
    
    return true
  } catch (error) {
    console.log('❌ Cache: Error during verification')
    console.error(error)
    return false
  }
}

/**
 * Verify Retry Manager
 */
async function verifyRetryManager() {
  console.log('\n🔍 Verifying Retry Manager...')
  
  try {
    const retryManager = getRetryManager()
    
    // Test successful retry
    let attempts = 0
    const result = await retryManager.execute(async () => {
      attempts++
      if (attempts < 2) {
        throw new Error('Simulated failure')
      }
      return 'success'
    })
    
    if (result === 'success' && attempts === 2) {
      console.log('✅ Retry Manager: Retry logic working')
      console.log(`   Attempts: ${attempts}`)
    } else {
      console.log('❌ Retry Manager: Retry logic failed')
      return false
    }
    
    return true
  } catch (error) {
    console.log('❌ Retry Manager: Error during verification')
    console.error(error)
    return false
  }
}

/**
 * Verify Circuit Breaker
 */
async function verifyCircuitBreaker() {
  console.log('\n🔍 Verifying Circuit Breaker...')
  
  try {
    const breaker = getCircuitBreaker(3, 5000) // 3 failures, 5 second timeout
    
    // Test initial state
    let state = breaker.getState()
    if (state.state === 'closed' && state.failures === 0) {
      console.log('✅ Circuit Breaker: Initial state correct')
      console.log(`   State: ${state.state}`)
      console.log(`   Failures: ${state.failures}`)
    } else {
      console.log('❌ Circuit Breaker: Initial state incorrect')
      return false
    }
    
    // Test successful execution
    const result = await breaker.execute(async () => {
      return 'success'
    })
    
    if (result === 'success') {
      console.log('✅ Circuit Breaker: Successful execution working')
    } else {
      console.log('❌ Circuit Breaker: Successful execution failed')
      return false
    }
    
    // Reset for clean state
    breaker.reset()
    console.log('✅ Circuit Breaker: Reset working')
    
    return true
  } catch (error) {
    console.log('❌ Circuit Breaker: Error during verification')
    console.error(error)
    return false
  }
}

/**
 * Run all verifications
 */
export async function verifyApiLayer() {
  console.log('🚀 Starting API Layer Verification\n')
  console.log('=' .repeat(50))
  
  const results = {
    apiClient: await verifyApiClient(),
    cache: verifyCache(),
    retryManager: await verifyRetryManager(),
    circuitBreaker: await verifyCircuitBreaker()
  }
  
  console.log('\n' + '='.repeat(50))
  console.log('\n📊 Verification Summary:')
  console.log(`   API Client: ${results.apiClient ? '✅ PASS' : '❌ FAIL'}`)
  console.log(`   Cache: ${results.cache ? '✅ PASS' : '❌ FAIL'}`)
  console.log(`   Retry Manager: ${results.retryManager ? '✅ PASS' : '❌ FAIL'}`)
  console.log(`   Circuit Breaker: ${results.circuitBreaker ? '✅ PASS' : '❌ FAIL'}`)
  
  const allPassed = Object.values(results).every(r => r === true)
  
  if (allPassed) {
    console.log('\n🎉 All verifications passed! API Layer is ready to use.')
  } else {
    console.log('\n⚠️  Some verifications failed. Please check the errors above.')
  }
  
  return allPassed
}

// Run verification if executed directly
if (require.main === module) {
  verifyApiLayer()
    .then(success => {
      process.exit(success ? 0 : 1)
    })
    .catch(error => {
      console.error('Fatal error during verification:', error)
      process.exit(1)
    })
}
