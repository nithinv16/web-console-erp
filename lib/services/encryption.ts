// @ts-nocheck
/**
 * Data Encryption Service
 * 
 * Provides encryption at rest for sensitive fields, secure key management,
 * and data masking capabilities for logs and displays.
 * 
 * Requirements: 17.2, 17.3
 */

import crypto from 'crypto';

// Encryption configuration
const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16; // 128 bits
const AUTH_TAG_LENGTH = 16; // 128 bits
const SALT_LENGTH = 64;

/**
 * Encrypted data structure
 */
export interface EncryptedData {
  encrypted: string;
  iv: string;
  authTag: string;
  version: string;
}

/**
 * Key derivation options
 */
interface KeyDerivationOptions {
  salt: string;
  iterations: number;
}

/**
 * Encryption Service Class
 */
export class EncryptionService {
  private static instance: EncryptionService;
  private masterKey: Buffer | null = null;
  private keyVersion: string = 'v1';

  private constructor() {
    this.initializeMasterKey();
  }

  /**
   * Get singleton instance
   */
  public static getInstance(): EncryptionService {
    if (!EncryptionService.instance) {
      EncryptionService.instance = new EncryptionService();
    }
    return EncryptionService.instance;
  }

  /**
   * Initialize master encryption key from environment
   */
  private initializeMasterKey(): void {
    const masterKeyHex = process.env.ENCRYPTION_MASTER_KEY;
    
    if (!masterKeyHex) {
      console.warn('ENCRYPTION_MASTER_KEY not set. Encryption will not work properly.');
      return;
    }

    try {
      this.masterKey = Buffer.from(masterKeyHex, 'hex');
      
      if (this.masterKey.length !== KEY_LENGTH) {
        throw new Error(`Master key must be ${KEY_LENGTH} bytes (${KEY_LENGTH * 2} hex characters)`);
      }
    } catch (error) {
      console.error('Failed to initialize master key:', error);
      this.masterKey = null;
    }
  }

  /**
   * Generate a new master key (for initial setup)
   */
  public static generateMasterKey(): string {
    return crypto.randomBytes(KEY_LENGTH).toString('hex');
  }

  /**
   * Derive encryption key from master key and salt
   */
  private deriveKey(salt: Buffer): Buffer {
    if (!this.masterKey) {
      throw new Error('Master key not initialized');
    }

    return crypto.pbkdf2Sync(
      this.masterKey,
      salt,
      100000, // iterations
      KEY_LENGTH,
      'sha256'
    );
  }

  /**
   * Encrypt sensitive data
   */
  public encrypt(plaintext: string): EncryptedData {
    if (!this.masterKey) {
      throw new Error('Encryption not available: Master key not initialized');
    }

    if (!plaintext) {
      throw new Error('Cannot encrypt empty data');
    }

    try {
      // Generate random IV and salt
      const iv = crypto.randomBytes(IV_LENGTH);
      const salt = crypto.randomBytes(SALT_LENGTH);

      // Derive encryption key
      const key = this.deriveKey(salt);

      // Create cipher
      const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

      // Encrypt data
      let encrypted = cipher.update(plaintext, 'utf8', 'hex');
      encrypted += cipher.final('hex');

      // Get authentication tag
      const authTag = cipher.getAuthTag();

      // Combine salt and encrypted data
      const combined = Buffer.concat([salt, Buffer.from(encrypted, 'hex')]);

      return {
        encrypted: combined.toString('base64'),
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64'),
        version: this.keyVersion
      };
    } catch (error) {
      console.error('Encryption failed:', error);
      throw new Error('Failed to encrypt data');
    }
  }

