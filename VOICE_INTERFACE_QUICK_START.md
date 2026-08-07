# Voice Interface Quick Start Guide

## Overview

The Voice Interface system enables hands-free operation of the ERP system through voice commands in Hindi and English. This guide will help you get started quickly.

## Features

✅ Voice recognition in Hindi and English  
✅ Voice synthesis for feedback  
✅ Pre-registered business commands  
✅ Custom command registration  
✅ Visual feedback during voice input  
✅ Offline support (limited)

## Quick Start

### 1. Using Voice Button Component

The simplest way to add voice input to your application:

```tsx
import { VoiceButton } from '@/components/ai/VoiceButton';

function MyPage() {
  const handleTranscript = (transcript: string, isFinal: boolean) => {
    if (isFinal) {
      console.log('User said:', transcript);
      // Process the transcript
    }
  };

  return (
    <div>
      <h1>Voice Input Demo</h1>
      <VoiceButton
        onTranscript={handleTranscript}
        language="hi-IN"
        size="large"
        showTranscript={true}
      />
    </div>
  );
}
```

### 2. Using Voice Input Field

Add voice input to any text field:

```tsx
import { VoiceInputField } from '@/components/ai/VoiceInputField';
import { useState } from 'react';

function MyForm() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');

  return (
    <form>
      <VoiceInputField
        value={name}
        onChange={setName}
        label="Customer Name"
        placeholder="Enter or speak name"
        language="hi-IN"
        required
      />
      
      <VoiceInputField
        value={phone}
        onChange={setPhone}
        label="Phone Number"
        placeholder="Enter or speak phone"
        language="en-IN"
        type="tel"
      />
    </form>
  );
}
```

### 3. Using Voice Commands

Execute actions using voice:

```tsx
import { voiceInterface } from '@/lib/services/ai/voice-interface';

// Register a custom command
voiceInterface.registerCommand('open_reports', {
  pattern: /reports?\s+dikhao|show\s+reports?/i,
  action: async () => {
    window.location.href = '/reports';
  },
  description: 'Open reports page',
  languages: ['hi-IN', 'en-IN']
});

// Start listening for commands
await voiceInterface.startListening({
  language: 'hi-IN',
  continuous: false
});
```

### 4. Showing Voice Command Help

Display available commands to users:

```tsx
import { VoiceCommandHelp } from '@/components/ai/VoiceCommandHelp';
import { useState } from 'react';

function MyPage() {
  const [showHelp, setShowHelp] = useState(false);

  return (
    <>
      <button onClick={() => setShowHelp(true)}>
        Show Voice Commands
      </button>
      
      <VoiceCommandHelp
        isOpen={showHelp}
        onClose={() => setShowHelp(false)}
        language="hi-IN"
      />
    </>
  );
}
```

## Default Voice Commands

### Hindi Commands
- **"बिल बनाओ"** - Create new invoice
- **"कितना स्टॉक है"** - Check stock levels
- **"आज का सेल"** - Show today's sales
- **"पेमेंट रिकॉर्ड करो"** - Record payment
- **"ग्राहक सूची"** - Show customer list

### English Commands
- **"create invoice"** - Create new invoice
- **"check stock"** - Check stock levels
- **"today sales"** - Show today's sales
- **"record payment"** - Record payment
- **"customer list"** - Show customer list

### Hinglish Commands
- **"bill banao"** - Create invoice
- **"stock check karo"** - Check stock
- **"aaj ka sale dikhao"** - Show today's sales

## Advanced Usage

### Custom Voice Callbacks

```tsx
import { voiceInterface } from '@/lib/services/ai/voice-interface';

voiceInterface.setCallbacks({
  onResult: (result) => {
    console.log('Transcript:', result.transcript);
    console.log('Confidence:', result.confidence);
    console.log('Is Final:', result.isFinal);
  },
  onError: (error) => {
    console.error('Voice error:', error);
    // Show error to user
  },
  onEnd: () => {
    console.log('Voice input ended');
    // Update UI
  }
});
```

### Voice Synthesis

```tsx
import { voiceInterface } from '@/lib/services/ai/voice-interface';

// Speak in Hindi
await voiceInterface.speak('बिल बन गया', {
  language: 'hi-IN',
  rate: 1.0,
  pitch: 1.0,
  volume: 1.0
});

// Speak in English
await voiceInterface.speak('Invoice created successfully', {
  language: 'en-IN'
});
```

### Checking Browser Support

```tsx
import { voiceInterface } from '@/lib/services/ai/voice-interface';

if (voiceInterface.isRecognitionSupported()) {
  console.log('Voice recognition is supported');
} else {
  console.log('Voice recognition is not supported');
  // Show alternative input method
}

if (voiceInterface.isSynthesisSupported()) {
  console.log('Voice synthesis is supported');
}
```

## Browser Compatibility

| Browser | Recognition | Synthesis |
|---------|------------|-----------|
| Chrome  | ✅ Full    | ✅ Full   |
| Edge    | ✅ Full    | ✅ Full   |
| Safari  | ✅ Full    | ✅ Full   |
| Firefox | ⚠️ Limited | ✅ Full   |
| IE      | ❌ None    | ❌ None   |

## Best Practices

### For Users
1. Speak clearly at a moderate pace
2. Use in a quiet environment
3. Grant microphone permission when prompted
4. Use one language per command

### For Developers
1. Always provide visual feedback during voice input
2. Implement error handling for all voice operations
3. Provide alternative input methods (keyboard, touch)
4. Test with various accents and speech patterns
5. Inform users about microphone usage

## Troubleshooting

### Microphone Not Working
- Check browser permissions
- Ensure HTTPS connection
- Verify microphone is connected

### Low Recognition Accuracy
- Speak more clearly
- Reduce background noise
- Check microphone quality
- Try different browser

### Commands Not Recognized
- Check command patterns
- Verify language setting
- Speak exact phrases from help

## Security & Privacy

- Voice data is processed by browser's speech engine
- No audio is stored on servers
- Transcripts are processed in memory only
- Users must grant microphone permission
- Use HTTPS for all voice-enabled pages

## Next Steps

1. Read the full [Voice Interface README](./lib/services/ai/VOICE_INTERFACE_README.md)
2. Explore the [example implementations](./app/examples/voice)
3. Register custom commands for your workflows
4. Test with real users in different environments

## Support

For issues or questions:
- Check browser console for errors
- Verify microphone permissions
- Test with different browsers
- Review command patterns

## Requirements Satisfied

This implementation satisfies:
- ✅ Requirement 18.1: Voice input for all text fields
- ✅ Requirement 18.2: Hindi and English voice recognition
- ✅ Requirement 18.3: Voice feedback for actions
- ✅ Requirement 18.4: Text-to-speech support
- ✅ Requirement 18.5: Command validation and error handling
- ✅ Requirement 18.6: Visual feedback during voice input
