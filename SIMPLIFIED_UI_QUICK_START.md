# Simplified UI Components - Quick Start Guide

This guide helps you quickly get started with the simplified UI components designed for non-tech users.

## Installation

The components are already included in the project. No additional installation needed.

## Quick Examples

### 1. Create a Simple Button

```tsx
import { SimplifiedButton } from '@/components/ai/SimplifiedButton';

export default function MyPage() {
  return (
    <SimplifiedButton
      label="Create Bill"
      icon="shopping-bag"
      color="green"
      size="large"
      onClick={() => console.log('Button clicked!')}
    />
  );
}
```

### 2. Create a Dashboard Card

```tsx
import { DashboardCard } from '@/components/ai/DashboardCard';

export default function Dashboard() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      <DashboardCard
        title="Today's Sales"
        value="₹45,230"
        trend="up"
        trendValue="+15%"
        trendLabel="vs yesterday"
        icon="money"
        color="green"
        onClick={() => router.push('/sales')}
      />
      
      <DashboardCard
        title="Pending Payments"
        value="₹1,25,000"
        subtitle="From 15 customers"
        icon="clock"
        color="orange"
      />
      
      <DashboardCard
        title="Low Stock Items"
        value="8"
        icon="alert"
        color="red"
        onClick={() => router.push('/inventory/low-stock')}
      />
    </div>
  );
}
```

### 3. Create Progress Steps

```tsx
import { ProgressSteps, Step } from '@/components/ai/ProgressSteps';

export default function OnboardingWizard() {
  const [currentStep, setCurrentStep] = useState(1);
  
  const steps: Step[] = [
    {
      number: 1,
      label: 'Business Details',
      description: 'Enter your business information',
      status: currentStep > 1 ? 'completed' : currentStep === 1 ? 'current' : 'upcoming',
      icon: 'user'
    },
    {
      number: 2,
      label: 'Add Products',
      description: 'Add your product catalog',
      status: currentStep > 2 ? 'completed' : currentStep === 2 ? 'current' : 'upcoming',
      icon: 'box'
    },
    {
      number: 3,
      label: 'Setup GST',
      description: 'Configure GST settings',
      status: currentStep > 3 ? 'completed' : currentStep === 3 ? 'current' : 'upcoming',
      icon: 'settings'
    }
  ];

  return (
    <div className="max-w-4xl mx-auto p-6">
      <ProgressSteps
        steps={steps}
        currentStep={currentStep}
        orientation="horizontal"
        showDescriptions={true}
        onStepClick={(stepNumber) => setCurrentStep(stepNumber)}
      />
      
      {/* Step content here */}
      
      <div className="mt-8 flex gap-4">
        {currentStep > 1 && (
          <SimplifiedButton
            label="Previous"
            color="gray"
            onClick={() => setCurrentStep(currentStep - 1)}
          />
        )}
        
        {currentStep < steps.length && (
          <SimplifiedButton
            label="Next"
            color="blue"
            onClick={() => setCurrentStep(currentStep + 1)}
          />
        )}
        
        {currentStep === steps.length && (
          <SimplifiedButton
            label="Finish"
            color="green"
            icon="check"
            onClick={() => console.log('Wizard complete!')}
          />
        )}
      </div>
    </div>
  );
}
```

### 4. Create a Simple Form

```tsx
import { SimplifiedForm, SimplifiedFormField } from '@/components/ai/SimplifiedForm';
import { useState } from 'react';

export default function CreateInvoice() {
  const [formData, setFormData] = useState({
    customerName: '',
    phoneNumber: '',
    amount: 0,
    paymentMethod: '',
    notes: ''
  });
  
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    // Validate
    const newErrors: Record<string, string> = {};
    
    if (!formData.customerName) {
      newErrors.customerName = 'Customer name is required';
    }
    
    if (!formData.phoneNumber || formData.phoneNumber.length !== 10) {
      newErrors.phoneNumber = 'Please enter a valid 10-digit phone number';
    }
    
    if (formData.amount <= 0) {
      newErrors.amount = 'Amount must be greater than 0';
    }
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    
    // Submit
    setIsSubmitting(true);
    try {
      // API call here
      console.log('Submitting:', formData);
      // Success
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-6">
      <SimplifiedForm
        title="Create New Invoice"
        description="Fill in the details below to create an invoice"
        onSubmit={handleSubmit}
        submitLabel="Create Invoice"
        cancelLabel="Cancel"
        onCancel={() => router.back()}
        loading={isSubmitting}
      >
        <SimplifiedFormField
          label="Customer Name"
          name="customerName"
          type="text"
          value={formData.customerName}
          onChange={(value) => {
            setFormData({ ...formData, customerName: value as string });
            setErrors({ ...errors, customerName: '' });
          }}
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
          onChange={(value) => {
            setFormData({ ...formData, phoneNumber: value as string });
            setErrors({ ...errors, phoneNumber: '' });
          }}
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
          onChange={(value) => {
            setFormData({ ...formData, amount: value as number });
            setErrors({ ...errors, amount: '' });
          }}
          placeholder="0"
          helpText="Total invoice amount in rupees"
          error={errors.amount}
          required={true}
        />

        <SimplifiedFormField
          label="Payment Method"
          name="paymentMethod"
          type="select"
          value={formData.paymentMethod}
          onChange={(value) => setFormData({ ...formData, paymentMethod: value as string })}
          placeholder="Select payment method"
          helpText="How will the customer pay?"
          options={[
            { value: 'cash', label: 'Cash' },
            { value: 'upi', label: 'UPI' },
            { value: 'card', label: 'Card' },
            { value: 'credit', label: 'Credit (Udhar)' }
          ]}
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
    </div>
  );
}
```

