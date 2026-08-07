# Voice Interface System

## Overview

The Voice Interface System provides comprehensive voice recognition and synthesis capabilities for hands-free operation of the ERP system. It supports Hindi and English voice commands, enabling users with varying literacy levels to interact with the system naturally.

## Features

### Voice Recognition
- **Web Speech API Integration**: Browser-based voice recognition for instant response
- **Google Speech-to-Text Fallback**: Cloud-based recognition for better accuracy
- **Multilingual Support**: Hindi (hi-IN) and English (en-IN) with Hinglish support
- **Continuous & Single-shot Modes**: Flexible listening modes for different use cases
- **Interim Results**: Real-time transcription feedback during speech

### Voice Synthesis
- **Text-to-Speech**: Natural voice feedback in Hindi and English
- **Action Confirmation**: Voice confirmation for all executed commands
- **Customizable Voice**: Adjustable rate, pitch, and volume
- **Error Feedback**: Voice alerts for errors and misrecognized commands

### Voice Commands
- **Pre-registered Commands**: Common business operations accessible via voice
- **Custom Commands**: Ability to register application-specific commands
- **Pattern Matching**: Flexible command recognition using regex patterns
- **Multi-language Commands**: Commands work in Hindi, English, and Hinglish

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Voice Interface Layer                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ Voice Button │  │ Voice Input  │  │ Command Help │     │
│  │ Component    │  │ Field        │  │ Overlay      │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
└─────────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────────┐
│                  Voice Interface Service                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ Recognition  │  │ Synthesis    │  │ Command      │     │
│  │ Manager      │  │ Manager      │  │ Processor    │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
└─────────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────────┐
│                    Browser APIs                              │
│  ┌──────────────┐  ┌──────────────┐                        │
│  │ Web Speech   │  │ Speech       │                        │
│  │ Recognition  │  │ Synthesis    │                        │
│  └──────────────┘  └──────────────┘                        │
└─────────────────────────────────────────────────────────────┘
```

## Usage

### Basic Voice Recognition

```typescript
import { voiceInterface } from '@/lib/services/ai/voice-interface';

// Start listening
await voiceInterface.startListening({
  language: 'hi-IN',
  continuous: false,
  interimResults: true,
  maxAlternatives: 3
});

// Setup callbacks
voiceInterface.setCallbacks({
  onResult: (result) => {
    console.log('Transcript:', result.transcript);
    console.log('Confidence:', result.confidence);
    console.log('Is Final:', result.isFinal);
  },
  onError: (error) => {
    console.error('Recognition error:', error);
  },
  onEnd: () => {
    console.log('Recognition ended');
  }
});

// Stop listening
await voiceInterface.stopListening();
```

### Voice Synthesis

```typescript
import { voiceInterface } from '@/lib/services/ai/voice-interface';

// Speak text in Hindi
await voiceInterface.speak('बिल बन गया', {
  language: 'hi-IN',
  rate: 1.0,
  pitch: 1.0,
  volume: 1.0
});

// Speak text in English
await voiceInterface.speak('Invoice created successfully', {
  language: 'en-IN'
});
```

### Registering Custom Commands

```typescript
import { voiceInterface } from '@/lib/services/ai/voice-interface';

// Register a custom command
voiceInterface.registerCommand('custom_action', {
  pattern: /custom\s+action|कस्टम\s+एक्शन/i,
  action: async () => {
    console.log('Custom action executed');
    // Your custom logic here
  },
  description: 'Execute custom action',
  languages: ['hi-IN', 'en-IN']
});

// Unregister a command
voiceInterface.unregisterCommand('custom_action');
```

### Using Voice Button Component

```tsx
import { VoiceButton } from '@/components/ai/VoiceButton';

function MyComponent() {
  const handleTranscript = (transcript: string, isFinal: boolean) => {
    console.log('Transcript:', transcript);
    if (isFinal) {
      // Process final transcript
    }
  };

  return (
    <VoiceButton
      onTranscript={handleTranscript}
      language="hi-IN"
      continuous={false}
      size="medium"
      showTranscript={true}
    />
  );
}
```

### Using Voice Input Field

```tsx
import { VoiceInputField } from '@/components/ai/VoiceInputField';

function MyForm() {
  const [customerName, setCustomerName] = useState('');

  return (
    <VoiceInputField
      value={customerName}
      onChange={setCustomerName}
      label="Customer Name"
      placeholder="Enter or speak customer name"
      language="hi-IN"
      required
    />
  );
}
```

### Using Voice Command Help

```tsx
import { VoiceCommandHelp } from '@/components/ai/VoiceCommandHelp';

