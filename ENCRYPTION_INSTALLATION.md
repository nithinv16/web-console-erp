# Data Encryption - Installation Guide

## Prerequisites

- Node.js 18+ installed
- PostgreSQL database (Supabase)
- Access to environment configuration
- System administrator privileges

## Installation Steps

### Step 1: Generate Master Encryption Key

Generate a secure 256-bit (32-byte) encryption key:

```bash
# Using Node.js
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Or using OpenSSL
openssl rand -hex 32
```

**Important:** Save this key securely! You'll need it for all environments.

### Step 2: Configure Environment Variables

Add the following to your `.env.local` file (development) and production environment:

```env
# Encryption Master Key (REQUIRED)
# This should be a 64-character hexadecimal string (32 bytes)
ENCRYPTION_MASTER_KEY=your_generated_key_here

# Environment
NODE_ENV=production

# Supabase Configuration (ensure HTTPS)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

**Security Notes:**
- Never commit `.env.local` to version control
- Use different keys for dev, staging, and production
- Store production keys in a secure secrets manager

### Step 3: Run Database Migration

Execute the encryption migration script:

```bash
# Using psql
psql -h your-db-host -U your-user -d your-database -f sql/data_encryption_migration.sql

# Or using Supabase CLI
supabase db push
```

This creates:
- `encryption_keys` table for key metadata
- `encryption_key_audit` table for audit logs
- Helper functions for key management
- Row Level Security policies

### Step 4: Verify Installation

1. Start your application:
```bash
npm run dev
```

2. Navigate to: `http://localhost:3000/settings/encryption`

3. Check the Environment Configuration section:
   - All validation checks should pass (green)
   - No critical issues should be present

4. Run the encryption test:
   - Click "Test Encryption" button
   - Enter test data
   - Click "Encrypt & Decrypt"
   - Verify successful encryption and decryption

### Step 5: Configure Security Headers

Update your `middleware.ts` file to include encryption middleware:

```typescript
import { encryptionMiddleware } from '@/lib/middleware/encryption-middleware';

export async function middleware(request: NextRequest) {
  // Apply encryption middleware
  const encryptionResponse = await encryptionMiddleware()(request);
  if (encryptionResponse) {
    return encryptionResponse;
  }

  // ... rest of your middleware
}
```

### Step 6: Configure HTTPS (Production Only)

#### Vercel Deployment
HTTPS is automatic. No additional configuration needed.

