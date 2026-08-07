# AWS Voice Services Quick Start Guide

Get started with AWS Transcribe and Polly for voice recognition and text-to-speech in minutes.

## Prerequisites

- AWS account with Transcribe and Polly enabled
- AWS credentials (Access Key ID and Secret Access Key)
- Node.js 18+ and npm installed

## Step 1: Install Dependencies

```bash
npm install @aws-sdk/client-transcribe-streaming @aws-sdk/client-polly
```

## Step 2: Configure AWS Credentials

Add to your `.env.local` file:

```env
AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE
AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
AWS_REGION=ap-south-1
```

## Step 3: Test Voice Recognition

Create a test page at `app/examples/aws-voice/page.tsx`:

```tsx
'use client';

import { useState } from 'react';
import { VoiceButton } from '@/components/ai/VoiceButton';

export default function VoiceTestPage() {
  const [transcript, setTranscript] = useState('');

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-4">AWS Voice Test</h1>
      
      <VoiceButton
        language="hi-IN"
        onTranscript={(text, isFinal) => {
          if (isFinal) {
            setTranscript(text);
          }
        }}
        showTranscript={true}
      />

      {transcript && (
        <div className="mt-4 p-4 bg-gray-100 rounded">
          <p className="font-semibold">Final Transcript:</p>
          <p>{transcript}</p>
        </div>
      )}
    </div>
  );
}
```

## Step 4: Test Text-to-Speech

Add TTS test to the same page:

```tsx
import { getVoiceService } from '@/lib/services/aws/voice-service-real';

export default function VoiceTestPage() {
  const [transcript, setTranscript] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);

  const handleSpeak = async () => {
    const voiceService = getVoiceService();
    setIsSpeaking(true);
    
    try {
      await voiceService.speak('नमस्ते, आपका स्वागत है', {
        language: 'hi-IN',
        rate: 1.0,
      });
    } catch (error) {
      console.error('TTS error:', error);
    } finally {
      setIsSpeaking(false);
    }
  };

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-4">AWS Voice Test</h1>
      
      {/* Voice Recognition */}
      <div className="mb-8">
        <h2 className="text-xl font-semibold mb-2">Speech-to-Text</h2>
        <VoiceButton
          language="hi-IN"
          onTranscript={(text, isFinal) => {
            if (isFinal) {
              setTranscript(text);
            }
          }}
          showTranscript={true}
        />
      </div>

      {/* Text-to-Speech */}
      <div>
        <h2 className="text-xl font-semibold mb-2">Text-to-Speech</h2>
        <button
          onClick={handleSpeak}
          disabled={isSpeaking}
          className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50"
        >
          {isSpeaking ? 'Speaking...' : 'Speak Hindi'}
        </button>
      </div>
    </div>
  );
}
```

## Step 5: Use Voice Input Field

Add voice input to any form:

```tsx
import { VoiceInputField } from '@/components/ai/VoiceInputField';

export default function MyForm() {
  const [productName, setProductName] = useState('');

  return (
    <form>
      <VoiceInputField
        value={productName}
        onChange={setProductName}
        language="hi-IN"
        placeholder="बोलें या टाइप करें..."
        label="Product Name"
      />
    </form>
  );
}
```

## Supported Languages

| Language | Code | Example Phrase |
|----------|------|----------------|
| Hindi | hi-IN | नमस्ते |
| English (India) | en-IN | Hello |
| Tamil | ta-IN | வணக்கம் |
| Telugu | te-IN | నమస్కారం |
| Marathi | mr-IN | नमस्कार |
| Bengali | bn-IN | নমস্কার |
| Gujarati | gu-IN | નમસ્તે |

## Common Use Cases

### 1. Voice-Enabled Invoice Creation

```tsx
import { VoiceInputField } from '@/components/ai/VoiceInputField';

export default function InvoiceForm() {
  const [customerName, setCustomerName] = useState('');
  const [amount, setAmount] = useState('');

  return (
    <div>
      <VoiceInputField
        value={customerName}
        onChange={setCustomerName}
        language="hi-IN"
        label="Customer Name"
        placeholder="ग्राहक का नाम बोलें"
      />
      
      <VoiceInputField
        value={amount}
        onChange={setAmount}
        language="hi-IN"
        type="number"
        label="Amount"
        placeholder="राशि बोलें"
      />
    </div>
  );
}
```

### 2. Voice Commands

```tsx
import { getVoiceService } from '@/lib/services/aws/voice-service-real';

const voiceService = getVoiceService();

// Listen for commands
await voiceService.startListening(
  {
    language: 'hi-IN',
    continuous: true,
  },
  (result) => {
    if (result.isFinal) {
      const command = result.transcript.toLowerCase();
      
      if (command.includes('bill banao')) {
        router.push('/sales/invoices/new');
      } else if (command.includes('stock check')) {
        router.push('/inventory/dashboard');
      }
    }
  }
);
```

### 3. Voice Feedback

```tsx
import { getVoiceService } from '@/lib/services/aws/voice-service-real';

const voiceService = getVoiceService();

// Provide voice confirmation
async function createInvoice(data: any) {
  try {
    await api.createInvoice(data);
    
    // Voice feedback in Hindi
    await voiceService.speak('बिल सफलतापूर्वक बनाया गया', {
      language: 'hi-IN',
    });
  } catch (error) {
    await voiceService.speak('त्रुटि हुई, कृपया पुनः प्रयास करें', {
      language: 'hi-IN',
    });
  }
}
```

## Troubleshooting

### Issue: "Microphone access denied"

**Solution**: Grant microphone permissions in browser settings

### Issue: "AWS credentials not configured"

**Solution**: Check `.env.local` file has correct AWS credentials

### Issue: "Language not supported"

**Solution**: Use full language codes (e.g., `hi-IN` not `hi`)

### Issue: Poor transcription accuracy

**Solutions**:
- Speak clearly and at moderate pace
- Reduce background noise
- Use a good quality microphone
- Ensure stable internet connection

## Cost Estimation

### Transcribe
- $0.024 per minute
- Example: 100 minutes/day = $2.40/day = $72/month

### Polly
- $4.00 per 1 million characters (Neural)
- Example: 10,000 characters/day = $0.04/day = $1.20/month

### Total Estimated Cost
- Light usage: ~$10-20/month
- Medium usage: ~$50-100/month
- Heavy usage: ~$200-300/month

## Next Steps

1. ✅ Test voice recognition with different languages
2. ✅ Test text-to-speech with various voices
3. ✅ Integrate voice input into your forms
4. ✅ Add voice commands for common actions
5. ✅ Monitor usage and costs in AWS Console
6. ✅ Enable feature flags for gradual rollout
7. ✅ Collect user feedback on voice accuracy

## Additional Resources

- [Full Documentation](./lib/services/aws/AWS_VOICE_README.md)
- [AWS Transcribe Docs](https://docs.aws.amazon.com/transcribe/)
- [AWS Polly Docs](https://docs.aws.amazon.com/polly/)
- [Voice Interface Guide](./VOICE_INTERFACE_QUICK_START.md)

## Support

For issues:
1. Check browser console for errors
2. Verify AWS credentials are correct
3. Check AWS service status
4. Review CloudWatch logs
5. Test with Web Speech API fallback

---

**Ready to go!** Start testing voice features in your ERP system. 🎤
