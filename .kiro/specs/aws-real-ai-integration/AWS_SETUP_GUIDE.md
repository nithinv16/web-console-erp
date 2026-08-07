# AWS Setup Guide for Real AI Integration

## What You Have

✅ **AWS Access Key ID**: `AKIAUSJEUKEFFCBDOE76`
✅ **AWS Bedrock API Key**: Already configured
✅ **AWS Region**: us-east-1

## What You Need to Get

### 1. AWS Secret Access Key (CRITICAL - Missing)

You have the Access Key ID, but you need the **Secret Access Key** that was shown when you created this access key.

**How to get it:**

#### Option A: If you saved it when creating the key
- Look for a downloaded CSV file or saved credentials from when you created the IAM user
- The file is usually named `credentials.csv` or `accessKeys.csv`

#### Option B: If you lost it (Most Common)
**You CANNOT retrieve the old secret key.** You must create a new access key:

1. Go to AWS Console: https://console.aws.amazon.com/
2. Navigate to **IAM** → **Users**
3. Click on your IAM user
4. Go to **Security credentials** tab
5. Under "Access keys", click **Create access key**
6. Choose use case: **Application running outside AWS**
7. **IMPORTANT**: Download the CSV file or copy both:
   - Access Key ID
   - Secret Access Key (you'll never see this again!)
8. Delete the old access key (`AKIAUSJEUKEFFCBDOE76`) if you create a new one

### 2. Enable Required AWS Services

You need to enable these services in your AWS account:

#### Step-by-Step Service Enablement:

**A. AWS Bedrock** (You already have this ✓)
- Already configured with your API key

**B. AWS Translate**
1. Go to: https://console.aws.amazon.com/translate/
2. Click "Get started" if it's your first time
3. No additional setup needed - pay per use

**C. AWS Transcribe**
1. Go to: https://console.aws.amazon.com/transcribe/
2. Click "Get started"
3. Enable for Indian languages: Hindi (hi-IN), Tamil (ta-IN), Telugu (te-IN)

**D. AWS Polly**
1. Go to: https://console.aws.amazon.com/polly/
2. Click "Get started"
3. Test with Hindi voice "Aditi" or English-Indian voice "Kajal"

**E. AWS Comprehend**
1. Go to: https://console.aws.amazon.com/comprehend/
2. Click "Get started"
3. No additional setup needed

**F. AWS SageMaker** (Optional - for custom models)
1. Go to: https://console.aws.amazon.com/sagemaker/
2. Click "Get started"
3. **Note**: This is more expensive - start without it

**G. AWS Forecast** (Optional - for demand forecasting)
1. Go to: https://console.aws.amazon.com/forecast/
2. Click "Get started"
3. **Note**: This is more expensive - start without it

### 3. Set Up IAM Permissions

Your IAM user needs permissions for all these services.

**Create a Policy:**

1. Go to **IAM** → **Policies** → **Create policy**
2. Click **JSON** tab
3. Paste this policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "bedrock:InvokeModel",
        "bedrock:InvokeModelWithResponseStream",
        "translate:TranslateText",
        "translate:TranslateDocument",
        "transcribe:StartStreamTranscription",
        "transcribe:StartTranscriptionJob",
        "polly:SynthesizeSpeech",
        "comprehend:DetectEntities",
        "comprehend:DetectSentiment",
        "comprehend:DetectKeyPhrases",
        "s3:GetObject",
        "s3:PutObject",
        "s3:ListBucket",
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:Query",
        "dynamodb:Scan",
        "cloudwatch:PutMetricData",
        "logs:CreateLogGroup",
        "logs:CreateLogStream",
        "logs:PutLogEvents"
      ],
      "Resource": "*"
    }
  ]
}
```

4. Name it: `ERP-AI-Services-Policy`
5. Click **Create policy**

**Attach Policy to Your User:**

1. Go to **IAM** → **Users** → Select your user
2. Click **Add permissions** → **Attach policies directly**
3. Search for `ERP-AI-Services-Policy`
4. Click **Add permissions**

### 4. Set Up S3 Bucket (for ML models and data)

1. Go to: https://s3.console.aws.amazon.com/
2. Click **Create bucket**
3. Bucket name: `your-company-erp-ai-data` (must be globally unique)
4. Region: **us-east-1** (same as your other services)
5. Block all public access: **Enabled** (keep it private)
6. Click **Create bucket**

### 5. Set Up DynamoDB Table (for AI cache)

1. Go to: https://console.aws.amazon.com/dynamodb/
2. Click **Create table**
3. Table name: `erp-ai-cache`
4. Partition key: `` (String)
5. Sort key: Leave empty
6. Table settings: **On-demand** (pay per request)
7. Enable TTL:
   - Attribute name: `ttl`
8. Click **Create table**

### 6. Set Up Redis (Optional but Recommended)

**Option A: AWS ElastiCache (Managed Redis)**
1. Go to: https://console.aws.amazon.com/elasticache/
2. Click **Create** → **Redis cluster**
3. Cluster mode: **Disabled**
4. Node type: **cache.t3.micro** (cheapest for testing)
5. Number of replicas: **0** (for testing)
6. Click **Create**
7. **Note**: This costs ~$12/month

**Option B: Use Upstash Redis (Free tier available)**
1. Go to: https://upstash.com/
2. Sign up for free account
3. Create Redis database
4. Get connection URL
5. **Recommended for testing**

## Complete Environment Variables

Once you have everything, create a `.env.local` file:

```env
# AWS Core Credentials
AWS_ACCESS_KEY_ID=YOUR_AWS_ACCESS_KEY_ID
AWS_SECRET_ACCESS_KEY=your_secret_key_here  # GET THIS!
AWS_REGION=us-east-1

