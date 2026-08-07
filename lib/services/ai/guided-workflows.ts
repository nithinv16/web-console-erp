// @ts-nocheck
/**
 * Guided Workflows Service
 * 
 * Provides interactive tutorials, step-by-step guidance, and contextual help
 * for users learning the ERP system. Supports multilingual tutorials with
 * animated highlights and progress tracking.
 * 
 * Requirements: 19.1, 19.2, 19.3, 19.4, 28.5
 */

// Simple logger for the service
class Logger {
  constructor(private serviceName: string) {}
  
  info(message: string, ...args: any[]) {
    console.log(`[${this.serviceName}] ${message}`, ...args);
  }
  
  warn(message: string, ...args: any[]) {
    console.warn(`[${this.serviceName}] ${message}`, ...args);
  }
  
  error(message: string, ...args: any[]) {
    console.error(`[${this.serviceName}] ${message}`, ...args);
  }
}

// Tutorial step types
export type TutorialAction = 'highlight' | 'click' | 'input' | 'wait' | 'navigate';

export interface TutorialStep {
  id: string;
  title: string;
  description: string;
  targetElement: string; // CSS selector
  action: TutorialAction;
  helpText: string;
  videoUrl?: string;
  imageUrl?: string;
  expectedValue?: string; // For validation
  nextStepDelay?: number; // ms to wait before next step
}

export interface Tutorial {
  id: string;
  title: string;
  description: string;
  steps: TutorialStep[];
  estimatedTime: number; // minutes
  category: 'getting-started' | 'sales' | 'inventory' | 'finance' | 'gst' | 'advanced';
  priority: number; // 1 = highest
  language: string;
  prerequisites?: string[]; // Tutorial IDs that should be completed first
  tags: string[];
}

export interface OnboardingProgress {
  userId: string;
  currentStep: number;
  completedTutorials: string[];
  skippedSteps: string[];
  businessSetup: boolean;
  firstInvoiceCreated: boolean;
  gstConfigured: boolean;
  productsAdded: boolean;
  customersAdded: boolean;
  startedAt: Date;
  lastActiveAt: Date;
}

export interface UserActivity {
  userId: string;
  screenId: string;
  startTime: Date;
  endTime?: Date;
  actions: string[];
  stuckDuration?: number; // seconds
}

export interface ContextualHelp {
  screenId: string;
  language: string;
  title: string;
  content: string;
  relatedTutorials: string[];
  quickTips: string[];
  videoUrl?: string;
}

export class GuidedWorkflows {
  private tutorials: Map<string, Tutorial> = new Map();
  private userProgress: Map<string, OnboardingProgress> = new Map();
  private userActivity: Map<string, UserActivity> = new Map();
  private contextualHelp: Map<string, Map<string, ContextualHelp>> = new Map();
  private logger: Logger;
  
  // Threshold for detecting user confusion (seconds)
  private readonly STUCK_THRESHOLD = 30;

  constructor() {
    this.logger = new Logger('GuidedWorkflows');
    this.initializeTutorials();
    this.initializeContextualHelp();
  }
  
  /**
   * Handle errors gracefully
   */
  private handleError<T>(error: unknown, defaultValue?: T): T {
    this.logger.error('Error occurred:', error);
    if (defaultValue !== undefined) {
      return defaultValue;
    }
    throw error;
  }

