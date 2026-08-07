/**
 * Simplified UI Components for Non-Tech Users
 * 
 * Export all simplified UI components for easy importing
 */

// Simplified UI Components
export { SimplifiedButton } from './SimplifiedButton';
export type { SimplifiedButtonProps, ButtonColor, ButtonSize } from './SimplifiedButton';

export { DashboardCard } from './DashboardCard';
export type { DashboardCardProps, TrendDirection, CardColor } from './DashboardCard';

export { ProgressSteps } from './ProgressSteps';
export type { ProgressStepsProps, Step } from './ProgressSteps';

export { SimplifiedForm, SimplifiedFormField } from './SimplifiedForm';
export type { SimplifiedFormProps, FormFieldProps } from './SimplifiedForm';

// Voice Components
export { VoiceButton } from './VoiceButton';
export type { VoiceButtonProps } from './VoiceButton';

export { VoiceInputField } from './VoiceInputField';
export { VoiceCommandHelp } from './VoiceCommandHelp';

// Language Components
export { LanguageSelector } from './LanguageSelector';
export type { LanguageSelectorProps } from './LanguageSelector';

// Guided Workflows and Onboarding Components
export { default as TutorialOverlay } from './TutorialOverlay';
export { default as TutorialCard } from './TutorialCard';
export { default as TutorialList } from './TutorialList';
export { default as OnboardingWizard } from './OnboardingWizard';
export { default as ContextualHelp } from './ContextualHelp';
export { default as VideoTutorialLibrary } from './VideoTutorialLibrary';
export { default as VirtualAssistant } from './VirtualAssistant';

// Smart Defaults and Auto-Fill Components
export { default as CustomerAutoComplete } from './CustomerAutoComplete';
export { default as ProductSuggestions, CompactProductSuggestions } from './ProductSuggestions';
export { default as TransactionAutoFill, GSTRateAutoFill, AutoCalculateTotals } from './TransactionAutoFill';

// Offline and Sync Components
export { default as OnlineOfflineIndicator } from './OnlineOfflineIndicator';
export { default as ConflictResolutionDialog } from './ConflictResolutionDialog';

// Quick Actions and Keyboard Shortcuts Components
export { default as QuickActionsFAB } from './QuickActionsFAB';
export { default as CommandPalette } from './CommandPalette';
export { default as RecentActionsMenu } from './RecentActionsMenu';
export { default as BulkOperationDialog } from './BulkOperationDialog';
export { default as QuickBarcodeScanner } from './QuickBarcodeScanner';
export { default as ShortcutHint } from './ShortcutHint';

// AI Insights and Intelligence Components
export { default as AIInsightsCard } from './AIInsightsCard';

// Accessibility Components
export { default as TextSizeControl } from './TextSizeControl';
export { default as HighContrastToggle } from './HighContrastToggle';
export { default as ScreenReaderSupport } from './ScreenReaderSupport';
export { 
  useScreenReaderAnnouncement,
  AccessibleElement,
  AccessibleFormField,
  AccessibleButton,
  AccessibleTable
} from './ScreenReaderSupport';
export { default as OneHandedModeToggle, OneHandedLayout } from './OneHandedModeToggle';
export { default as VoiceOutputControl, useVoiceOutput, VoiceAnnouncer } from './VoiceOutputControl';
export { 
  default as KeyboardNavigationGuide,
  useKeyboardNavigation,
  KeyboardAccessible
} from './KeyboardNavigationGuide';
