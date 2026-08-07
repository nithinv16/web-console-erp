// @ts-nocheck
'use client';

/**
 * Simplified UI Components Example Page
 * 
 * Demonstrates all simplified UI components for non-tech users
 */

import React, { useState } from 'react';
import { SimplifiedButton } from '@/components/ai/SimplifiedButton';
import { DashboardCard } from '@/components/ai/DashboardCard';
import { ProgressSteps, Step } from '@/components/ai/ProgressSteps';
import { SimplifiedForm, SimplifiedFormField } from '@/components/ai/SimplifiedForm';

export default function SimplifiedUIExamplePage() {
  const [currentStep, setCurrentStep] = useState(2);
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    amount: 0,
    paymentMethod: '',
    notes: ''
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Progress steps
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
      label: 'Add Customers',
      description: 'Import or add customers',
      status: 'upcoming',
      icon: 'user'
    },
    {
      number: 4,
      label: 'Setup GST',
      description: 'Configure GST settings',
      status: 'upcoming',
      icon: 'settings'
    },
    {
      number: 5,
      label: 'Create First Invoice',
      description: 'Create your first invoice',
      status: 'upcoming',
      icon: 'document'
    }
  ];

  const handleFormSubmit = (e: React.FormEvent) => {
    // Validate
    const newErrors: Record<string, string> = {};
    
    if (!formData.name) {
      newErrors.name = 'Name is required';
    }
    
    if (!formData.phone || formData.phone.length !== 10) {
      newErrors.phone = 'Please enter a valid 10-digit phone number';
    }
    
    if (formData.amount <= 0) {
      newErrors.amount = 'Amount must be greater than 0';
    }
    
    if (!formData.paymentMethod) {
      newErrors.paymentMethod = 'Please select a payment method';
    }
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    
    // Submit
    setIsSubmitting(true);
    setTimeout(() => {
      console.log('Form submitted:', formData);
      alert('Form submitted successfully!');
      setIsSubmitting(false);
    }, 2000);
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-6">
      <div className="max-w-7xl mx-auto space-y-12">
        {/* Header */}
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900 dark:text-white mb-4">
            Simplified UI Components
          </h1>
          <p className="text-lg text-gray-600 dark:text-gray-400">
            Ultra-simple components designed for non-tech users
          </p>
        </div>

        {/* Section 1: Buttons */}
        <section className="bg-white dark:bg-gray-800 rounded-2xl p-8 shadow-lg">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">
            1. Simplified Buttons
          </h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">
            Large touch targets (48px+), color-coded actions, and familiar icons
          </p>
          
          <div className="space-y-6">
            {/* Size variations */}
            <div>
              <h3 className="text-lg font-semibold text-gray-700 dark:text-gray-300 mb-3">
                Size Variations
              </h3>
              <div className="flex flex-wrap gap-4">
                <SimplifiedButton label="Small" icon="check" size="small" color="blue" />
                <SimplifiedButton label="Medium" icon="check" size="medium" color="blue" />
                <SimplifiedButton label="Large" icon="check" size="large" color="blue" />
                <SimplifiedButton label="XLarge" icon="check" size="xlarge" color="blue" />
              </div>
            </div>

            {/* Color variations */}
            <div>
              <h3 className="text-lg font-semibold text-gray-700 dark:text-gray-300 mb-3">
                Color Coding
              </h3>
              <div className="flex flex-wrap gap-4">
                <SimplifiedButton label="Create Bill" icon="shopping-bag" color="green" />
                <SimplifiedButton label="Delete" icon="trash" color="red" />
                <SimplifiedButton label="View Details" icon="search" color="blue" />
                <SimplifiedButton label="Send Reminder" icon="bell" color="orange" />
                <SimplifiedButton label="Cancel" icon="cross" color="gray" />
              </div>
            </div>

            {/* States */}
            <div>
              <h3 className="text-lg font-semibold text-gray-700 dark:text-gray-300 mb-3">
                Button States
              </h3>
              <div className="flex flex-wrap gap-4">
                <SimplifiedButton label="Normal" icon="check" color="green" />
                <SimplifiedButton label="Loading..." icon="check" color="green" loading={true} />
                <SimplifiedButton label="Disabled" icon="check" color="green" disabled={true} />
              </div>
            </div>

            {/* Full width */}
            <div>
              <h3 className="text-lg font-semibold text-gray-700 dark:text-gray-300 mb-3">
                Full Width Button
              </h3>
              <SimplifiedButton 
                label="Create New Invoice" 
                icon="plus" 
                color="green" 
                fullWidth={true}
                onClick={() => alert('Creating invoice...')}
              />
            </div>
          </div>
        </section>

        {/* Section 2: Dashboard Cards */}
        <section className="bg-white dark:bg-gray-800 rounded-2xl p-8 shadow-lg">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">
            2. Dashboard Cards
          </h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">
            Single metric per card with large fonts (24px+) and trend indicators
          </p>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <DashboardCard
              title="Today's Sales"
              value="₹45,230"
              trend="up"
              trendValue="+15%"
              trendLabel="vs yesterday"
              icon="money"
              color="green"
              onClick={() => alert('View sales details')}
            />
            
            <DashboardCard
              title="Pending Payments"
              value="₹1,25,000"
              subtitle="From 15 customers"
              trend="down"
              trendValue="-5%"
              trendLabel="vs last week"
              icon="clock"
              color="orange"
            />
            
            <DashboardCard
              title="Low Stock Items"
              value="8"
              subtitle="Need reorder"
              icon="alert"
              color="red"
              onClick={() => alert('View low stock items')}
            />
            
            <DashboardCard
              title="Total Customers"
              value="234"
              trend="up"
              trendValue="+12"
              trendLabel="this month"
              icon="users"
              color="blue"
            />
            
            <DashboardCard
              title="Deliveries Today"
              value="18"
              subtitle="5 pending"
              icon="truck"
              color="purple"
            />
            
            <DashboardCard
              title="Stock Value"
              value="₹8,45,000"
              trend="neutral"
              trendLabel="stable"
              icon="box"
              color="gray"
            />
          </div>
        </section>

        {/* Section 3: Progress Steps */}
        <section className="bg-white dark:bg-gray-800 rounded-2xl p-8 shadow-lg">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">
            3. Progress Steps
          </h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">
            Clear visual indication of current step (max 5-7 steps recommended)
          </p>
          
          <div className="space-y-8">
            {/* Horizontal */}
            <div>
              <h3 className="text-lg font-semibold text-gray-700 dark:text-gray-300 mb-4">
                Horizontal Orientation
              </h3>
              <ProgressSteps
                steps={steps}
                currentStep={currentStep}
                orientation="horizontal"
                showDescriptions={true}
                onStepClick={(stepNumber) => {
                  if (stepNumber < currentStep) {
                    setCurrentStep(stepNumber);
                  }
                }}
              />
              
              <div className="mt-6 flex gap-4 justify-center">
                <SimplifiedButton
                  label="Previous"
                  color="gray"
                  disabled={currentStep === 1}
                  onClick={() => setCurrentStep(Math.max(1, currentStep - 1))}
                />
                <SimplifiedButton
                  label="Next"
                  color="blue"
                  disabled={currentStep === steps.length}
                  onClick={() => setCurrentStep(Math.min(steps.length, currentStep + 1))}
                />
              </div>
            </div>

            {/* Vertical */}
            <div>
              <h3 className="text-lg font-semibold text-gray-700 dark:text-gray-300 mb-4">
                Vertical Orientation
              </h3>
              <div className="max-w-2xl">
                <ProgressSteps
                  steps={steps}
                  currentStep={currentStep}
                  orientation="vertical"
                  showDescriptions={true}
                />
              </div>
            </div>

            {/* Compact */}
            <div>
              <h3 className="text-lg font-semibold text-gray-700 dark:text-gray-300 mb-4">
                Compact Mode
              </h3>
              <ProgressSteps
                steps={steps}
                currentStep={currentStep}
                orientation="horizontal"
                showDescriptions={false}
                compact={true}
              />
            </div>
          </div>
        </section>

        {/* Section 4: Simplified Form */}
        <section className="bg-white dark:bg-gray-800 rounded-2xl p-8 shadow-lg">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">
            4. Simplified Form
          </h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">
            Minimal fields, inline help, clear validation, and voice input support
          </p>
          
          <SimplifiedForm
            title="Create New Invoice"
            description="Fill in the details below to create an invoice"
            onSubmit={handleFormSubmit}
            submitLabel="Create Invoice"
            cancelLabel="Cancel"
            onCancel={() => {
              setFormData({ name: '', phone: '', amount: 0, paymentMethod: '', notes: '' });
              setErrors({});
            }}
            loading={isSubmitting}
          >
            <SimplifiedFormField
              label="Customer Name"
              name="name"
              type="text"
              value={formData.name}
              onChange={(value) => {
                setFormData({ ...formData, name: value as string });
                setErrors({ ...errors, name: '' });
              }}
              placeholder="Enter customer name"
              helpText="Type the customer's full name or use voice input"
              error={errors.name}
              required={true}
              voiceEnabled={true}
              voiceLanguage="hi-IN"
            />

            <SimplifiedFormField
              label="Phone Number"
              name="phone"
              type="tel"
              value={formData.phone}
              onChange={(value) => {
                setFormData({ ...formData, phone: value as string });
                setErrors({ ...errors, phone: '' });
              }}
              placeholder="Enter 10-digit mobile number"
              helpText="Customer's mobile number for sending invoice"
              error={errors.phone}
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
              onChange={(value) => {
                setFormData({ ...formData, paymentMethod: value as string });
                setErrors({ ...errors, paymentMethod: '' });
              }}
              placeholder="Select payment method"
              helpText="How will the customer pay?"
              error={errors.paymentMethod}
              options={[
                { value: 'cash', label: 'Cash / नकद' },
                { value: 'upi', label: 'UPI / यूपीआई' },
                { value: 'card', label: 'Card / कार्ड' },
                { value: 'credit', label: 'Credit (Udhar) / उधार' }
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
        </section>

        {/* Footer */}
        <div className="text-center text-gray-600 dark:text-gray-400 py-8">
          <p>All components are designed for non-tech users with large touch targets, clear labels, and voice support.</p>
          <p className="mt-2">See <code className="bg-gray-200 dark:bg-gray-700 px-2 py-1 rounded">SIMPLIFIED_UI_QUICK_START.md</code> for usage examples.</p>
        </div>
      </div>
    </div>
  );
}