  /**
   * Initialize common tutorials for the system
   */
  private initializeTutorials(): void {
    // Tutorial 1: Create Invoice (Hindi)
    this.tutorials.set('create-invoice-hi', {
      id: 'create-invoice-hi',
      title: 'Bill Kaise Banaye',
      description: 'Apna pehla bill banane ka tarika seekhein',
      estimatedTime: 5,
      category: 'getting-started',
      priority: 1,
      language: 'hi',
      tags: ['invoice', 'sales', 'beginner'],
      steps: [
        {
          id: 'step-1',
          title: 'Sales Menu Kholein',
          description: 'Sidebar mein "Sales" option par click karein',
          targetElement: '[data-tutorial="sales-menu"]',
          action: 'click',
          helpText: 'Yeh menu aapko sales related features dikhayega'
        },
        {
          id: 'step-2',
          title: 'New Invoice Button',
          description: '"New Invoice" button par click karein',
          targetElement: '[data-tutorial="new-invoice-btn"]',
          action: 'click',
          helpText: 'Yeh button naya bill banane ke liye hai'
        },
        {
          id: 'step-3',
          title: 'Customer Select Karein',
          description: 'Customer ka naam ya phone number type karein',
          targetElement: '[data-tutorial="customer-select"]',
          action: 'input',
          helpText: 'Aap customer ka naam ya phone number se search kar sakte hain',
          expectedValue: 'customer'
        },
        {
          id: 'step-4',
          title: 'Product Add Karein',
          description: 'Product select karein aur quantity enter karein',
          targetElement: '[data-tutorial="product-select"]',
          action: 'input',
          helpText: 'Aap multiple products add kar sakte hain',
          expectedValue: 'product'
        },
        {
          id: 'step-5',
          title: 'Bill Save Karein',
          description: '"Save Invoice" button par click karein',
          targetElement: '[data-tutorial="save-invoice-btn"]',
          action: 'click',
          helpText: 'Aapka bill save ho jayega aur print kar sakte hain'
        }
      ]
    });

    // Tutorial 2: Create Invoice (English)
    this.tutorials.set('create-invoice-en', {
      id: 'create-invoice-en',
      title: 'How to Create Invoice',
      description: 'Learn how to create your first invoice',
      estimatedTime: 5,
      category: 'getting-started',
      priority: 1,
      language: 'en',
      tags: ['invoice', 'sales', 'beginner'],
      steps: [
        {
          id: 'step-1',
          title: 'Open Sales Menu',
          description: 'Click on "Sales" option in the sidebar',
          targetElement: '[data-tutorial="sales-menu"]',
          action: 'click',
          helpText: 'This menu shows all sales-related features'
        },
        {
          id: 'step-2',
          title: 'New Invoice Button',
          description: 'Click on "New Invoice" button',
          targetElement: '[data-tutorial="new-invoice-btn"]',
          action: 'click',
          helpText: 'This button creates a new invoice'
        },
        {
          id: 'step-3',
          title: 'Select Customer',
          description: 'Type customer name or phone number',
          targetElement: '[data-tutorial="customer-select"]',
          action: 'input',
          helpText: 'You can search by name or phone number',
          expectedValue: 'customer'
        },
        {
          id: 'step-4',
          title: 'Add Products',
          description: 'Select product and enter quantity',
          targetElement: '[data-tutorial="product-select"]',
          action: 'input',
          helpText: 'You can add multiple products',
          expectedValue: 'product'
        },
        {
          id: 'step-5',
          title: 'Save Invoice',
          description: 'Click "Save Invoice" button',
          targetElement: '[data-tutorial="save-invoice-btn"]',
          action: 'click',
          helpText: 'Your invoice will be saved and ready to print'
        }
      ]
    });

    // Tutorial 3: Add Product
    this.tutorials.set('add-product-hi', {
      id: 'add-product-hi',
      title: 'Product Kaise Add Karein',
      description: 'Naya product add karne ka tarika',
      estimatedTime: 4,
      category: 'inventory',
      priority: 2,
      language: 'hi',
      tags: ['product', 'inventory', 'beginner'],
      steps: [
        {
          id: 'step-1',
          title: 'Inventory Menu',
          description: 'Sidebar mein "Inventory" par click karein',
          targetElement: '[data-tutorial="inventory-menu"]',
          action: 'click',
          helpText: 'Yahan aap apne products manage kar sakte hain'
        },
        {
          id: 'step-2',
          title: 'Products Section',
          description: '"Products" option select karein',
          targetElement: '[data-tutorial="products-link"]',
          action: 'click',
          helpText: 'Yeh aapke saare products dikhayega'
        },
        {
          id: 'step-3',
          title: 'Add Product Button',
          description: '"Add Product" button par click karein',
          targetElement: '[data-tutorial="add-product-btn"]',
          action: 'click',
          helpText: 'Naya product add karne ke liye'
        },
        {
          id: 'step-4',
          title: 'Product Details',
          description: 'Product ka naam, price aur HSN code enter karein',
          targetElement: '[data-tutorial="product-form"]',
          action: 'input',
          helpText: 'HSN code GST ke liye zaroori hai',
          expectedValue: 'product-details'
        }
      ]
    });

    // Tutorial 4: Record Payment
    this.tutorials.set('record-payment-hi', {
      id: 'record-payment-hi',
      title: 'Payment Record Kaise Karein',
      description: 'Customer se payment receive karne ka tarika',
      estimatedTime: 3,
      category: 'finance',
      priority: 3,
      language: 'hi',
      tags: ['payment', 'finance', 'beginner'],
      steps: [
        {
          id: 'step-1',
          title: 'Finance Menu',
          description: '"Finance" menu kholein',
          targetElement: '[data-tutorial="finance-menu"]',
          action: 'click',
          helpText: 'Yahan aap payments manage kar sakte hain'
        },
        {
          id: 'step-2',
          title: 'Payments Section',
          description: '"Payments" option select karein',
          targetElement: '[data-tutorial="payments-link"]',
          action: 'click',
          helpText: 'Saare payments yahan dikhenge'
        },
        {
          id: 'step-3',
          title: 'Record Payment',
          description: '"Record Payment" button par click karein',
          targetElement: '[data-tutorial="record-payment-btn"]',
          action: 'click',
          helpText: 'Naya payment record karne ke liye'
        }
      ]
    });

    // Tutorial 5: Check Stock
    this.tutorials.set('check-stock-hi', {
      id: 'check-stock-hi',
      title: 'Stock Kaise Check Karein',
      description: 'Apna current stock dekhne ka tarika',
      estimatedTime: 2,
      category: 'inventory',
      priority: 4,
      language: 'hi',
      tags: ['stock', 'inventory', 'beginner'],
      steps: [
        {
          id: 'step-1',
          title: 'Inventory Dashboard',
          description: '"Inventory" menu mein "Dashboard" par click karein',
          targetElement: '[data-tutorial="inventory-dashboard"]',
          action: 'click',
          helpText: 'Yahan aapko stock summary dikhega'
        },
        {
          id: 'step-2',
          title: 'Stock Levels',
          description: 'Products ki list mein stock levels dekh sakte hain',
          targetElement: '[data-tutorial="stock-levels"]',
          action: 'highlight',
          helpText: 'Low stock items red color mein dikhenge'
        }
      ]
    });

    // Tutorial 6: GST Filing
    this.tutorials.set('gst-filing-hi', {
      id: 'gst-filing-hi',
      title: 'GST Return Kaise Bharen',
      description: 'GST return file karne ka complete process',
      estimatedTime: 6,
      category: 'gst',
      priority: 5,
      language: 'hi',
      tags: ['gst', 'compliance', 'advanced'],
      steps: [
        {
          id: 'step-1',
          title: 'Finance Menu',
          description: '"Finance" menu kholein',
          targetElement: '[data-tutorial="finance-menu"]',
          action: 'click',
          helpText: 'GST features finance section mein hain'
        },
        {
          id: 'step-2',
          title: 'GST Returns',
          description: '"GST Returns" option select karein',
          targetElement: '[data-tutorial="gst-returns-link"]',
          action: 'click',
          helpText: 'Yahan aap GST returns manage kar sakte hain'
        },
        {
          id: 'step-3',
          title: 'Select Period',
          description: 'Return period select karein (month aur year)',
          targetElement: '[data-tutorial="period-select"]',
          action: 'input',
          helpText: 'Jis mahine ka return bharna hai wo select karein',
          expectedValue: 'period'
        },
        {
          id: 'step-4',
          title: 'Review Data',
          description: 'Sales aur purchase data review karein',
          targetElement: '[data-tutorial="gst-data-review"]',
          action: 'highlight',
          helpText: 'System automatically data calculate kar dega'
        },
        {
          id: 'step-5',
          title: 'Generate Return',
          description: '"Generate GSTR-1" button par click karein',
          targetElement: '[data-tutorial="generate-gstr1-btn"]',
          action: 'click',
          helpText: 'Yeh return file ready kar dega'
        },
        {
          id: 'step-6',
          title: 'File Return',
          description: '"File Return" button se GST portal par file karein',
          targetElement: '[data-tutorial="file-return-btn"]',
          action: 'click',
          helpText: 'System automatically GST portal par file kar dega'
        }
      ]
    });
  }