## Common Patterns

### 1. Action Buttons with Icons

```tsx
// Success action (green)
<SimplifiedButton label="Save" icon="check" color="green" />

// Destructive action (red)
<SimplifiedButton label="Delete" icon="trash" color="red" />

// Information action (blue)
<SimplifiedButton label="View Details" icon="search" color="blue" />

// Pending action (orange)
<SimplifiedButton label="Send Reminder" icon="bell" color="orange" />
```

### 2. Dashboard Grid Layout

```tsx
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
  {/* Cards here */}
</div>
```

### 3. Vertical Steps for Mobile

```tsx
<div className="block md:hidden">
  <ProgressSteps
    steps={steps}
    currentStep={currentStep}
    orientation="vertical"
    compact={true}
  />
</div>

<div className="hidden md:block">
  <ProgressSteps
    steps={steps}
    currentStep={currentStep}
    orientation="horizontal"
  />
</div>
```

### 4. Form with Voice Input

```tsx
<SimplifiedFormField
  label="Customer Name"
  name="customerName"
  value={value}
  onChange={setValue}
  voiceEnabled={true}
  voiceLanguage="hi-IN" // Hindi
  helpText="Speak or type the customer name"
/>
```

## Color Coding Guide

Use consistent colors for actions:

| Color  | Use Case | Examples |
|--------|----------|----------|
| Green  | Success, Create, Profit | Create Bill, Save, Confirm Payment |
| Red    | Delete, Cancel, Loss | Delete Item, Cancel Order, Overdue |
| Blue   | View, Edit, Info | View Details, Edit Profile, Settings |
| Orange | Pending, Warning | Pending Payment, Low Stock, Reminder |
| Gray   | Disabled, Secondary | Cancel, Back, Skip |

## Icon Guide

Choose appropriate icons for actions:

| Icon | Use Case |
|------|----------|
| shopping-bag | Sales, Purchases, Orders |
| truck | Deliveries, Shipping |
| calculator | Accounting, Calculations |
| money | Payments, Transactions |
| phone | Calls, Contact |
| message | Messages, Chat |
| check | Confirm, Complete |
| cross | Cancel, Close |
| plus | Add, Create |
| edit | Edit, Modify |
| trash | Delete, Remove |
| print | Print Documents |
| download | Download, Export |
| upload | Upload, Import |
| search | Search, Find |
| home | Home, Dashboard |
| user | Profile, Customers |
| settings | Settings, Configure |
| bell | Notifications, Alerts |
| calendar | Schedule, Dates |

## Responsive Design

All components are mobile-first and responsive:

```tsx
// Stack on mobile, grid on desktop
<div className="flex flex-col md:flex-row gap-4">
  <SimplifiedButton label="Save" color="green" fullWidth />
  <SimplifiedButton label="Cancel" color="gray" fullWidth />
</div>

// Adjust card grid based on screen size
<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
  {/* Cards */}
</div>
```

## Accessibility Tips

1. **Always provide labels**: Every form field needs a clear label
2. **Use aria-label for icons**: Buttons with only icons need aria-label
3. **Show focus states**: Don't disable focus indicators
4. **Support keyboard navigation**: Test with Tab key
5. **Provide error messages**: Clear, actionable error text

## Multilingual Support

All components support multiple languages:

```tsx
// Hindi labels
<SimplifiedButton label="बिल बनाएं" icon="shopping-bag" color="green" />

// English labels
<SimplifiedButton label="Create Bill" icon="shopping-bag" color="green" />

// Voice input in Hindi
<SimplifiedFormField
  label="ग्राहक का नाम"
  voiceLanguage="hi-IN"
  // ...
/>
```

## Performance Tips

1. **Memoize callbacks**: Use `useCallback` for onClick handlers
2. **Avoid inline functions**: Define handlers outside render
3. **Lazy load icons**: Icons are loaded on demand
4. **Debounce voice input**: Voice transcripts are debounced

## Common Issues

### Voice Input Not Working

- Check browser support (Chrome, Edge recommended)
- Ensure microphone permissions are granted
- Test with HTTPS (required for Web Speech API)

### Buttons Too Small on Mobile

- Use `size="large"` or `size="xlarge"` for primary actions
- Ensure minimum 48px touch target

### Form Validation Not Showing

- Pass error messages to `error` prop
- Clear errors on field change
- Show form-level errors in SimplifiedForm

## Next Steps

1. Review the [full documentation](./components/ai/SIMPLIFIED_UI_README.md)
2. Check out example implementations
3. Test components with real users
4. Customize colors and sizes as needed

## Support

For questions or issues:
- Check the README in `components/ai/`
- Review the requirements document
- Contact the development team

## Related Components

- `VoiceButton`: Standalone voice input button
- `LanguageSelector`: Language switcher
- Standard form components for advanced users
