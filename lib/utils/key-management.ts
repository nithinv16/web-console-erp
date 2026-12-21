/**
 * Secure Key Management
 * 
 * Utilities for managing encryption keys securely
 * 
 * Requirements: 17.3
 */

import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

/**
 * Server-only guard. This module uses the Supabase service-role key, which
 * bypasses RLS, and node:crypto. It must never run in a browser bundle
 * (the `server-only` package is not installed, so this is enforced at
 * runtime).
 */
function assertServerOnly(): void {
  if (typeof window !== 'undefined') {
    throw new Error(
      'lib/utils/key-management is server-only; call it from an API route or server action, not a client component'
    );
  }
}

function getServiceRoleClient() {
  assertServerOnly();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('Key management requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server');
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * Key metadata interface
 */
export interface KeyMetadata {
  id: string;
  version: string;
  algorithm: string;
  created_at: string;
  expires_at?: string;
  status: 'active' | 'rotated' | 'revoked';
  purpose: string;
}

/**
 * Key rotation configuration
 */
export interface KeyRotationConfig {
  rotationIntervalDays: number;
  gracePeriodDays: number;
  autoRotate: boolean;
}

/**
 * Key Management Service
 */
export class KeyManagementService {
  private static instance: KeyManagementService;
  private rotationConfig: KeyRotationConfig;

  private constructor() {
    this.rotationConfig = {
      rotationIntervalDays: 90, // Rotate every 90 days
      gracePeriodDays: 30, // Keep old keys for 30 days
      autoRotate: true
    };
  }

  /**
   * Get singleton instance
   */
  public static getInstance(): KeyManagementService {
    if (!KeyManagementService.instance) {
      KeyManagementService.instance = new KeyManagementService();
    }
    return KeyManagementService.instance;
  }

  /**
   * Generate a new encryption key
   */
  public generateKey(length: number = 32): Buffer {
    return crypto.randomBytes(length);
  }

  /**
   * Generate a key ID
   */
  public generateKeyId(): string {
    return `key_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
  }

  /**
   * Store key metadata (not the actual key!)
   */
  public async storeKeyMetadata(metadata: Omit<KeyMetadata, 'id' | 'created_at'>): Promise<string> {
    const supabase = getServiceRoleClient();
    
    const keyId = this.generateKeyId();
    const now = new Date().toISOString();

    const { error } = await supabase
      .from('encryption_keys')
      .insert({
        id: keyId,
        version: metadata.version,
        algorithm: metadata.algorithm,
        created_at: now,
        expires_at: metadata.expires_at,
        status: metadata.status,
        purpose: metadata.purpose
      });

    if (error) {
      console.error('Failed to store key metadata:', error);
      throw new Error('Failed to store key metadata');
    }

    return keyId;
  }

  /**
   * Get active key metadata
   */
  public async getActiveKeyMetadata(purpose: string): Promise<KeyMetadata | null> {
    const supabase = getServiceRoleClient();

    const { data, error } = await supabase
      .from('encryption_keys')
      .select('*')
      .eq('purpose', purpose)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error || !data) {
      return null;
    }

    return data as KeyMetadata;
  }

  /**
   * Check if key rotation is needed
   */
  public async isRotationNeeded(keyId: string): Promise<boolean> {
    const supabase = getServiceRoleClient();

    const { data, error } = await supabase
      .from('encryption_keys')
      .select('created_at')
      .eq('id', keyId)
      .single();

    if (error || !data) {
      return false;
    }

    const createdAt = new Date(data.created_at);
    const now = new Date();
    const daysSinceCreation = Math.floor((now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24));

    return daysSinceCreation >= this.rotationConfig.rotationIntervalDays;
  }

  /**
   * Rotate encryption key
   */
  public async rotateKey(oldKeyId: string, purpose: string): Promise<string> {
    const supabase = getServiceRoleClient();

    // Mark old key as rotated
    const { error: updateError } = await supabase
      .from('encryption_keys')
      .update({ 
        status: 'rotated',
        expires_at: new Date(Date.now() + this.rotationConfig.gracePeriodDays * 24 * 60 * 60 * 1000).toISOString()
      })
      .eq('id', oldKeyId);

    if (updateError) {
      console.error('Failed to rotate old key:', updateError);
      throw new Error('Failed to rotate old key');
    }

    // Create new key metadata
    const newKeyId = await this.storeKeyMetadata({
      version: 'v2',
      algorithm: 'aes-256-gcm',
      status: 'active',
      purpose
    });

    console.log(`Key rotated: ${oldKeyId} -> ${newKeyId}`);

    return newKeyId;
  }

  /**
   * Revoke a key
   */
  public async revokeKey(keyId: string): Promise<void> {
    const supabase = getServiceRoleClient();

    const { error } = await supabase
      .from('encryption_keys')
      .update({ status: 'revoked' })
      .eq('id', keyId);

    if (error) {
      console.error('Failed to revoke key:', error);
      throw new Error('Failed to revoke key');
    }

    console.log(`Key revoked: ${keyId}`);
  }

  /**
   * Clean up expired keys
   */
  public async cleanupExpiredKeys(): Promise<number> {
    const supabase = getServiceRoleClient();
    const now = new Date().toISOString();

    const { data, error } = await supabase
      .from('encryption_keys')
      .delete()
      .lt('expires_at', now)
      .eq('status', 'rotated')
      .select('id');

    if (error) {
      console.error('Failed to cleanup expired keys:', error);
      return 0;
    }

    const count = data?.length || 0;
    console.log(`Cleaned up ${count} expired keys`);

    return count;
  }

  /**
   * Get key rotation status
   */
  public async getRotationStatus(): Promise<{
    totalKeys: number;
    activeKeys: number;
    rotatedKeys: number;
    revokedKeys: number;
    keysNeedingRotation: number;
  }> {
    const supabase = getServiceRoleClient();

    const { data: allKeys } = await supabase
      .from('encryption_keys')
      .select('id, status, created_at');

    if (!allKeys) {
      return {
        totalKeys: 0,
        activeKeys: 0,
        rotatedKeys: 0,
        revokedKeys: 0,
        keysNeedingRotation: 0
      };
    }

    const now = new Date();
    const rotationThreshold = new Date(now.getTime() - this.rotationConfig.rotationIntervalDays * 24 * 60 * 60 * 1000);

    return {
      totalKeys: allKeys.length,
      activeKeys: allKeys.filter((k: any) => k.status === 'active').length,
      rotatedKeys: allKeys.filter((k: any) => k.status === 'rotated').length,
      revokedKeys: allKeys.filter((k: any) => k.status === 'revoked').length,
      keysNeedingRotation: allKeys.filter((k: any) => 
        k.status === 'active' && new Date(k.created_at) < rotationThreshold
      ).length
    };
  }

  /**
   * Validate key strength
   */
  public validateKeyStrength(key: Buffer): {
    isValid: boolean;
    issues: string[];
  } {
    const issues: string[] = [];

    // Check length
    if (key.length < 32) {
      issues.push('Key length is less than 256 bits');
    }

    // Check entropy (simple check)
    const uniqueBytes = new Set(key).size;
    if (uniqueBytes < key.length * 0.5) {
      issues.push('Key has low entropy');
    }

    return {
      isValid: issues.length === 0,
      issues
    };
  }

  /**
   * Get key derivation parameters
   */
  public getKeyDerivationParams(): {
    algorithm: string;
    iterations: number;
    keyLength: number;
    hashFunction: string;
  } {
    return {
      algorithm: 'PBKDF2',
      iterations: 100000,
      keyLength: 32,
      hashFunction: 'SHA-256'
    };
  }

  /**
   * Update rotation configuration
   */
  public updateRotationConfig(config: Partial<KeyRotationConfig>): void {
    this.rotationConfig = {
      ...this.rotationConfig,
      ...config
    };
  }

  /**
   * Get rotation configuration
   */
  public getRotationConfig(): KeyRotationConfig {
    return { ...this.rotationConfig };
  }
}

// Export singleton instance
export const keyManagementService = KeyManagementService.getInstance();

/**
 * Environment variable validation
 */
export function validateEncryptionEnvironment(): {
  isValid: boolean;
  issues: string[];
  warnings: string[];
} {
  const issues: string[] = [];
  const warnings: string[] = [];

  // Check for master key
  if (!process.env.ENCRYPTION_KEY) {
    issues.push('ENCRYPTION_KEY environment variable is not set');
  } else {
    const keyLength = process.env.ENCRYPTION_KEY.length;
    if (keyLength !== 64) { // 32 bytes = 64 hex characters
      issues.push(`ENCRYPTION_KEY must be 64 hex characters (got ${keyLength})`);
    }
  }

  // Check for secure environment
  if (process.env.NODE_ENV === 'production') {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith('https://')) {
      warnings.push('Supabase URL should use HTTPS in production');
    }
  }

  return {
    isValid: issues.length === 0,
    issues,
    warnings
  };
}

/**
 * Generate setup instructions
 */
export function generateSetupInstructions(): string {
  const masterKey = crypto.randomBytes(32).toString('hex');
  
  return `
# Encryption Setup Instructions

## 1. Generate Master Key
Add this to your .env.local file:

ENCRYPTION_KEY=${masterKey}

## 2. Database Setup
Run the encryption keys migration to create the encryption_keys table.

## 3. Security Checklist
- [ ] Master key is stored securely (not in version control)
- [ ] Master key is backed up in a secure location
- [ ] Key rotation schedule is configured
- [ ] HTTPS is enforced in production
- [ ] Security headers are configured

## 4. Key Rotation
Keys should be rotated every 90 days. Set up a cron job or scheduled task to check for keys needing rotation.

## Important Notes
- Never commit the master key to version control
- Store the master key in a secure secrets manager (e.g., AWS Secrets Manager, Azure Key Vault)
- Keep a secure backup of the master key
- Document the key rotation process
- Test decryption after key rotation
`;
}