  /**
   * Initialize contextual help for different screens
   */
  private initializeContextualHelp(): void {
    // Dashboard help
    this.setContextualHelp('dashboard', 'hi', {
      screenId: 'dashboard',
      language: 'hi',
      title: 'Dashboard Kaise Use Karein',
      content: 'Dashboard aapko business ka quick overview deta hai. Yahan aap daily sales, pending payments, low stock items aur important alerts dekh sakte hain.',
      relatedTutorials: ['create-invoice-hi', 'check-stock-hi'],
      quickTips: [
        'Cards par click karke detailed view dekh sakte hain',
        'Dashboard har 5 minute mein automatically update hota hai',
        'Aap language switcher se apni preferred language select kar sakte hain'
      ]
    });

    this.setContextualHelp('dashboard', 'en', {
      screenId: 'dashboard',
      language: 'en',
      title: 'How to Use Dashboard',
      content: 'Dashboard gives you a quick overview of your business. Here you can see daily sales, pending payments, low stock items and important alerts.',
      relatedTutorials: ['create-invoice-en'],
      quickTips: [
        'Click on cards to see detailed view',
        'Dashboard automatically updates every 5 minutes',
        'You can select your preferred language from language switcher'
      ]
    });

    // Invoice creation help
    this.setContextualHelp('invoice-create', 'hi', {
      screenId: 'invoice-create',
      language: 'hi',
      title: 'Invoice Banane Mein Madad',
      content: 'Invoice banane ke liye customer select karein, products add karein aur save karein. System automatically GST calculate kar dega.',
      relatedTutorials: ['create-invoice-hi'],
      quickTips: [
        'Customer ka phone number type karke quickly search kar sakte hain',
        'Products ke liye barcode scanner use kar sakte hain',
        'Voice input se bhi invoice bana sakte hain'
      ],
      videoUrl: '/tutorials/create-invoice-hi.mp4'
    });

    // Inventory management help
    this.setContextualHelp('inventory', 'hi', {
      screenId: 'inventory',
      language: 'hi',
      title: 'Inventory Management',
      content: 'Yahan aap apne products, stock levels aur inventory movements manage kar sakte hain.',
      relatedTutorials: ['add-product-hi', 'check-stock-hi'],
      quickTips: [
        'Low stock items automatically highlight honge',
        'Aap bulk import se multiple products ek saath add kar sakte hain',
        'Stock alerts set kar sakte hain'
      ]
    });
  }