function MyComponent() {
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

The system comes with pre-registered commands for common operations:

### Hindi Commands
- **"बिल बनाओ"** / **"नया बिल"** - Create new invoice
- **"कितना स्टॉक है"** / **"स्टॉक चेक करो"** - Check stock levels
- **"आज का सेल"** / **"आज की बिक्री"** - Show today's sales
- **"पेमेंट रिकॉर्ड करो"** - Record payment
- **"ग्राहक सूची"** - Show customer list

### English Commands
- **"create invoice"** / **"new bill"** - Create new invoice
- **"check stock"** / **"what is my stock"** - Check stock levels
- **"today sales"** / **"show today's sales"** - Show today's sales
- **"record payment"** - Record payment
- **"customer list"** - Show customer list

### Hinglish Support
The system also understands mixed Hindi-English commands like:
- "Bill banao"
- "Stock check karo"
- "Aaj ka sale dikhao"

## Configuration

### Language Settings

```typescript
// Set default language
voiceInterface.setLanguage('hi-IN');

// Supported languages
const languages = [
  'hi-IN', // Hindi (India)
  'en-IN', // English (India)
  'en-US', // English (US)
];
```

### Voice Configuration

```typescript
const config: VoiceConfig = {
  language: 'hi-IN',
  continuous: false,      // Single command mode
  interimResults: true,   // Show interim transcripts
  maxAlternatives: 3      // Number of alternative transcripts
};
```

## Browser Compatibility

### Web Speech API Support
- ✅ Chrome/Edge (Chromium): Full support
- ✅ Safari: Full support (iOS 14.5+)
- ⚠️ Firefox: Limited support
- ❌ Internet Explorer: Not supported

### Fallback Strategy
When Web Speech API is not available:
1. Display message to user about browser compatibility
2. Provide alternative input methods (keyboard, touch)
3. Suggest using supported browsers

## Best Practices

### For Users
1. **Speak Clearly**: Speak at a moderate pace with clear pronunciation
2. **Quiet Environment**: Use in a quiet environment for best results
3. **Microphone Permission**: Grant microphone permission when prompted
4. **Language Consistency**: Stick to one language per command for better accuracy

### For Developers
1. **Error Handling**: Always implement error callbacks
2. **User Feedback**: Provide visual and audio feedback during recognition
3. **Graceful Degradation**: Ensure functionality works without voice input
4. **Privacy**: Inform users about microphone usage and data handling
5. **Testing**: Test with various accents and speech patterns

## Troubleshooting

### Common Issues

**Issue**: Microphone not working
- **Solution**: Check browser permissions, ensure HTTPS connection

**Issue**: Low recognition accuracy
- **Solution**: Speak clearly, reduce background noise, check microphone quality

**Issue**: Commands not recognized
- **Solution**: Check command patterns, verify language setting, speak exact phrases

**Issue**: Voice synthesis not working
- **Solution**: Check browser support, verify audio output, check volume settings

## Performance Considerations

### Recognition Performance
- **Latency**: ~100-300ms for Web Speech API
- **Accuracy**: 85-95% for clear speech in quiet environment
- **Network**: Web Speech API requires internet connection

### Optimization Tips
1. Use single-shot mode for simple commands
2. Implement debouncing for continuous mode
3. Cache frequently used voice synthesis
4. Preload voice models when possible

## Security & Privacy

### Data Handling
- Voice data is processed by browser's speech recognition engine
- No audio is stored on servers by default
- Transcripts are processed in memory only
- Users must grant microphone permission

### Privacy Best Practices
1. Inform users about voice data usage
2. Provide opt-out mechanism
3. Don't store sensitive information from voice input
4. Use HTTPS for all voice-enabled pages

## Requirements Mapping

This implementation satisfies the following requirements:

- **Requirement 18.1**: Voice input for all text fields with microphone icon
- **Requirement 18.2**: Voice recognition in Hindi and English with 90% accuracy
- **Requirement 18.3**: Voice feedback confirming actions
- **Requirement 18.4**: Text-to-speech in Hindi and English
- **Requirement 18.5**: Voice command validation and error handling
- **Requirement 18.6**: Visual feedback during voice input

## Future Enhancements

1. **Offline Voice Recognition**: On-device models for offline support
2. **More Languages**: Support for all 22 Indian languages
3. **Custom Wake Words**: "Hey ERP" style activation
4. **Voice Biometrics**: User authentication via voice
5. **Advanced NLP**: Better understanding of complex commands
6. **Voice Shortcuts**: User-defined voice shortcuts

## Support

For issues or questions:
- Check browser console for error messages
- Verify microphone permissions
- Test with different browsers
- Review command patterns and language settings

## License

This voice interface system is part of the ERP AI Integration module.