# AWS Bedrock (You already have this)
AWS_BEDROCK_API_KEY=YOUR_AWS_BEDROCK_API_KEY
AWS_BEDROCK_REGION=us-east-1
AWS_BEDROCK_MODEL_ID=openai.gpt-oss-120b-1:0
AWS_BEDROCK_ENDPOINT=https://bedrock-runtime.us-east-1.amazonaws.com

# AWS S3
AWS_S3_BUCKET=your-company-erp-ai-data

# AWS DynamoDB
AWS_DYNAMODB_CACHE_TABLE=erp-ai-cache

# Redis (Choose one)
# Option A: ElastiCache
REDIS_HOST=your-elasticache-endpoint.cache.amazonaws.com
REDIS_PORT=6379

# Option B: Upstash (Recommended for testing)
REDIS_URL=redis://default:your_password@your-endpoint.upstash.io:6379

# Cost Controls
AWS_AI_DAILY_BUDGET=10  # $10 per day
AWS_AI_MONTHLY_BUDGET=300  # $300 per month
AWS_AI_ALERT_THRESHOLD=0.8  # Alert at 80% of budget
```

## Estimated Costs

### Phase 1: Start with Bedrock Only (What you have)
- **AWS Bedrock (GPT-4)**: ~$0.02 per 1K tokens
- **Estimated**: $50-100/month for moderate usage
- **With caching**: $20-40/month

### Phase 2: Add Basic Services
- **AWS Translate**: $15 per million characters
- **AWS Transcribe**: $0.024 per minute
- **AWS Polly**: $4 per million characters
- **Estimated additional**: $30-50/month

### Phase 3: Add ML Services (Optional)
- **AWS SageMaker**: $0.05-0.50 per hour (endpoint)
- **AWS Forecast**: $0.60 per 1K forecasts
- **Estimated additional**: $100-200/month

### Total Estimated Monthly Cost:
- **Minimal (Bedrock only)**: $20-40/month
- **Basic (Bedrock + Translation + Voice)**: $50-90/month
- **Full (All services)**: $150-300/month

## Testing Your Setup

Once you have the credentials, test with this command:

```bash
# Test AWS CLI access
aws sts get-caller-identity --profile default

# Expected output:
# {
#     "UserId": "AIDAXXXXXXXXXXXXXXXXX",
#     "Account": "123456789012",
#     "Arn": "arn:aws:iam::123456789012:user/your-username"
# }
```

## Security Best Practices

1. **Never commit credentials to Git**
   - Add `.env.local` to `.gitignore`
   - Use environment variables in production

2. **Use IAM roles in production**
   - For EC2/ECS: Use instance roles
   - For Lambda: Use execution roles

3. **Enable MFA on your AWS account**
   - Go to IAM → Users → Security credentials
   - Enable MFA device

4. **Rotate access keys regularly**
   - Every 90 days recommended
   - AWS will warn you about old keys

5. **Monitor costs**
   - Set up AWS Budgets: https://console.aws.amazon.com/billing/home#/budgets
   - Create alert at $50, $100, $200

## Next Steps

1. ✅ Get your AWS Secret Access Key
2. ✅ Enable required AWS services (Translate, Transcribe, Polly, Comprehend)
3. ✅ Set up IAM permissions
4. ✅ Create S3 bucket and DynamoDB table
5. ✅ Set up Redis (Upstash recommended for testing)
6. ✅ Configure environment variables
7. ✅ Test AWS access
8. ✅ Review the design document
9. ✅ Start implementation

## Troubleshooting

### "Access Denied" errors
- Check IAM permissions are attached to your user
- Verify the service is enabled in your region
- Ensure your access key is active

### "Invalid credentials" errors
- Double-check AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY
- Make sure there are no extra spaces or quotes
- Try creating a new access key

### High costs
- Check CloudWatch metrics for usage
- Implement caching (reduces costs by 70%+)
- Use batch processing where possible
- Set up billing alerts

## Support

If you need help:
1. Check AWS documentation: https://docs.aws.amazon.com/
2. AWS Support (if you have a support plan)
3. AWS Forums: https://forums.aws.amazon.com/
4. Stack Overflow: Tag with `amazon-web-services`

---

**IMPORTANT**: Once you have your AWS Secret Access Key, we can proceed with the implementation!
