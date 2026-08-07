# Data Encryption - Quick Start Guide

## Overview

The ERP system implements comprehensive data encryption to protect sensitive information both at rest and in transit. This guide will help you get started with the encryption features.

## Features

### 1. Encryption at Rest
- **Algorithm**: AES-256-GCM (Advanced Encryption Standard with Galois/Counter Mode)
- **Key Length**: 256 bits
- **Authentication**: Built-in authentication tags for data integrity
- **Key Derivation**: PBKDF2 with 100,000 iterations

### 2. Encryption in Transit
- **Protocol**: HTTPS/TLS 1.2+
- **Automatic Redirect**: HTTP requests automatically redirected to HTTPS
- **Security Headers**: Strict-Transport-Security, X-Content-Type-Options, etc.
- **Certificate Validation**: Automatic certificate verification

### 3. Key Management
- **Master Key**: Securely stored in environment variables
- **Key Rotation**: Automatic rotation every 90 days
- **Key Versioning**: Support for multiple key versions
- **Audit Trail**: Complete logging of all key operations

### 4. Data Masking
- **Automatic Masking**: Sensitive data masked in logs
- **Display Masking**: Partial masking for UI display
- **Configurable**: Custom masking rules per field type

## Initial Setup

### Step 1: Generate Master Key

```bash
# Generate a new master key
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Step 2: Configure Environment

Add to your `.env.local` file:

```env
# Encryption Master Key (64 hex characters = 32 bytes)
ENCRYPTION_MASTER_KEY=your_generated_key_here

# Ensure HTTPS in production
NODE_ENV=production
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
```

### Step 3: Run Database Migration

```bash
# Apply the encryption migration
psql -h your-db-host -U your-user -d your-database -f sql/data_encryption_migration.sql
```

### Step 4: Verify Setup

1. Navigate to Settings > Encryption
2. Check that all validation checks pass
3. Run the encryption test to verify functionality

## Usage Examples

### Encrypting Sensitive Fields

```typescript
import { encryptionService } from '@/lib/services/encryption';

// Encrypt a field
const encrypted = encryptionService.encryptField('sensitive-data');

// Store in database
await supabase
  .from('users')
  .update({ encrypted_ssn: encrypted })
  .eq('id', userId);
```

### Decrypting Data

```typescript
import { encryptionService } from '@/lib/services/encryption';

// Retrieve from database
const { data } = await supabase
  .from('users')
  .select('encrypted_ssn')
  .eq('id', userId)
  .single();

// Decrypt the field
const decrypted = encryptionService.decryptField(data.encrypted_ssn);
```

### Masking Data for Display

```typescript
import { encryptionService } from '@/lib/services/encryption';

// Mask email
const maskedEmail = encryptionService.maskEmail('user@example.com');
// Output: u***@e***.com

// Mask phone
const maskedPhone = encryptionService.maskPhone('1234567890');
// Output: ***-***-7890

// Mask credit card
const maskedCard = encryptionService.maskCreditCard('1234567890123456');
// Output: **** **** **** 3456

// Mask bank account
const maskedAccount = encryptionService.maskBankAccount('9876543210');
// Output: ******3210
```

### Sanitizing Objects for Logging

```typescript
import { encryptionService } from '@/lib/services/encryption';

const userData = {
  name: 'John Doe',
  email: 'john@example.com',
  password: 'secret123',
  credit_card: '1234567890123456'
};

// Sanitize before logging
const sanitized = encryptionService.sanitizeForLogging(userData);
console.log(sanitized);
// Output: { name: 'John Doe', email: 'john@example.com', password: '********', credit_card: '************' }
```

### Hashing Data (One-Way)

```typescript
import { encryptionService } from '@/lib/services/encryption';

// Hash sensitive data
const hash = encryptionService.hash('sensitive-data');

// Verify hash
const isValid = encryptionService.verifyHash('sensitive-data', hash);
```

## Key Management

### Checking Key Rotation Status

```typescript
import { keyManagementService } from '@/lib/utils/key-management';

const status = await keyManagementService.getRotationStatus();
console.log(`Keys needing rotation: ${status.keysNeedingRotation}`);
```

### Manual Key Rotation

```typescript
import { keyManagementService } from '@/lib/utils/key-management';

