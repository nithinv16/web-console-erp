# Simplified UI Components for Non-Tech Users

This directory contains ultra-simple UI components designed specifically for non-tech-savvy users. These components prioritize clarity, accessibility, and ease of use over advanced features.

## Overview

The simplified UI components are built with the following principles:

1. **Large Touch Targets**: Minimum 48px for all interactive elements
2. **Clear Color Coding**: Green (success/profit), Red (alerts/loss), Blue (information), Orange (pending)
3. **Familiar Icons**: Icons from daily life (shopping bag, truck, calculator, money)
4. **Simple Language**: Avoiding technical jargon
5. **Voice Support**: Voice input for all text fields
6. **Inline Help**: Contextual help text for every field
7. **Clear Validation**: Easy-to-understand error messages

## Components

### 1. SimplifiedButton

Ultra-simple button component with large touch targets and clear visual feedback.

**Features:**
- Minimum 48px touch target (configurable up to 72px)
- Color-coded actions (green, red, blue, orange, gray)
- Familiar icons from daily life
- Loading states with spinner
- Full accessibility support

**Usage:**

```tsx
import { SimplifiedButton } from '@/components/ai/SimplifiedButton';

// Basic button
<SimplifiedButton
  label="Create Bill"
  icon="shopping-bag"
  color="green"
  size="large"
  onClick={handleCreateBill}
/>

// Loading state
<SimplifiedButton
  label="Saving..."
  icon="check"
  color="blue"
  loading={true}
/>

// Full width button
<SimplifiedButton
  label="Submit"
  icon="check"
  color="green"
  fullWidth={true}
/>
```

**Props:**
- `label`: Button text (required)
- `icon`: Icon name from predefined set
- `color`: 'green' | 'red' | 'blue' | 'orange' | 'gray'
- `size`: 'small' | 'medium' | 'large' | 'xlarge'
- `onClick`: Click handler
- `disabled`: Disabled state
- `loading`: Loading state with spinner
- `fullWidth`: Stretch to full width

**Available Icons:**
- Business: shopping-bag, truck, calculator, money
- Communication: phone, message
- Actions: check, cross, plus, edit, trash
- Documents: print, download, upload
- Navigation: search, home, user, settings, bell, calendar

### 2. DashboardCard

Simple card component showing single metric with large fonts and trend indicators.

**Features:**
- Large font size (24px+) for values
- Single metric per card for clarity
- Trend indicators (up/down/neutral)
- Color-coded themes
- Optional click action for drill-down

**Usage:**

```tsx
import { DashboardCard } from '@/components/ai/DashboardCard';

// Basic card
<DashboardCard
  title="Today's Sales"
  value="₹45,230"
  icon="money"
  color="green"
/>

// Card with trend
<DashboardCard
  title="Pending Payments"
  value="₹1,25,000"
  subtitle="From 15 customers"
  trend="down"
  trendValue="-12%"
  trendLabel="vs last month"
  icon="clock"
  color="orange"
/>

// Clickable card
<DashboardCard
  title="Low Stock Items"
  value="8"
  icon="alert"
  color="red"
  onClick={() => router.push('/inventory/low-stock')}
/>
```

**Props:**
- `title`: Card title (required)
- `value`: Main metric value (required)
- `subtitle`: Optional description
- `trend`: 'up' | 'down' | 'neutral'
- `trendValue`: Trend percentage or value
- `trendLabel`: Trend description
- `color`: 'green' | 'red' | 'blue' | 'orange' | 'purple' | 'gray'
- `icon`: Icon name
- `onClick`: Click handler for drill-down
- `loading`: Loading state

### 3. ProgressSteps

Visual step indicator for multi-step processes with clear current step highlighting.

**Features:**
- Clear visual indication of current step
- Completed steps marked with checkmarks
- Supports 5-7 steps (recommended maximum)
- Horizontal and vertical orientations
- Multilingual label support
- Optional step descriptions

**Usage:**