  /**
   * Decrypt encrypted data
   */
  public decrypt(encryptedData: EncryptedData): string {
    if (!this.masterKey) {
      throw new Error('Decryption not available: Master key not initialized');
    }

    if (!encryptedData || !encryptedData.encrypted) {
      throw new Error('Invalid encrypted data');
    }

    try {
      // Decode base64 data
      const combined = Buffer.from(encryptedData.encrypted, 'base64');
      const iv = Buffer.from(encryptedData.iv, 'base64');
      const authTag = Buffer.from(encryptedData.authTag, 'base64');

      // Extract salt and encrypted data
      const salt = combined.slice(0, SALT_LENGTH);
      const encrypted = combined.slice(SALT_LENGTH);

      // Derive decryption key
      const key = this.deriveKey(salt);

      // Create decipher
      const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
      decipher.setAuthTag(authTag);

      // Decrypt data
      let decrypted = decipher.update(encrypted.toString('hex'), 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      return decrypted;
    } catch (error) {
      console.error('Decryption failed:', error);
      throw new Error('Failed to decrypt data');
    }
  }

  /**
   * Encrypt a field value for database storage
   */
  public encryptField(value: string | null | undefined): string | null {
    if (!value) return null;
    
    try {
      const encrypted = this.encrypt(value);
      return JSON.stringify(encrypted);
    } catch (error) {
      console.error('Field encryption failed:', error);
      return null;
    }
  }

  /**
   * Decrypt a field value from database
   */
  public decryptField(encryptedValue: string | null | undefined): string | null {
    if (!encryptedValue) return null;

    try {
      const encryptedData = JSON.parse(encryptedValue) as EncryptedData;
      return this.decrypt(encryptedData);
    } catch (error) {
      console.error('Field decryption failed:', error);
      return null;
    }
  }

  /**
   * Hash sensitive data (one-way, for comparison)
   */
  public hash(data: string): string {
    return crypto
      .createHash('sha256')
      .update(data)
      .digest('hex');
  }

  /**
   * Verify hashed data
   */
  public verifyHash(data: string, hash: string): boolean {
    const dataHash = this.hash(data);
    return crypto.timingSafeEqual(
      Buffer.from(dataHash),
      Buffer.from(hash)
    );
  }

  /**
   * Mask sensitive data for display/logging
   */
  public maskData(data: string, visibleChars: number = 4, maskChar: string = '*'): string {
    if (!data || data.length <= visibleChars) {
      return maskChar.repeat(8);
    }

    const visible = data.slice(-visibleChars);
    const masked = maskChar.repeat(Math.max(8, data.length - visibleChars));
    return masked + visible;
  }

  /**
   * Mask email address
   */
  public maskEmail(email: string): string {
    if (!email || !email.includes('@')) {
      return '***@***.***';
    }

    const [local, domain] = email.split('@');
    const maskedLocal = local.length > 2 
      ? local[0] + '*'.repeat(local.length - 2) + local[local.length - 1]
      : '***';
    
    const domainParts = domain.split('.');
    const maskedDomain = domainParts.length > 1
      ? domainParts[0][0] + '*'.repeat(Math.max(3, domainParts[0].length - 1)) + '.' + domainParts.slice(1).join('.')
      : '***';

    return `${maskedLocal}@${maskedDomain}`;
  }

  /**
   * Mask phone number
   */
  public maskPhone(phone: string): string {
    if (!phone) return '***-***-****';
    
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length < 4) {
      return '***-***-****';
    }

    const visible = cleaned.slice(-4);
    return `***-***-${visible}`;
  }

  /**
   * Mask credit card number
   */
  public maskCreditCard(cardNumber: string): string {
    if (!cardNumber) return '**** **** **** ****';
    
    const cleaned = cardNumber.replace(/\D/g, '');
    if (cleaned.length < 4) {
      return '**** **** **** ****';
    }

    const visible = cleaned.slice(-4);
    return `**** **** **** ${visible}`;
  }

  /**
   * Mask bank account number
   */
  public maskBankAccount(accountNumber: string): string {
    if (!accountNumber) return '****';
    
    const cleaned = accountNumber.replace(/\D/g, '');
    if (cleaned.length < 4) {
      return '****';
    }

    const visible = cleaned.slice(-4);
    return `${'*'.repeat(Math.max(4, cleaned.length - 4))}${visible}`;
  }

  /**
   * Sanitize object for logging (mask sensitive fields)
   */
  public sanitizeForLogging(obj: any, sensitiveFields: string[] = []): any {
    if (!obj || typeof obj !== 'object') {
      return obj;
    }

    const defaultSensitiveFields = [
      'password',
      'token',
      'secret',
      'api_key',
      'apiKey',
      'credit_card',
      'creditCard',
      'ssn',
      'pan',
      'aadhar',
      'bank_account',
      'bankAccount'
    ];

    const allSensitiveFields = [...defaultSensitiveFields, ...sensitiveFields];
    const sanitized: any = Array.isArray(obj) ? [] : {};

    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const value = obj[key];
        const lowerKey = key.toLowerCase();

        // Check if field is sensitive
        const isSensitive = allSensitiveFields.some(field => 
          lowerKey.includes(field.toLowerCase())
        );

        if (isSensitive && typeof value === 'string') {
          sanitized[key] = this.maskData(value);
        } else if (typeof value === 'object' && value !== null) {
          sanitized[key] = this.sanitizeForLogging(value, sensitiveFields);
        } else {
          sanitized[key] = value;
        }
      }
    }

    return sanitized;
  }
}

// Export singleton instance
export const encryptionService = EncryptionService.getInstance();

// Export utility functions
export const {
  encrypt,
  decrypt,
  encryptField,
  decryptField,
  hash,
  verifyHash,
  maskData,
  maskEmail,
  maskPhone,
  maskCreditCard,
  maskBankAccount,
  sanitizeForLogging
} = encryptionService;

// Export key generation utility
export const generateMasterKey = EncryptionService.generateMasterKey;