  /**
   * Start a tutorial for a user
   */
  async startTutorial(tutorialId: string, userId: string): Promise<Tutorial | null> {
    try {
      const tutorial = this.tutorials.get(tutorialId);
      if (!tutorial) {
        this.logger.warn(`Tutorial not found: ${tutorialId}`);
        return null;
      }

      // Initialize or update user progress
      let progress = this.userProgress.get(userId);
      if (!progress) {
        progress = {
          userId,
          currentStep: 0,
          completedTutorials: [],
          skippedSteps: [],
          businessSetup: false,
          firstInvoiceCreated: false,
          gstConfigured: false,
          productsAdded: false,
          customersAdded: false,
          startedAt: new Date(),
          lastActiveAt: new Date()
        };
        this.userProgress.set(userId, progress);
      }

      progress.currentStep = 0;
      progress.lastActiveAt = new Date();

      this.logger.info(`Started tutorial ${tutorialId} for user ${userId}`);
      return tutorial;
    } catch (error) {
      return this.handleError(error, null);
    }
  }

  /**
   * Get the next step in the current tutorial
   */
  async getNextStep(userId: string, tutorialId: string): Promise<TutorialStep | null> {
    try {
      const tutorial = this.tutorials.get(tutorialId);
      const progress = this.userProgress.get(userId);

      if (!tutorial || !progress) {
        return null;
      }

      if (progress.currentStep >= tutorial.steps.length) {
        // Tutorial completed
        await this.markTutorialComplete(userId, tutorialId);
        return null;
      }

      const step = tutorial.steps[progress.currentStep];
      return step;
    } catch (error) {
      return this.handleError(error, null);
    }
  }