```tsx
import { ProgressSteps, Step } from '@/components/ai/ProgressSteps';

const steps: Step[] = [
  {
    number: 1,
    label: 'Business Details',
    description: 'Enter your business information',
    status: 'completed',
    icon: 'user'
  },
  {
    number: 2,
    label: 'Add Products',
    description: 'Add your product catalog',
    status: 'current',
    icon: 'box'
  },
  {
    number: 3,
    label: 'Setup GST',
    description: 'Configure GST settings',
    status: 'upcoming',
    icon: 'settings'
  }
];

// Horizontal steps
<ProgressSteps
  steps={steps}
  currentStep={2}
  orientation="horizontal"
  showDescriptions={true}
/>

// Vertical steps with click navigation
<ProgressSteps
  steps={steps}
  currentStep={2}
  orientation="vertical"
  onStepClick={(stepNumber) => navigateToStep(stepNumber)}
/>
```

**Props:**
- `steps`: Array of step objects (required)
- `currentStep`: Current step number (1-based)
- `orientation`: 'horizontal' | 'vertical'
- `showDescriptions`: Show step descriptions
- `showConnectors`: Show connecting lines
- `compact`: Smaller size mode
- `onStepClick`: Callback for clicking completed steps

**Step Object:**
- `number`: Step number (1-based)
- `label`: Step label
- `description`: Optional description
- `status`: 'completed' | 'current' | 'upcoming'
- `icon`: Optional icon name

### 4. SimplifiedForm & SimplifiedFormField

Form components with minimal fields, inline help, and voice input support.

**Features:**
- Large input fields (48px+ height)
- Inline help text for every field
- Clear validation error messages
- Voice input for all text fields
- Support for multiple input types
- Form-level error and success messages

**Usage:**

```tsx
import { SimplifiedForm, SimplifiedFormField } from '@/components/ai/SimplifiedForm';

const [formData, setFormData] = useState({
  customerName: '',
  phoneNumber: '',
  amount: 0,
  notes: ''
});

const [errors, setErrors] = useState({});

const handleSubmit = (e: React.FormEvent) => {
  // Validate and submit
};

<SimplifiedForm
  title="Create New Invoice"
  description="Fill in the details below to create an invoice"
  onSubmit={handleSubmit}
  submitLabel="Create Invoice"
  cancelLabel="Cancel"
  onCancel={() => router.back()}
  loading={isSubmitting}
  error={formError}
  success={successMessage}
>
  <SimplifiedFormField
    label="Customer Name"
    name="customerName"
    type="text"
    value={formData.customerName}
    onChange={(value) => setFormData({ ...formData, customerName: value as string })}
    placeholder="Enter customer name"
    helpText="Type the customer's full name or use voice input"
    error={errors.customerName}
    required={true}
    voiceEnabled={true}
    voiceLanguage="hi-IN"
  />

  <SimplifiedFormField
    label="Phone Number"
    name="phoneNumber"
    type="tel"
    value={formData.phoneNumber}
    onChange={(value) => setFormData({ ...formData, phoneNumber: value as string })}
    placeholder="Enter 10-digit mobile number"
    helpText="Customer's mobile number for sending invoice"
    error={errors.phoneNumber}
    required={true}
  />

  <SimplifiedFormField
    label="Amount"
    name="amount"
    type="number"
    value={formData.amount}
    onChange={(value) => setFormData({ ...formData, amount: value as number })}
    placeholder="0"
    helpText="Total invoice amount in rupees"
    error={errors.amount}
    required={true}
  />

  <SimplifiedFormField
    label="Notes"
    name="notes"
    type="textarea"
    value={formData.notes}
    onChange={(value) => setFormData({ ...formData, notes: value as string })}
    placeholder="Add any additional notes"
    helpText="Optional notes about this invoice"
    voiceEnabled={true}
  />
</SimplifiedForm>
```

**SimplifiedForm Props:**
- `title`: Form title
- `description`: Form description
- `children`: Form fields
- `onSubmit`: Submit handler (required)
- `submitLabel`: Submit button text
- `cancelLabel`: Cancel button text
- `onCancel`: Cancel handler
- `loading`: Loading state
- `error`: Form-level error message
- `success`: Success message

**SimplifiedFormField Props:**
- `label`: Field label (required)
- `name`: Field name/id (required)
- `type`: 'text' | 'number' | 'email' | 'tel' | 'date' | 'textarea' | 'select'
- `value`: Field value (required)
- `onChange`: Change handler (required)
- `placeholder`: Placeholder text
- `helpText`: Inline help text
- `error`: Error message
- `required`: Required field indicator
- `disabled`: Disabled state
- `voiceEnabled`: Enable voice input (default: true)
- `voiceLanguage`: Voice language code
- `options`: Select options (for type='select')

