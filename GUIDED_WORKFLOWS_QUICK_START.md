# Guided Workflows Quick Start Guide

Quick guide to implementing interactive tutorials, onboarding, and virtual assistant in your ERP application.

## Installation

All components are already included in the project. No additional installation needed.

## Quick Setup (5 minutes)

### 1. Add Onboarding to Your App

```tsx
// app/layout.tsx or app/page.tsx
'use client';

import { useState, useEffect } from 'react';
import { OnboardingWizard } from '@/components/ai';

export default function RootLayout({ children }) {
  const [showOnboarding, setShowOnboarding] = useState(false);
  
  useEffect(() => {
    // Check if user is new (implement your logic)
    const isNewUser = !localStorage.getItem('onboarding_completed');
    setShowOnboarding(isNewUser);
  }, []);

  return (
    <html>
      <body>
        {children}
        
        {showOnboarding && (
          <OnboardingWizard
            language="hi"
            onComplete={() => {
              localStorage.setItem('onboarding_completed', 'true');
              setShowOnboarding(false);
            }}
            onSkip={() => setShowOnboarding(false)}
            onStepComplete={(stepId, data) => {
              console.log('Completed:', stepId, data);
            }}
          />
        )}
      </body>
    </html>
  );
}
```

### 2. Add Contextual Help

```tsx
// Add to any page
import { ContextualHelp } from '@/components/ai';

export default function DashboardPage() {
  return (
    <div>
      <h1>Dashboard</h1>
      {/* Your content */}
      
      <ContextualHelp
        screenId="dashboard"
        language="hi"
        userId="user-123"
      />
    </div>
  );
}
```

### 3. Add Virtual Assistant

```tsx
// Add to your main layout
import { VirtualAssistant } from '@/components/ai';

export default function Layout({ children }) {
  return (
    <div>
      {children}
      
      <VirtualAssistant
        userId="user-123"
        registrationDate={new Date('2024-01-01')}
        language="hi"
        currentScreen="dashboard"
      />
    </div>
  );
}
```

### 4. Add Tutorial Triggers

```tsx
// Add data-tutorial attributes to elements
<button data-tutorial="new-invoice-btn">
  New Invoice
</button>

<div data-tutorial="sales-menu">
  Sales Menu
</div>
```

### 5. Start a Tutorial

```tsx
import { useState } from 'react';
import { TutorialOverlay } from '@/components/ai';
import { guidedWorkflows } from '@/lib/services/ai/guided-workflows';

export default function Page() {
  const [tutorial, setTutorial] = useState(null);
  const [step, setStep] = useState(0);

  const startTutorial = async () => {
    const t = await guidedWorkflows.startTutorial('create-invoice-hi', 'user-123');
    setTutorial(t);
    setStep(0);
  };

  return (
    <div>
      <button onClick={startTutorial}>Start Tutorial</button>
      
      {tutorial && (
        <TutorialOverlay
          tutorial={tutorial}
          currentStepIndex={step}
          onStepComplete={() => setStep(step + 1)}
          onSkipStep={() => setStep(step + 1)}
          onClose={() => setTutorial(null)}
          onComplete={() => setTutorial(null)}
        />
      )}
    </div>
  );
}
```

## Available Tutorials

### Hindi Tutorials
- `create-invoice-hi` - बिल कैसे बनाएं (5 min)
- `add-product-hi` - Product कैसे Add करें (4 min)
- `record-payment-hi` - Payment Record कैसे करें (3 min)
- `check-stock-hi` - Stock कैसे Check करें (2 min)
- `gst-filing-hi` - GST Return कैसे भरें (6 min)

### English Tutorials
- `create-invoice-en` - How to Create Invoice (5 min)

## Video Tutorial Library

```tsx
import { VideoTutorialLibrary } from '@/components/ai';

export default function TutorialsPage() {
  return (
    <VideoTutorialLibrary
      language="hi"
      onVideoComplete={(videoId) => {
        console.log('Video completed:', videoId);
      }}
      completedVideos={[]}
    />
  );
}
```

## Daily Tips Schedule

The virtual assistant automatically sends daily tips:

- **Day 1**: Welcome + Create first invoice
- **Day 2**: Add products
- **Day 3**: Add customers
- **Day 4**: Payment tracking
- **Day 5**: Stock management
- **Day 6**: View reports
- **Day 7**: Congratulations + GST setup

## Customization

### Change Language

```tsx
// Hindi
<OnboardingWizard language="hi" />

// English
<OnboardingWizard language="en" />
```

### Custom Tutorial