// Rotate a specific key
await keyManagementService.rotateKey('old-key-id', 'master');
```

### Cleanup Expired Keys

```typescript
import { keyManagementService } from '@/lib/utils/key-management';

const deletedCount = await keyManagementService.cleanupExpiredKeys();
console.log(`Cleaned up ${deletedCount} expired keys`);
```

## Security Best Practices

### 1. Master Key Security
- ✅ Never commit master key to version control
- ✅ Store in secure secrets manager (AWS Secrets Manager, Azure Key Vault)
- ✅ Rotate master key annually
- ✅ Keep secure backup of master key
- ✅ Use different keys for dev/staging/production

### 2. HTTPS Enforcement
- ✅ Always use HTTPS in production
- ✅ Enable HSTS headers
- ✅ Use valid SSL certificates
- ✅ Enforce TLS 1.2 or higher

### 3. Data Classification
- ✅ Identify sensitive fields (SSN, credit cards, bank accounts)
- ✅ Encrypt all PII (Personally Identifiable Information)
- ✅ Mask sensitive data in logs
- ✅ Implement field-level encryption

### 4. Access Control
- ✅ Limit access to encryption keys
- ✅ Use role-based access control
- ✅ Audit all encryption operations
- ✅ Monitor for suspicious activity

### 5. Key Rotation
- ✅ Rotate keys every 90 days
- ✅ Maintain grace period for old keys
- ✅ Test decryption after rotation
- ✅ Document rotation procedures

## Monitoring and Auditing

### View Encryption Statistics

Navigate to: **Settings > Encryption**

Monitor:
- Total encryption keys
- Active keys
- Keys needing rotation
- Revoked keys
- Recent key operations

### Audit Logs

All encryption operations are logged in the `encryption_key_audit` table:

```sql
SELECT 
  operation,
  performed_by,
  performed_at,
  details
FROM encryption_key_audit
ORDER BY performed_at DESC
LIMIT 100;
```

## Troubleshooting

### Issue: "Master key not initialized"

**Solution**: Ensure `ENCRYPTION_MASTER_KEY` is set in environment variables and is exactly 64 hex characters.

### Issue: "Decryption failed"

**Possible Causes**:
1. Wrong master key
2. Corrupted encrypted data
3. Key has been rotated

**Solution**: Verify master key and check key rotation history.

### Issue: "HTTPS required"

**Solution**: Ensure your application is served over HTTPS in production. Check your hosting configuration.

### Issue: "Rate limit exceeded"

**Solution**: Too many encryption operations in a short time. Wait and retry, or increase rate limits in middleware configuration.

## API Endpoints

### Test Encryption
```
POST /api/encryption/test
Body: { "data": "test-data" }
Response: { "encrypted": "...", "decrypted": "..." }
```

### Get Key Statistics
```
GET /api/encryption/stats
Response: { "totalKeys": 5, "activeKeys": 2, ... }
```

### Rotate Keys
```
POST /api/encryption/rotate
Body: { "keyId": "key_123" }
Response: { "newKeyId": "key_456" }
```

## Performance Considerations

### Encryption Performance
- Encryption: ~0.5ms per field
- Decryption: ~0.5ms per field
- Bulk operations: Use batch processing

### Caching
- Cache decrypted data in memory when appropriate
- Set reasonable TTL for cached data
- Clear cache on key rotation

### Database Impact
- Encrypted fields are larger (base64 encoded)
- Index on encrypted fields not recommended
- Use separate columns for searchable data

## Compliance

### GDPR Compliance
- ✅ Encryption at rest and in transit
- ✅ Right to be forgotten (secure deletion)
- ✅ Data portability (encrypted exports)
- ✅ Audit trail for all operations

### PCI DSS Compliance
- ✅ Strong cryptography (AES-256)
- ✅ Key management procedures
- ✅ Access control and monitoring
- ✅ Regular security assessments

## Support

For issues or questions:
1. Check the troubleshooting section
2. Review audit logs
3. Contact system administrator
4. Refer to detailed documentation in `lib/services/ENCRYPTION_README.md`

## Next Steps

1. ✅ Complete initial setup
2. ✅ Test encryption functionality
3. ✅ Identify sensitive fields in your database
4. ✅ Implement field-level encryption
5. ✅ Set up key rotation schedule
6. ✅ Configure monitoring and alerts
7. ✅ Document encryption procedures
8. ✅ Train team on security best practices