## Design Guidelines

### Color Coding

Use consistent color coding across all components:

- **Green**: Success, profit, positive actions (Create, Save, Confirm)
- **Red**: Alerts, loss, destructive actions (Delete, Cancel, Error)
- **Blue**: Information, neutral actions (View, Edit, Settings)
- **Orange**: Pending, warnings (Pending Payment, Low Stock)
- **Gray**: Disabled, secondary actions

### Touch Targets

All interactive elements must meet minimum touch target sizes:

- **Small**: 48px (mobile minimum)
- **Medium**: 56px (recommended)
- **Large**: 64px (preferred for primary actions)
- **XLarge**: 72px (for critical actions)

### Typography

Use large, readable fonts:

- **Values**: 24px+ (dashboard cards)
- **Labels**: 16px (form fields, buttons)
- **Help Text**: 14px (inline help)
- **Descriptions**: 14px (secondary text)

### Icons

Use familiar icons from daily life:

- Shopping bag for sales/purchases
- Truck for deliveries
- Calculator for accounting
- Money for payments
- Phone for calls
- Message for communication

### Voice Input

Enable voice input by default for all text fields:

- Show microphone icon next to input
- Support Hindi and English
- Provide visual feedback during recording
- Show transcript for confirmation

### Help Text

Provide inline help for every field:

- Use simple, non-technical language
- Explain what to enter and why
- Show examples when helpful
- Use blue info icon for visibility

### Error Messages

Show clear, actionable error messages:

- Use red color for visibility
- Explain what went wrong
- Tell user how to fix it
- Show error icon for clarity

## Accessibility

All components follow accessibility best practices:

- **Keyboard Navigation**: Full keyboard support
- **Screen Readers**: Proper ARIA labels
- **Focus Indicators**: Clear focus states
- **Color Contrast**: WCAG AA compliant
- **Touch Targets**: Minimum 48px
- **Error Announcements**: Screen reader friendly

## Multilingual Support

All components support multilingual labels:

- Use translation keys for all text
- Support RTL languages (Urdu, Sindhi)
- Maintain layout in all languages
- Test with long translations

## Examples

See the `examples/` directory for complete working examples:

- `SimplifiedInvoiceForm.tsx`: Complete invoice creation form
- `SimplifiedDashboard.tsx`: Dashboard with cards and metrics
- `SimplifiedOnboarding.tsx`: Multi-step onboarding wizard

## Requirements Mapping

These components fulfill the following requirements:

- **Requirement 17.1**: Large touch targets (48px minimum)
- **Requirement 17.2**: Color coding (green/red/blue/orange)
- **Requirement 17.3**: Single metric per card
- **Requirement 17.4**: Large fonts (24px for values)
- **Requirement 17.5**: Minimal fields in forms
- **Requirement 17.6**: Inline help text
- **Requirement 18.1**: Voice input for all fields
- **Requirement 19.1**: Step-by-step guidance
- **Requirement 19.2**: Clear progress indicators
- **Requirement 21.1**: Mobile-first design
- **Requirement 28.1**: Simplified onboarding

## Testing

Run tests for these components:

```bash
npm test -- components/ai/SimplifiedButton.test.tsx
npm test -- components/ai/DashboardCard.test.tsx
npm test -- components/ai/ProgressSteps.test.tsx
npm test -- components/ai/SimplifiedForm.test.tsx
```

## Browser Support

These components are tested and supported on:

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+
- Mobile browsers (iOS Safari, Chrome Mobile)

## Performance

All components are optimized for performance:

- Minimal re-renders
- Lazy loading for icons
- Efficient event handlers
- No unnecessary dependencies

## Future Enhancements

Planned improvements:

1. Animated transitions for better feedback
2. Haptic feedback on mobile devices
3. More icon options
4. Customizable color themes
5. Advanced voice commands
6. Gesture support for mobile

## Support

For issues or questions about these components:

1. Check the examples directory
2. Review the requirements document
3. Test with the provided examples
4. Contact the development team

## License

These components are part of the ERP system and follow the same license.