```typescript
import { guidedWorkflows } from '@/lib/services/ai/guided-workflows';

// Add custom tutorial
const customTutorial = {
  id: 'my-tutorial',
  title: 'My Tutorial',
  description: 'Custom tutorial',
  estimatedTime: 5,
  category: 'sales',
  priority: 1,
  language: 'en',
  tags: ['custom'],
  steps: [
    {
      id: 'step-1',
      title: 'First Step',
      description: 'Do something',
      targetElement: '[data-tutorial="my-element"]',
      action: 'click',
      helpText: 'Click here'
    }
  ]
};

// Register it (in production, add to GuidedWorkflows class)
```

### Custom Help Content

```typescript
import { guidedWorkflows } from '@/lib/services/ai/guided-workflows';

guidedWorkflows.setContextualHelp('my-screen', 'hi', {
  screenId: 'my-screen',
  language: 'hi',
  title: 'मदद',
  content: 'यह स्क्रीन के बारे में मदद',
  relatedTutorials: ['create-invoice-hi'],
  quickTips: ['टिप 1', 'टिप 2']
});
```

## Common Use Cases

### 1. Show Tutorial on First Visit

```tsx
useEffect(() => {
  const hasSeenTutorial = localStorage.getItem('tutorial_create_invoice');
  if (!hasSeenTutorial) {
    startTutorial('create-invoice-hi');
    localStorage.setItem('tutorial_create_invoice', 'true');
  }
}, []);
```

### 2. Offer Help After Inactivity

The `ContextualHelp` component automatically does this! Just add it to your page.

### 3. Track Tutorial Completion

```tsx
<TutorialOverlay
  onComplete={() => {
    // Save to database
    await fetch('/api/tutorials/complete', {
      method: 'POST',
      body: JSON.stringify({ tutorialId: tutorial.id })
    });
  }}
/>
```

### 4. Show Tips Based on User Progress

```tsx
import { virtualAssistant } from '@/lib/services/ai/virtual-assistant';

// Assess skill level
const skillLevel = await virtualAssistant.assessSkillLevel(userId, {
  completedTasks: ['create-invoice', 'add-product'],
  timeSpentOnTasks: { 'create-invoice': 120 },
  errorsEncountered: [],
  helpRequestsCount: 2
});

// Get personalized recommendations
const recommendations = await virtualAssistant.getPersonalizedRecommendations(
  userId,
  'hi'
);
```

## Styling

All components use Tailwind CSS and match your existing design system. Colors:

- Primary: Blue (bg-blue-600)
- Success: Green (bg-green-600)
- Warning: Yellow (bg-yellow-600)
- Danger: Red (bg-red-600)

## Accessibility

All components are accessible:
- Keyboard navigation supported
- ARIA labels included
- Screen reader friendly
- High contrast mode compatible

## Performance

- Tutorials load on-demand
- Help content cached
- Activity tracking throttled
- Minimal re-renders

## Troubleshooting

### Tutorial not showing?

Check that:
1. Element has `data-tutorial` attribute
2. Tutorial ID is correct
3. User ID is provided
4. Tutorial is in correct language

### Help button not appearing?

Ensure:
1. `ContextualHelp` component is rendered
2. Screen ID matches registered help content
3. Component is not hidden by z-index

### Daily tips not showing?

Verify:
1. Registration date is correct
2. User is within first 7 days
3. Tip hasn't been shown today already
4. Language is set correctly

## Next Steps

1. ✅ Add onboarding wizard
2. ✅ Add contextual help to all pages
3. ✅ Add virtual assistant
4. ✅ Create custom tutorials for your workflows
5. ✅ Add video tutorials
6. ✅ Track user progress
7. ✅ Customize help content

## Support

For detailed documentation, see:
- `lib/services/ai/GUIDED_WORKFLOWS_README.md`
- Component source code in `components/ai/`

## Examples

Check out the example page:
```
app/examples/guided-workflows/page.tsx
```

## API Reference

### GuidedWorkflows Service

```typescript
// Start tutorial
guidedWorkflows.startTutorial(tutorialId, userId)

// Get next step
guidedWorkflows.getNextStep(userId, tutorialId)

// Mark complete
guidedWorkflows.markStepComplete(userId, tutorialId, stepId)

// Get help
guidedWorkflows.getContextualHelp(screenId, language)

// Track activity
guidedWorkflows.trackUserActivity(userId, screenId, action)
```

### VirtualAssistant Service

```typescript
// Get daily tip
virtualAssistant.getDailyTip(userId, registrationDate, language)

// Assess skill
virtualAssistant.assessSkillLevel(userId, activity)

// Get guidance
virtualAssistant.generateProactiveGuidance(userId, context, language)

// Get recommendations
virtualAssistant.getPersonalizedRecommendations(userId, language)
```

## That's It!

You now have a complete guided workflows system with:
- ✅ Interactive tutorials
- ✅ Onboarding wizard
- ✅ Contextual help
- ✅ Video library
- ✅ Virtual assistant

Start guiding your users to success! 🎉
