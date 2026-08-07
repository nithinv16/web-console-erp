# Guided Workflows and Onboarding System

Complete implementation of interactive tutorials, onboarding wizard, contextual help, video library, and virtual assistant for the AI-powered ERP system.

## Overview

The Guided Workflows system provides comprehensive assistance to users learning the ERP system through:

1. **Interactive Tutorials** - Step-by-step guided tours with animated highlights
2. **Onboarding Wizard** - 5-step setup process for new users
3. **Contextual Help** - Smart help that detects user confusion
4. **Video Tutorial Library** - Real Indian business scenario videos
5. **Virtual Assistant** - Proactive daily tips and adaptive guidance

## Requirements Covered

- **19.1, 19.2**: Interactive tutorials with step-by-step instructions
- **19.3, 19.4**: Contextual help that detects user confusion
- **19.5**: Video tutorials in Hindi and English
- **19.6**: Virtual assistant with daily tips
- **28.1, 28.2**: 5-step onboarding wizard with optional steps
- **28.4**: Sample data for exploration
- **28.5**: Video tutorials showing real scenarios
- **28.6**: Virtual assistant adapting to user skill level
- **28.7**: Milestone celebrations

## Architecture

### Core Service: GuidedWorkflows

```typescript
import { guidedWorkflows } from '@/lib/services/ai/guided-workflows';

// Start a tutorial
const tutorial = await guidedWorkflows.startTutorial('create-invoice-hi', userId);

// Get next step
const step = await guidedWorkflows.getNextStep(userId, tutorialId);

// Mark step complete
await guidedWorkflows.markStepComplete(userId, tutorialId, stepId);

// Get contextual help
const help = guidedWorkflows.getContextualHelp('dashboard', 'hi');

// Track user activity (detects confusion)
await guidedWorkflows.trackUserActivity(userId, screenId, 'interaction');
```

### Virtual Assistant Service

```typescript
import { virtualAssistant } from '@/lib/services/ai/virtual-assistant';

// Get daily tip
const tip = await virtualAssistant.getDailyTip(userId, registrationDate, 'hi');

// Assess skill level
const skillLevel = await virtualAssistant.assessSkillLevel(userId, {
  completedTasks: ['create-invoice', 'add-product'],
  timeSpentOnTasks: { 'create-invoice': 120 },
  errorsEncountered: [],
  helpRequestsCount: 2
});

// Generate proactive guidance
const guidance = await virtualAssistant.generateProactiveGuidance(
  userId,
  {
    currentScreen: 'invoice-create',
    recentActions: [],
    timeOnScreen: 120
  },
  'hi'
);

// Get personalized recommendations
const recommendations = await virtualAssistant.getPersonalizedRecommendations(userId, 'hi');
```

## Components

### 1. TutorialOverlay

Interactive tutorial overlay with animated highlights and step-by-step guidance.

```tsx
import { TutorialOverlay } from '@/components/ai';

<TutorialOverlay
  tutorial={tutorial}
  currentStepIndex={0}
  onStepComplete={(stepId) => console.log('Step completed:', stepId)}
  onSkipStep={(stepId) => console.log('Step skipped:', stepId)}
  onClose={() => console.log('Tutorial closed')}
  onComplete={() => console.log('Tutorial completed')}
/>
```

**Features:**
- Animated arrows pointing to target elements
- Pulse animation on highlighted elements
- Progress bar showing completion
- Video links for detailed guides
- Skip and back navigation
- Dark overlay with highlighted element

### 2. OnboardingWizard

5-step onboarding wizard for new users.

```tsx
import { OnboardingWizard } from '@/components/ai';

<OnboardingWizard
  language="hi"
  onComplete={() => console.log('Onboarding complete')}
  onSkip={() => console.log('Onboarding skipped')}
  onStepComplete={(stepId, data) => console.log('Step:', stepId, data)}
/>
```

**Steps:**
1. Business Details (required)
2. Add Products (required, can use sample data)
3. Add Customers (optional, can use sample data)
4. Create First Invoice (required)
5. Setup GST (optional)

**Features:**
- Optional steps can be skipped
- Sample data loading option
- Progress indicator with step numbers
- Milestone celebrations (confetti animation)
- Completion celebration screen

### 3. ContextualHelp

Smart help button that detects user confusion and offers assistance.

```tsx
import { ContextualHelp } from '@/components/ai';

<ContextualHelp
  screenId="dashboard"
  language="hi"
  userId={userId}
/>
```

**Features:**
- Floating help button (bottom-right)
- Auto-help after 30 seconds of inactivity
- Context-specific help content
- Quick tips and video tutorials
- Related tutorial suggestions
- Activity tracking to detect confusion

