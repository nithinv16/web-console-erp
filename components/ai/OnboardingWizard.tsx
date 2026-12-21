'use client';

/**
 * Onboarding Wizard Component
 * 
 * 5-step onboarding flow for new users with optional steps,
 * sample data, and milestone celebrations.
 * 
 * Requirements: 28.1, 28.2, 28.4, 28.7
 */

import React, { useState } from 'react';
import {
  Business as Building2,
  Inventory as Package,
  People as Users,
  Description as FileText,
  Security as Shield,
  Check,
  ChevronRight,
  ChevronLeft,
  AutoAwesome as Sparkles,
  Close as X
} from '@mui/icons-material';

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  optional: boolean;
  completed: boolean;
}

interface OnboardingWizardProps {
  language?: string;
  onComplete: () => void;
  onSkip: () => void;
  onStepComplete: (stepId: string, data: any) => void;
}

export default function OnboardingWizard({
  language = 'hi',
  onComplete,
  onSkip,
  onStepComplete
}: OnboardingWizardProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [showCelebration, setShowCelebration] = useState(false);
  const [completedSteps, setCompletedSteps] = useState<Set<string>>(new Set());

  const steps: OnboardingStep[] = [
    {
      id: 'business-details',
      title: language === 'hi' ? 'व्यवसाय विवरण' : 'Business Details',
      description: language === 'hi' 
        ? 'अपने व्यवसाय की जानकारी दर्ज करें'
        : 'Enter your business information',
      icon: <Building2 className="w-6 h-6" />,
      optional: false,
      completed: completedSteps.has('business-details')
    },
    {
      id: 'add-products',
      title: language === 'hi' ? 'उत्पाद जोड़ें' : 'Add Products',
      description: language === 'hi'
        ? 'अपने उत्पाद कैटलॉग बनाएं'
        : 'Create your product catalog',
      icon: <Package className="w-6 h-6" />,
      optional: false,
      completed: completedSteps.has('add-products')
    },
    {
      id: 'add-customers',
      title: language === 'hi' ? 'ग्राहक जोड़ें' : 'Add Customers',
      description: language === 'hi'
        ? 'अपने ग्राहकों को जोड़ें'
        : 'Add your customers',
      icon: <Users className="w-6 h-6" />,
      optional: true,
      completed: completedSteps.has('add-customers')
    },
    {
      id: 'create-invoice',
      title: language === 'hi' ? 'पहला बिल बनाएं' : 'Create First Invoice',
      description: language === 'hi'
        ? 'अपना पहला बिल बनाएं'
        : 'Create your first invoice',
      icon: <FileText className="w-6 h-6" />,
      optional: false,
      completed: completedSteps.has('create-invoice')
    },
    {
      id: 'setup-gst',
      title: language === 'hi' ? 'GST सेटअप' : 'Setup GST',
      description: language === 'hi'
        ? 'GST विवरण कॉन्फ़िगर करें'
        : 'Configure GST details',
      icon: <Shield className="w-6 h-6" />,
      optional: true,
      completed: completedSteps.has('setup-gst')
    }
  ];

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleFinish();
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSkipStep = () => {
    const step = steps[currentStep];
    if (step.optional) {
      handleNext();
    }
  };

  const handleStepComplete = (data: any) => {
    const step = steps[currentStep];
    const newCompleted = new Set(completedSteps);
    newCompleted.add(step.id);
    setCompletedSteps(newCompleted);
    onStepComplete(step.id, data);
    
    // Show celebration for milestones
    if (step.id === 'create-invoice') {
      celebrateMilestone(language === 'hi' ? 'पहला बिल बनाया! 🎉' : 'First Invoice Created! 🎉');
    }
    
    handleNext();
  };

  const handleFinish = () => {
    setShowCelebration(true);
    setTimeout(() => {
      onComplete();
    }, 3000);
  };

  const celebrateMilestone = (message: string) => {
    // Show temporary celebration message
    const celebration = document.createElement('div');
    celebration.className = 'fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-50 bg-green-600 text-white px-8 py-4 rounded-lg shadow-2xl text-xl font-bold animate-bounce';
    celebration.textContent = message;
    document.body.appendChild(celebration);
    
    setTimeout(() => {
      celebration.remove();
    }, 2000);
  };

  const progress = ((currentStep + 1) / steps.length) * 100;
  const step = steps[currentStep];

  if (showCelebration) {
    return (
      <div className="fixed inset-0 bg-gradient-to-br from-blue-500 to-purple-600 z-50 flex items-center justify-center">
        <div className="text-center text-white animate-in fade-in zoom-in">
          <Sparkles className="w-24 h-24 mx-auto mb-6 animate-pulse" />
          <h1 className="text-4xl font-bold mb-4">
            {language === 'hi' ? '🎉 बधाई हो! 🎉' : '🎉 Congratulations! 🎉'}
          </h1>
          <p className="text-xl">
            {language === 'hi' 
              ? 'आपने ऑनबोर्डिंग पूरी कर ली है!'
              : 'You have completed onboarding!'}
          </p>
          <p className="text-lg mt-2 opacity-90">
            {language === 'hi'
              ? 'अब आप अपना व्यवसाय चलाने के लिए तैयार हैं'
              : 'You are now ready to run your business'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-40 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-2xl font-bold">
              {language === 'hi' ? 'स्वागत है! 👋' : 'Welcome! 👋'}
            </h2>
            <button
              onClick={onSkip}
              className="text-white hover:text-gray-200 transition-colors"
              aria-label="Skip onboarding"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
          
          {/* Progress bar */}
          <div className="mb-2">
            <div className="flex justify-between text-sm mb-1">
              <span>
                {language === 'hi' ? 'कदम' : 'Step'} {currentStep + 1} {language === 'hi' ? 'का' : 'of'} {steps.length}
              </span>
              <span>{Math.round(progress)}%</span>
            </div>
            <div className="h-2 bg-white bg-opacity-30 rounded-full overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* Steps indicator */}
          <div className="flex justify-between mt-4">
            {steps.map((s, index) => (
              <div
                key={s.id}
                className={`flex flex-col items-center ${
                  index <= currentStep ? 'opacity-100' : 'opacity-50'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center mb-1 ${
                    s.completed
                      ? 'bg-green-500'
                      : index === currentStep
                      ? 'bg-white text-blue-600'
                      : 'bg-white bg-opacity-30'
                  }`}
                >
                  {s.completed ? (
                    <Check className="w-5 h-5" />
                  ) : (
                    <span className="text-sm font-semibold">{index + 1}</span>
                  )}
                </div>
                <span className="text-xs text-center hidden sm:block">
                  {s.title.split(' ')[0]}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto" style={{ maxHeight: 'calc(90vh - 280px)' }}>
          <div className="mb-6">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center text-blue-600">
                {step.icon}
              </div>
              <div>
                <h3 className="text-xl font-semibold text-gray-900">
                  {step.title}
                  {step.optional && (
                    <span className="ml-2 text-sm text-gray-500 font-normal">
                      ({language === 'hi' ? 'वैकल्पिक' : 'Optional'})
                    </span>
                  )}
                </h3>
                <p className="text-gray-600">{step.description}</p>
              </div>
            </div>
          </div>

          {/* Step content */}
          <div className="bg-gray-50 rounded-lg p-6">
            {renderStepContent(step.id, language, handleStepComplete)}
          </div>

          {/* Sample data option */}
          {(step.id === 'add-products' || step.id === 'add-customers') && (
            <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-800 mb-2">
                💡 {language === 'hi' 
                  ? 'सिस्टम को समझने के लिए नमूना डेटा का उपयोग करें'
                  : 'Use sample data to understand the system'}
              </p>
              <button
                onClick={() => handleStepComplete({ useSampleData: true })}
                className="text-sm text-blue-600 hover:text-blue-700 font-medium"
              >
                {language === 'hi' ? 'नमूना डेटा लोड करें' : 'Load Sample Data'}
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-gray-200 p-6 bg-gray-50">
          <div className="flex items-center justify-between">
            <div>
              {step.optional && (
                <button
                  onClick={handleSkipStep}
                  className="text-gray-600 hover:text-gray-800 font-medium"
                >
                  {language === 'hi' ? 'इस कदम को छोड़ें' : 'Skip this step'}
                </button>
              )}
            </div>

            <div className="flex gap-3">
              {currentStep > 0 && (
                <button
                  onClick={handleBack}
                  className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors flex items-center gap-2"
                >
                  <ChevronLeft className="w-4 h-4" />
                  {language === 'hi' ? 'पीछे' : 'Back'}
                </button>
              )}

              <button
                onClick={handleNext}
                disabled={!step.completed && !step.optional}
                className={`px-6 py-2 rounded-lg font-medium transition-colors flex items-center gap-2 ${
                  !step.completed && !step.optional
                    ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                    : currentStep === steps.length - 1
                    ? 'bg-green-600 hover:bg-green-700 text-white'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                {currentStep === steps.length - 1
                  ? language === 'hi' ? 'समाप्त करें' : 'Finish'
                  : language === 'hi' ? 'अगला' : 'Next'}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Render content for each step
function renderStepContent(
  stepId: string,
  language: string,
  onComplete: (data: any) => void
) {
  switch (stepId) {
    case 'business-details':
      return <BusinessDetailsForm language={language} onComplete={onComplete} />;
    case 'add-products':
      return <AddProductsForm language={language} onComplete={onComplete} />;
    case 'add-customers':
      return <AddCustomersForm language={language} onComplete={onComplete} />;
    case 'create-invoice':
      return <CreateInvoiceForm language={language} onComplete={onComplete} />;
    case 'setup-gst':
      return <SetupGSTForm language={language} onComplete={onComplete} />;
    default:
      return null;
  }
}

// Business Details Form
function BusinessDetailsForm({ language, onComplete }: any) {
  const [formData, setFormData] = useState({
    businessName: '',
    ownerName: '',
    phone: '',
    email: ''
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onComplete(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {language === 'hi' ? 'व्यवसाय का नाम' : 'Business Name'} *
        </label>
        <input
          type="text"
          required
          value={formData.businessName}
          onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          placeholder={language === 'hi' ? 'अपने व्यवसाय का नाम दर्ज करें' : 'Enter your business name'}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {language === 'hi' ? 'मालिक का नाम' : 'Owner Name'} *
        </label>
        <input
          type="text"
          required
          value={formData.ownerName}
          onChange={(e) => setFormData({ ...formData, ownerName: e.target.value })}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          placeholder={language === 'hi' ? 'अपना नाम दर्ज करें' : 'Enter your name'}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {language === 'hi' ? 'फोन नंबर' : 'Phone Number'} *
        </label>
        <input
          type="tel"
          required
          value={formData.phone}
          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          placeholder={language === 'hi' ? 'फोन नंबर दर्ज करें' : 'Enter phone number'}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {language === 'hi' ? 'ईमेल' : 'Email'}
        </label>
        <input
          type="email"
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          placeholder={language === 'hi' ? 'ईमेल दर्ज करें (वैकल्पिक)' : 'Enter email (optional)'}
        />
      </div>

      <button
        type="submit"
        className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
      >
        {language === 'hi' ? 'जारी रखें' : 'Continue'}
      </button>
    </form>
  );
}

// Add Products Form (simplified)
function AddProductsForm({ language, onComplete }: any) {
  return (
    <div className="text-center py-8">
      <Package className="w-16 h-16 mx-auto mb-4 text-blue-600" />
      <h4 className="text-lg font-semibold mb-2">
        {language === 'hi' ? 'उत्पाद जोड़ें' : 'Add Products'}
      </h4>
      <p className="text-gray-600 mb-6">
        {language === 'hi'
          ? 'आप बाद में उत्पाद जोड़ सकते हैं या अभी नमूना डेटा का उपयोग कर सकते हैं'
          : 'You can add products later or use sample data now'}
      </p>
      <button
        onClick={() => onComplete({ skipped: false })}
        className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
      >
        {language === 'hi' ? 'उत्पाद अनुभाग पर जाएं' : 'Go to Products Section'}
      </button>
    </div>
  );
}

// Add Customers Form (simplified)
function AddCustomersForm({ language, onComplete }: any) {
  return (
    <div className="text-center py-8">
      <Users className="w-16 h-16 mx-auto mb-4 text-blue-600" />
      <h4 className="text-lg font-semibold mb-2">
        {language === 'hi' ? 'ग्राहक जोड़ें' : 'Add Customers'}
      </h4>
      <p className="text-gray-600 mb-6">
        {language === 'hi'
          ? 'आप बाद में ग्राहक जोड़ सकते हैं या अभी नमूना डेटा का उपयोग कर सकते हैं'
          : 'You can add customers later or use sample data now'}
      </p>
      <button
        onClick={() => onComplete({ skipped: false })}
        className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
      >
        {language === 'hi' ? 'ग्राहक अनुभाग पर जाएं' : 'Go to Customers Section'}
      </button>
    </div>
  );
}

// Create Invoice Form (simplified)
function CreateInvoiceForm({ language, onComplete }: any) {
  return (
    <div className="text-center py-8">
      <FileText className="w-16 h-16 mx-auto mb-4 text-blue-600" />
      <h4 className="text-lg font-semibold mb-2">
        {language === 'hi' ? 'अपना पहला बिल बनाएं' : 'Create Your First Invoice'}
      </h4>
      <p className="text-gray-600 mb-6">
        {language === 'hi'
          ? 'चलिए आपका पहला बिल बनाते हैं!'
          : "Let's create your first invoice!"}
      </p>
      <button
        onClick={() => onComplete({ created: true })}
        className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
      >
        {language === 'hi' ? 'बिल बनाएं' : 'Create Invoice'}
      </button>
    </div>
  );
}

// Setup GST Form (simplified)
function SetupGSTForm({ language, onComplete }: any) {
  const [gstin, setGstin] = useState('');

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="onboarding-gstin" className="block text-sm font-medium text-gray-700 mb-1">
          GSTIN
        </label>
        <input
          id="onboarding-gstin"
          type="text"
          value={gstin}
          onChange={(e) => setGstin(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          placeholder={language === 'hi' ? 'अपना GSTIN दर्ज करें' : 'Enter your GSTIN'}
        />
      </div>
      <p className="text-sm text-gray-600">
        {language === 'hi'
          ? 'आप इसे बाद में सेटिंग्स में भी जोड़ सकते हैं'
          : 'You can also add this later in settings'}
      </p>
      <button
        onClick={() => onComplete({ gstin })}
        className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
      >
        {language === 'hi' ? 'जारी रखें' : 'Continue'}
      </button>
    </div>
  );
}