#### Custom Server
1. Obtain SSL certificate (Let's Encrypt recommended)
2. Configure your web server (Nginx, Apache, etc.)
3. Redirect HTTP to HTTPS
4. Enable HSTS headers

Example Nginx configuration:
```nginx
server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;

    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## Post-Installation Configuration

### 1. Identify Sensitive Fields

Review your database schema and identify fields that contain sensitive data:

**Common Sensitive Fields:**
- Social Security Numbers (SSN)
- Tax IDs (PAN, Aadhar)
- Credit card numbers
- Bank account numbers
- Passwords (should be hashed, not encrypted)
- API keys and secrets
- Personal health information
- Salary information

### 2. Implement Field-Level Encryption

For each sensitive field, update your code to encrypt before storing:

```typescript
import { encryptionService } from '@/lib/services/encryption';

// Before insert/update
const encryptedSSN = encryptionService.encryptField(user.ssn);

await supabase
  .from('employees')
  .insert({
    ...employee,
    ssn: encryptedSSN
  });

// After select
const { data } = await supabase
  .from('employees')
  .select('ssn')
  .eq('id', employeeId)
  .single();

const decryptedSSN = encryptionService.decryptField(data.ssn);
```

### 3. Update Database Schema

Add encrypted columns for sensitive fields:

```sql
-- Add encrypted columns
ALTER TABLE employees ADD COLUMN encrypted_ssn TEXT;
ALTER TABLE customers ADD COLUMN encrypted_credit_card TEXT;
ALTER TABLE bank_accounts ADD COLUMN encrypted_account_number TEXT;

-- Migrate existing data (if any)
-- This should be done carefully with a backup
UPDATE employees 
SET encrypted_ssn = encrypt_field(ssn)
WHERE ssn IS NOT NULL;

-- Drop old unencrypted columns (after verification)
-- ALTER TABLE employees DROP COLUMN ssn;
```

### 4. Configure Key Rotation

Set up automatic key rotation:

```typescript
// In a cron job or scheduled task
import { keyManagementService } from '@/lib/utils/key-management';

async function checkAndRotateKeys() {
  const status = await keyManagementService.getRotationStatus();
  
  if (status.keysNeedingRotation > 0) {
    console.log(`Rotating ${status.keysNeedingRotation} keys...`);
    // Implement rotation logic
  }
}

// Run daily
setInterval(checkAndRotateKeys, 24 * 60 * 60 * 1000);
```

### 5. Set Up Monitoring

Configure monitoring for encryption operations:

```typescript
// In your logging service
import { encryptionService } from '@/lib/services/encryption';

// Log encryption errors
process.on('unhandledRejection', (error) => {
  if (error.message.includes('encryption') || error.message.includes('decrypt')) {
    console.error('Encryption error:', {
      error: error.message,
      timestamp: new Date().toISOString()
    });
    // Send alert to monitoring service
  }
});
```

### 6. Configure Backup Strategy

Ensure your master key is backed up securely:

1. **Primary Storage**: Environment variables in production
2. **Backup Location 1**: Secure secrets manager (AWS Secrets Manager, Azure Key Vault)
3. **Backup Location 2**: Encrypted offline storage
4. **Recovery Document**: Secure document with key recovery procedures

## Testing

### Unit Tests

Run the encryption service tests:

```bash
npm test lib/services/encryption.test.ts
```

### Integration Tests

Test encryption with your database:

```bash
npm test -- --testPathPattern=encryption
```

### Manual Testing

1. **Encrypt Test Data**
   - Navigate to Settings > Encryption
   - Click "Test Encryption"
   - Enter test data
   - Verify encryption and decryption work

2. **Test HTTPS Redirect**
   - In production, try accessing via HTTP
   - Verify automatic redirect to HTTPS

3. **Test Data Masking**
   - Check logs for masked sensitive data
   - Verify UI displays masked data correctly

## Troubleshooting

### Issue: "ENCRYPTION_MASTER_KEY not set"

**Solution:**
1. Check `.env.local` file exists
2. Verify variable name is correct
3. Restart development server
4. For production, check environment variables in hosting platform

### Issue: "Master key must be 32 bytes"

**Solution:**
The key must be exactly 64 hexadecimal characters (32 bytes). Regenerate using:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Issue: "Failed to decrypt data"

**Possible Causes:**
1. Wrong master key
2. Corrupted encrypted data
3. Key has been rotated

**Solution:**
1. Verify master key is correct
2. Check database for data corruption
3. Review key rotation history

### Issue: Database migration fails

**Solution:**
1. Check database connection
2. Verify user has CREATE TABLE permissions
3. Check for existing tables with same names
4. Review migration logs for specific errors

## Security Checklist

Before going to production, verify:

- [ ] Master key is generated and stored securely
- [ ] Different keys for dev/staging/production
- [ ] Master key is NOT in version control
- [ ] Master key is backed up in secure location
- [ ] HTTPS is enabled and enforced
- [ ] Security headers are configured
- [ ] Database migration completed successfully
- [ ] Sensitive fields identified and encrypted
- [ ] Data masking implemented in logs
- [ ] Key rotation schedule configured
- [ ] Monitoring and alerts set up
- [ ] Team trained on encryption procedures
- [ ] Recovery procedures documented
- [ ] Compliance requirements met (GDPR, PCI DSS, etc.)

## Rollback Procedure

If you need to rollback the encryption implementation:

### 1. Decrypt Existing Data

```sql
-- Decrypt and restore original data
UPDATE employees 
SET ssn = decrypt_field(encrypted_ssn)
WHERE encrypted_ssn IS NOT NULL;
```

### 2. Remove Encrypted Columns

```sql
ALTER TABLE employees DROP COLUMN encrypted_ssn;
ALTER TABLE customers DROP COLUMN encrypted_credit_card;
-- ... other encrypted columns
```

### 3. Remove Database Objects

```sql
DROP TABLE IF EXISTS encryption_key_audit;
DROP TABLE IF EXISTS encryption_keys;
DROP FUNCTION IF EXISTS log_encryption_key_operation;
DROP FUNCTION IF EXISTS check_key_rotation_needed;
DROP FUNCTION IF EXISTS cleanup_expired_encryption_keys;
```

### 4. Remove Environment Variables

Remove `ENCRYPTION_MASTER_KEY` from environment configuration.

### 5. Remove Code Changes

Revert code changes that implement encryption.

## Next Steps

After installation:

1. Review [ENCRYPTION_QUICK_START.md](./ENCRYPTION_QUICK_START.md) for usage examples
2. Read [lib/services/ENCRYPTION_README.md](./lib/services/ENCRYPTION_README.md) for technical details
3. Implement encryption for your sensitive fields
4. Set up monitoring and alerts
5. Document your encryption procedures
6. Train your team on security best practices

## Support

For installation issues:
1. Check this troubleshooting section
2. Review error logs
3. Verify all prerequisites are met
4. Contact system administrator
5. Refer to technical documentation

## Additional Resources

- [NIST Cryptographic Standards](https://csrc.nist.gov/projects/cryptographic-standards-and-guidelines)
- [OWASP Cryptographic Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html)
- [Node.js Crypto Documentation](https://nodejs.org/api/crypto.html)
- [Supabase Security Best Practices](https://supabase.com/docs/guides/platform/security)