### 4. VideoTutorialLibrary

Library of video tutorials in Hindi and English.

```tsx
import { VideoTutorialLibrary } from '@/components/ai';

<VideoTutorialLibrary
  language="hi"
  onVideoComplete={(videoId) => console.log('Video completed:', videoId)}
  completedVideos={['create-invoice-hi']}
/>
```

**Features:**
- Search and filter by category
- Real Indian business scenarios
- Duration and view count display
- Completion tracking
- Video player modal
- Thumbnail previews

### 5. VirtualAssistant

Proactive virtual assistant with daily tips and guidance.

```tsx
import { VirtualAssistant } from '@/components/ai';

<VirtualAssistant
  userId={userId}
  registrationDate={new Date('2024-01-01')}
  language="hi"
  currentScreen="dashboard"
/>
```

**Features:**
- Daily tips for first 7 days
- Proactive guidance based on context
- Personalized recommendations
- Skill level adaptation
- Dismissible notifications
- Helpful links and actions

### 6. TutorialList

Browse and search all available tutorials.

```tsx
import { TutorialList } from '@/components/ai';

<TutorialList
  tutorials={tutorials}
  completedTutorials={['create-invoice-hi']}
  onStartTutorial={(tutorialId) => console.log('Starting:', tutorialId)}
  language="hi"
/>
```

**Features:**
- Category filtering
- Search functionality
- Completion status
- Tutorial cards with metadata
- Organized by category

## Tutorial System

### Creating Custom Tutorials

Tutorials are defined in the `GuidedWorkflows` service:

```typescript
const tutorial: Tutorial = {
  id: 'my-tutorial-hi',
  title: 'मेरा ट्यूटोरियल',
  description: 'विवरण',
  estimatedTime: 5,
  category: 'sales',
  priority: 1,
  language: 'hi',
  tags: ['sales', 'beginner'],
  steps: [
    {
      id: 'step-1',
      title: 'पहला कदम',
      description: 'विवरण',
      targetElement: '[data-tutorial="my-element"]',
      action: 'click',
      helpText: 'मदद टेक्स्ट'
    }
  ]
};
```

### Tutorial Actions

- `highlight` - Just highlight the element
- `click` - Wait for user to click
- `input` - Wait for user to enter data
- `wait` - Wait for specified duration
- `navigate` - Navigate to another page

### Adding Data Attributes

Add `data-tutorial` attributes to elements you want to highlight:

```tsx
<button data-tutorial="new-invoice-btn">
  New Invoice
</button>
```

## Contextual Help System

### Adding Help Content

Help content is defined per screen:

```typescript
guidedWorkflows.setContextualHelp('my-screen', 'hi', {
  screenId: 'my-screen',
  language: 'hi',
  title: 'मदद शीर्षक',
  content: 'मदद सामग्री',
  relatedTutorials: ['tutorial-id'],
  quickTips: ['टिप 1', 'टिप 2'],
  videoUrl: '/tutorials/video.mp4'
});
```

### Inactivity Detection

The system automatically detects when users are stuck:
- Tracks user interactions (mouse, keyboard, scroll)
- Triggers help offer after 30 seconds of inactivity
- Suggests relevant tutorials based on current screen

## Virtual Assistant

### Daily Tips Schedule

The virtual assistant sends daily tips for the first 7 days:

**Day 1**: Welcome and create first invoice  
**Day 2**: Add products to catalog  
**Day 3**: Add customers  
**Day 4**: Payment tracking  
**Day 5**: Stock management  
**Day 6**: View reports  
**Day 7**: Congratulations and GST setup

### Skill Level Assessment

The system assesses user skill level based on:
- Number of completed tasks
- Time spent on each task
- Errors encountered
- Help requests count

Skill levels:
- **Beginner**: < 10 tasks, frequent help requests
- **Intermediate**: 10-20 tasks, occasional help
- **Advanced**: > 20 tasks, minimal help

### Proactive Guidance

The assistant provides context-aware guidance:
- Stuck on invoice creation → Offer tutorial
- No products added → Suggest adding products
- Struggling with GST → Provide GST guide

## Multilingual Support

All components support Hindi and English:

```tsx
// Hindi
<TutorialList language="hi" />

// English
<TutorialList language="en" />
```

Tutorial content, help text, and tips are available in both languages.

## Integration Example

Complete integration in a page:

```tsx
'use client';

import { useState, useEffect } from 'react';
import {
  TutorialOverlay,
  OnboardingWizard,
  ContextualHelp,
  VirtualAssistant
} from '@/components/ai';
import { guidedWorkflows } from '@/lib/services/ai/guided-workflows';

export default function DashboardPage() {
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [currentTutorial, setCurrentTutorial] = useState(null);
  const [currentStep, setCurrentStep] = useState(0);
  
  const userId = 'user-123';
  const registrationDate = new Date('2024-01-01');

  // Check if user needs onboarding
  useEffect(() => {
    const progress = guidedWorkflows.getOnboardingProgress(userId);
    if (!progress || !progress.businessSetup) {
      setShowOnboarding(true);
    }
  }, []);

  const handleStartTutorial = async (tutorialId: string) => {
    const tutorial = await guidedWorkflows.startTutorial(tutorialId, userId);
    setCurrentTutorial(tutorial);
    setCurrentStep(0);
  };

  return (
    <div>
      {/* Your page content */}
      <h1 data-tutorial="dashboard-title">Dashboard</h1>
      
      {/* Contextual Help */}
      <ContextualHelp
        screenId="dashboard"
        language="hi"
        userId={userId}
      />

      {/* Virtual Assistant */}
      <VirtualAssistant
        userId={userId}
        registrationDate={registrationDate}
        language="hi"
        currentScreen="dashboard"
      />

      {/* Onboarding Wizard */}
      {showOnboarding && (
        <OnboardingWizard
          language="hi"
          onComplete={() => setShowOnboarding(false)}
          onSkip={() => setShowOnboarding(false)}
          onStepComplete={(stepId, data) => {
            console.log('Step completed:', stepId, data);
          }}
        />
      )}

      {/* Tutorial Overlay */}
      {currentTutorial && (
        <TutorialOverlay
          tutorial={currentTutorial}
          currentStepIndex={currentStep}
          onStepComplete={(stepId) => {
            guidedWorkflows.markStepComplete(userId, currentTutorial.id, stepId);
            setCurrentStep(currentStep + 1);
          }}
          onSkipStep={(stepId) => {
            guidedWorkflows.skipStep(userId, currentTutorial.id, stepId);
            setCurrentStep(currentStep + 1);
          }}
          onClose={() => setCurrentTutorial(null)}
          onComplete={() => {
            guidedWorkflows.markTutorialComplete(userId, currentTutorial.id);
            setCurrentTutorial(null);
          }}
        />
      )}
    </div>
  );
}
```

## Best Practices

### 1. Tutorial Design

- Keep tutorials short (< 7 steps)
- Use clear, simple language
- Provide visual feedback
- Allow skipping optional steps
- Test with real users

### 2. Help Content

- Write context-specific help
- Include quick tips
- Link to video tutorials
- Keep content updated
- Use user's language

### 3. Virtual Assistant

- Don't interrupt advanced users
- Provide actionable guidance
- Adapt to user skill level
- Track user progress
- Celebrate achievements

### 4. Accessibility

- Ensure keyboard navigation
- Provide screen reader support
- Use high contrast colors
- Make dismissible notifications
- Test with assistive technologies

## Testing

```typescript
// Test tutorial system
const tutorial = await guidedWorkflows.startTutorial('create-invoice-hi', 'test-user');
expect(tutorial).toBeDefined();
expect(tutorial.steps.length).toBeGreaterThan(0);

// Test virtual assistant
const tip = await virtualAssistant.getDailyTip('test-user', new Date(), 'hi');
expect(tip).toBeDefined();
expect(tip.day).toBe(1);

// Test skill assessment
const skillLevel = await virtualAssistant.assessSkillLevel('test-user', {
  completedTasks: ['task1', 'task2'],
  timeSpentOnTasks: { task1: 60, task2: 120 },
  errorsEncountered: [],
  helpRequestsCount: 1
});
expect(skillLevel.level).toBe('beginner');
```

## Performance Considerations

- Tutorials load on-demand
- Help content cached in memory
- Activity tracking throttled
- Video thumbnails lazy-loaded
- Minimal re-renders with React.memo

## Future Enhancements

1. **AI-Generated Help**: Use LLM to generate context-specific help
2. **Voice Tutorials**: Audio narration for tutorials
3. **Interactive Simulations**: Practice mode with fake data
4. **Progress Analytics**: Track user learning patterns
5. **Gamification**: Badges and achievements for completing tutorials
6. **Community Help**: User-generated tutorials and tips
7. **A/B Testing**: Test different tutorial approaches
8. **Localization**: Support for all 22 Indian languages

## Support

For issues or questions:
- Check the tutorial library for guides
- Use contextual help on any screen
- Contact support with specific error messages
- Review video tutorials for detailed walkthroughs

## License

Part of the AI-powered ERP system for Indian MSMEs.