  /**
   * Mark a step as complete and move to next
   */
  async markStepComplete(userId: string, tutorialId: string, stepId: string): Promise<void> {
    try {
      const progress = this.userProgress.get(userId);
      if (!progress) {
        return;
      }

      progress.currentStep++;
      progress.lastActiveAt = new Date();

      this.logger.info(`User ${userId} completed step ${stepId} in tutorial ${tutorialId}`);
    } catch (error) {
      this.handleError(error);
    }
  }

  /**
   * Mark entire tutorial as complete
   */
  async markTutorialComplete(userId: string, tutorialId: string): Promise<void> {
    try {
      const progress = this.userProgress.get(userId);
      if (!progress) {
        return;
      }

      if (!progress.completedTutorials.includes(tutorialId)) {
        progress.completedTutorials.push(tutorialId);
      }

      progress.lastActiveAt = new Date();

      // Check for milestone achievements
      await this.checkMilestones(userId);

      this.logger.info(`User ${userId} completed tutorial ${tutorialId}`);
    } catch (error) {
      this.handleError(error);
    }
  }

  /**
   * Skip a tutorial step
   */
  async skipStep(userId: string, tutorialId: string, stepId: string): Promise<void> {
    try {
      const progress = this.userProgress.get(userId);
      if (!progress) {
        return;
      }

      progress.skippedSteps.push(stepId);
      progress.currentStep++;
      progress.lastActiveAt = new Date();

      this.logger.info(`User ${userId} skipped step ${stepId} in tutorial ${tutorialId}`);
    } catch (error) {
      this.handleError(error);
    }
  }

  /**
   * Suggest relevant tutorial based on context
   */
  async suggestTutorial(context: string, userId: string, language: string = 'hi'): Promise<Tutorial | null> {
    try {
      const progress = this.userProgress.get(userId);
      
      // Find tutorials matching context and language
      const matchingTutorials = Array.from(this.tutorials.values())
        .filter(t => 
          t.language === language &&
          (t.tags.includes(context) || t.category === context) &&
          (!progress || !progress.completedTutorials.includes(t.id))
        )
        .sort((a, b) => a.priority - b.priority);

      return matchingTutorials[0] || null;
    } catch (error) {
      return this.handleError(error, null);
    }
  }

  /**
   * Track user activity on a screen
   */
  async trackUserActivity(userId: string, screenId: string, action: string): Promise<void> {
    try {
      let activity = this.userActivity.get(userId);
      
      if (!activity || activity.screenId !== screenId) {
        // New screen or new user
        activity = {
          userId,
          screenId,
          startTime: new Date(),
          actions: [action]
        };
        this.userActivity.set(userId, activity);
      } else {
        activity.actions.push(action);
      }

      // Check if user is stuck
      const duration = (new Date().getTime() - activity.startTime.getTime()) / 1000;
      if (duration > this.STUCK_THRESHOLD && activity.actions.length < 2) {
        activity.stuckDuration = duration;
        await this.offerHelp(userId, screenId);
      }
    } catch (error) {
      this.handleError(error);
    }
  }

  /**
   * Detect if user is confused and offer help
   */
  private async offerHelp(userId: string, screenId: string): Promise<void> {
    try {
      const progress = this.userProgress.get(userId);
      const language = 'hi'; // Default, should come from user preferences

      // Get contextual help for this screen
      const help = this.getContextualHelp(screenId, language);
      
      if (help && help.relatedTutorials.length > 0) {
        // Suggest the first related tutorial
        const tutorialId = help.relatedTutorials[0];
        this.logger.info(`Offering help to user ${userId} on screen ${screenId}: tutorial ${tutorialId}`);
        
        // In a real implementation, this would trigger a UI notification
        // For now, just log it
      }
    } catch (error) {
      this.handleError(error);
    }
  }

  /**
   * Get contextual help for a screen
   */
  getContextualHelp(screenId: string, language: string): ContextualHelp | null {
    const screenHelp = this.contextualHelp.get(screenId);
    if (!screenHelp) {
      return null;
    }
    return screenHelp.get(language) || null;
  }

  /**
   * Set contextual help for a screen
   */
  private setContextualHelp(screenId: string, language: string, help: ContextualHelp): void {
    if (!this.contextualHelp.has(screenId)) {
      this.contextualHelp.set(screenId, new Map());
    }
    this.contextualHelp.get(screenId)!.set(language, help);
  }

  /**
   * Generate contextual help text for a screen
   */
  async generateContextualHelp(screenId: string, language: string): Promise<string> {
    try {
      const help = this.getContextualHelp(screenId, language);
      if (help) {
        return help.content;
      }

      // Generate generic help
      if (language === 'hi') {
        return 'Madad chahiye? Help button par click karein ya tutorial dekhein.';
      } else {
        return 'Need help? Click the help button or watch a tutorial.';
      }
    } catch (error) {
      return this.handleError(error, '');
    }
  }

  /**
   * Get all available tutorials
   */
  getAllTutorials(language?: string): Tutorial[] {
    const tutorials = Array.from(this.tutorials.values());
    if (language) {
      return tutorials.filter(t => t.language === language);
    }
    return tutorials;
  }

  /**
   * Get tutorials by category
   */
  getTutorialsByCategory(category: Tutorial['category'], language: string = 'hi'): Tutorial[] {
    return Array.from(this.tutorials.values())
      .filter(t => t.category === category && t.language === language)
      .sort((a, b) => a.priority - b.priority);
  }

  /**
   * Get user's onboarding progress
   */
  getOnboardingProgress(userId: string): OnboardingProgress | null {
    return this.userProgress.get(userId) || null;
  }

  /**
   * Update onboarding milestone
   */
  async updateMilestone(
    userId: string,
    milestone: keyof Pick<OnboardingProgress, 'businessSetup' | 'firstInvoiceCreated' | 'gstConfigured' | 'productsAdded' | 'customersAdded'>
  ): Promise<void> {
    try {
      let progress = this.userProgress.get(userId);
      if (!progress) {
        progress = {
          userId,
          currentStep: 0,
          completedTutorials: [],
          skippedSteps: [],
          businessSetup: false,
          firstInvoiceCreated: false,
          gstConfigured: false,
          productsAdded: false,
          customersAdded: false,
          startedAt: new Date(),
          lastActiveAt: new Date()
        };
        this.userProgress.set(userId, progress);
      }

      progress[milestone] = true;
      progress.lastActiveAt = new Date();

      await this.checkMilestones(userId);

      this.logger.info(`User ${userId} achieved milestone: ${milestone}`);
    } catch (error) {
      this.handleError(error);
    }
  }

  /**
   * Check and celebrate milestones
   */
  private async checkMilestones(userId: string): Promise<void> {
    const progress = this.userProgress.get(userId);
    if (!progress) {
      return;
    }

    // Check for completion of all onboarding steps
    if (
      progress.businessSetup &&
      progress.firstInvoiceCreated &&
      progress.productsAdded &&
      progress.customersAdded
    ) {
      this.logger.info(`User ${userId} completed onboarding!`);
      // In real implementation, trigger celebration UI
    }
  }

  /**
   * Get recommended next tutorial for user
   */
  async getRecommendedTutorial(userId: string, language: string = 'hi'): Promise<Tutorial | null> {
    try {
      const progress = this.userProgress.get(userId);
      
      // Get uncompleted tutorials
      const availableTutorials = Array.from(this.tutorials.values())
        .filter(t => 
          t.language === language &&
          (!progress || !progress.completedTutorials.includes(t.id))
        )
        .sort((a, b) => a.priority - b.priority);

      // Return highest priority uncompleted tutorial
      return availableTutorials[0] || null;
    } catch (error) {
      return this.handleError(error, null);
    }
  }

  /**
   * Search tutorials by keyword
   */
  searchTutorials(query: string, language: string = 'hi'): Tutorial[] {
    const lowerQuery = query.toLowerCase();
    return Array.from(this.tutorials.values())
      .filter(t => 
        t.language === language &&
        (t.title.toLowerCase().includes(lowerQuery) ||
         t.description.toLowerCase().includes(lowerQuery) ||
         t.tags.some(tag => tag.toLowerCase().includes(lowerQuery)))
      )
      .sort((a, b) => a.priority - b.priority);
  }
}

// Export singleton instance
export const guidedWorkflows = new GuidedWorkflows();
