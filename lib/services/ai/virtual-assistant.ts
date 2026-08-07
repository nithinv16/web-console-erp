// @ts-nocheck
/**
 * Virtual Assistant Service
 * 
 * Provides proactive guidance, daily tips, and adaptive assistance
 * for new users during their first week.
 * 
 * Requirements: 19.6, 28.6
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

export interface DailyTip {
  id: string;
  day: number; // 1-7 for first week
  title: string;
  message: string;
  actionLabel?: string;
  actionUrl?: string;
  language: string;
  priority: 'high' | 'medium' | 'low';
}

export interface ProactiveGuidance {
  id: string;
  trigger: string; // What triggered this guidance
  message: string;
  helpfulLinks: { label: string; url: string }[];
  language: string;
  dismissible: boolean;
}

export interface UserSkillLevel {
  userId: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  completedTasks: string[];
  strugglingAreas: string[];
  strengths: string[];
  lastAssessment: Date;
}

export class VirtualAssistant {
  private userSkillLevels: Map<string, UserSkillLevel> = new Map();
  private dailyTips: Map<string, DailyTip[]> = new Map();
  private sentTips: Map<string, Set<string>> = new Map(); // userId -> tip IDs
  private logger: Logger;

  constructor() {
    this.logger = new Logger('VirtualAssistant');
    this.initializeDailyTips();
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
   * Initialize daily tips for the first week
   */
  private initializeDailyTips(): void {
    // Hindi tips
    const hindiTips: DailyTip[] = [
      {
        id: 'day1-hi',
        day: 1,
        title: 'स्वागत है! 👋',
        message: 'आज आप अपना पहला बिल बना सकते हैं। यह बहुत आसान है! Sales मेनू में जाएं और "New Invoice" पर क्लिक करें।',
        actionLabel: 'बिल बनाएं',
        actionUrl: '/sales/invoices/new',
        language: 'hi',
        priority: 'high'
      },
      {
        id: 'day2-hi',
        day: 2,
        title: 'उत्पाद जोड़ें 📦',
        message: 'आज अपने उत्पाद कैटलॉग में कुछ आइटम जोड़ें। यह आपको तेज़ी से बिल बनाने में मदद करेगा।',
        actionLabel: 'उत्पाद जोड़ें',
        actionUrl: '/inventory/products',
        language: 'hi',
        priority: 'high'
      },
      {
        id: 'day3-hi',
        day: 3,
        title: 'ग्राहक प्रबंधन 👥',
        message: 'अपने नियमित ग्राहकों को सिस्टम में जोड़ें। इससे आप उनका उधार खाता आसानी से ट्रैक कर सकेंगे।',
        actionLabel: 'ग्राहक जोड़ें',
        actionUrl: '/sales/customers',
        language: 'hi',
        priority: 'medium'
      },
      {
        id: 'day4-hi',
        day: 4,
        title: 'पेमेंट ट्रैकिंग 💰',
        message: 'आज सीखें कि पेमेंट कैसे रिकॉर्ड करें और उधार कैसे ट्रैक करें। यह आपके कैश फ्लो को बेहतर बनाएगा।',
        actionLabel: 'पेमेंट देखें',
        actionUrl: '/finance/payments',
        language: 'hi',
        priority: 'high'
      },
      {
        id: 'day5-hi',
        day: 5,
        title: 'स्टॉक मैनेजमेंट 📊',
        message: 'अपने स्टॉक लेवल चेक करें और low stock alerts सेट करें। इससे आप कभी स्टॉक आउट नहीं होंगे।',
        actionLabel: 'स्टॉक देखें',
        actionUrl: '/inventory/dashboard',
        language: 'hi',
        priority: 'medium'
      },
      {
        id: 'day6-hi',
        day: 6,
        title: 'रिपोर्ट्स देखें 📈',
        message: 'अपने बिज़नेस की परफॉर्मेंस देखें। Sales reports और profit margins चेक करें।',
        actionLabel: 'रिपोर्ट्स देखें',
        actionUrl: '/reports',
        language: 'hi',
        priority: 'low'
      },
      {
        id: 'day7-hi',
        day: 7,
        title: 'बधाई हो! 🎉',
        message: 'आपने पहला हफ्ता पूरा कर लिया! अब आप सिस्टम के सभी फीचर्स explore कर सकते हैं। GST filing भी देख सकते हैं।',
        actionLabel: 'GST सेटअप',
        actionUrl: '/finance/gst',
        language: 'hi',
        priority: 'medium'
      }
    ];

    // English tips
    const englishTips: DailyTip[] = [
      {
        id: 'day1-en',
        day: 1,
        title: 'Welcome! 👋',
        message: 'Today you can create your first invoice. It\'s very easy! Go to Sales menu and click "New Invoice".',
        actionLabel: 'Create Invoice',
        actionUrl: '/sales/invoices/new',
        language: 'en',
        priority: 'high'
      },
      {
        id: 'day2-en',
        day: 2,
        title: 'Add Products 📦',
        message: 'Today add some items to your product catalog. This will help you create invoices faster.',
        actionLabel: 'Add Products',
        actionUrl: '/inventory/products',
        language: 'en',
        priority: 'high'
      },
      {
        id: 'day3-en',
        day: 3,
        title: 'Customer Management 👥',
        message: 'Add your regular customers to the system. This will help you track their credit accounts easily.',
        actionLabel: 'Add Customers',
        actionUrl: '/sales/customers',
        language: 'en',
        priority: 'medium'
      },
      {
        id: 'day4-en',
        day: 4,
        title: 'Payment Tracking 💰',
        message: 'Learn how to record payments and track credit. This will improve your cash flow management.',
        actionLabel: 'View Payments',
        actionUrl: '/finance/payments',
        language: 'en',
        priority: 'high'
      },
      {
        id: 'day5-en',
        day: 5,
        title: 'Stock Management 📊',
        message: 'Check your stock levels and set low stock alerts. This ensures you never run out of stock.',
        actionLabel: 'View Stock',
        actionUrl: '/inventory/dashboard',
        language: 'en',
        priority: 'medium'
      },
      {
        id: 'day6-en',
        day: 6,
        title: 'View Reports 📈',
        message: 'See your business performance. Check sales reports and profit margins.',
        actionLabel: 'View Reports',
        actionUrl: '/reports',
        language: 'en',
        priority: 'low'
      },
      {
        id: 'day7-en',
        day: 7,
        title: 'Congratulations! 🎉',
        message: 'You completed your first week! Now you can explore all system features. Also check out GST filing.',
        actionLabel: 'GST Setup',
        actionUrl: '/finance/gst',
        language: 'en',
        priority: 'medium'
      }
    ];

    this.dailyTips.set('hi', hindiTips);
    this.dailyTips.set('en', englishTips);
  }

  /**
   * Get daily tip for user based on their registration date
   */
  async getDailyTip(userId: string, registrationDate: Date, language: string = 'hi'): Promise<DailyTip | null> {
    try {
      // Calculate which day of the first week the user is on
      const now = new Date();
      const daysSinceRegistration = Math.floor(
        (now.getTime() - registrationDate.getTime()) / (1000 * 60 * 60 * 24)
      ) + 1;

      // Only show tips for first 7 days
      if (daysSinceRegistration > 7) {
        return null;
      }

      const tips = this.dailyTips.get(language) || this.dailyTips.get('hi')!;
      const tip = tips.find(t => t.day === daysSinceRegistration);

      if (!tip) {
        return null;
      }

      // Check if tip was already sent today
      const sentToday = this.sentTips.get(userId);
      if (sentToday && sentToday.has(tip.id)) {
        return null;
      }

      // Mark tip as sent
      if (!this.sentTips.has(userId)) {
        this.sentTips.set(userId, new Set());
      }
      this.sentTips.get(userId)!.add(tip.id);

      this.logger.info(`Sending daily tip ${tip.id} to user ${userId}`);
      return tip;
    } catch (error) {
      return this.handleError(error, null);
    }
  }

  /**
   * Assess user's skill level based on their activity
   */
  async assessSkillLevel(userId: string, userActivity: {
    completedTasks: string[];
    timeSpentOnTasks: Record<string, number>;
    errorsEncountered: string[];
    helpRequestsCount: number;
  }): Promise<UserSkillLevel> {
    try {
      let level: 'beginner' | 'intermediate' | 'advanced' = 'beginner';
      const strugglingAreas: string[] = [];
      const strengths: string[] = [];

      // Analyze completed tasks
      const taskCount = userActivity.completedTasks.length;
      if (taskCount > 20) {
        level = 'advanced';
      } else if (taskCount > 10) {
        level = 'intermediate';
      }

      // Identify struggling areas (tasks that took too long)
      Object.entries(userActivity.timeSpentOnTasks).forEach(([task, time]) => {
        if (time > 300) { // More than 5 minutes
          strugglingAreas.push(task);
        } else if (time < 60) { // Less than 1 minute
          strengths.push(task);
        }
      });

      // Factor in help requests
      if (userActivity.helpRequestsCount > 10) {
        level = 'beginner';
      }

      const skillLevel: UserSkillLevel = {
        userId,
        level,
        completedTasks: userActivity.completedTasks,
        strugglingAreas,
        strengths,
        lastAssessment: new Date()
      };

      this.userSkillLevels.set(userId, skillLevel);
      this.logger.info(`Assessed skill level for user ${userId}: ${level}`);

      return skillLevel;
    } catch (error) {
      return this.handleError(error, {
        userId,
        level: 'beginner',
        completedTasks: [],
        strugglingAreas: [],
        strengths: [],
        lastAssessment: new Date()
      });
    }
  }

  /**
   * Generate proactive guidance based on user context
   */
  async generateProactiveGuidance(
    userId: string,
    context: {
      currentScreen: string;
      recentActions: string[];
      timeOnScreen: number;
    },
    language: string = 'hi'
  ): Promise<ProactiveGuidance | null> {
    try {
      const skillLevel = this.userSkillLevels.get(userId);

      // Don't interrupt advanced users
      if (skillLevel && skillLevel.level === 'advanced') {
        return null;
      }

      // Generate guidance based on context
      let guidance: ProactiveGuidance | null = null;

      // User stuck on invoice creation
      if (context.currentScreen === 'invoice-create' && context.timeOnScreen > 120) {
        guidance = {
          id: 'invoice-help',
          trigger: 'stuck-on-invoice',
          message: language === 'hi'
            ? 'क्या आपको बिल बनाने में मदद चाहिए? हम आपको step-by-step गाइड कर सकते हैं।'
            : 'Need help creating an invoice? We can guide you step-by-step.',
          helpfulLinks: [
            { label: language === 'hi' ? 'वीडियो ट्यूटोरियल देखें' : 'Watch Video Tutorial', url: '/tutorials/create-invoice' },
            { label: language === 'hi' ? 'इंटरैक्टिव गाइड शुरू करें' : 'Start Interactive Guide', url: '/tutorials/interactive/invoice' }
          ],
          language,
          dismissible: true
        };
      }

      // User hasn't added products yet
      if (context.currentScreen === 'dashboard' && context.recentActions.includes('view-products') === false) {
        guidance = {
          id: 'add-products-reminder',
          trigger: 'no-products',
          message: language === 'hi'
            ? 'अपने उत्पाद जोड़ें ताकि आप तेज़ी से बिल बना सकें।'
            : 'Add your products to create invoices faster.',
          helpfulLinks: [
            { label: language === 'hi' ? 'उत्पाद जोड़ें' : 'Add Products', url: '/inventory/products' },
            { label: language === 'hi' ? 'नमूना डेटा लोड करें' : 'Load Sample Data', url: '/settings/sample-data' }
          ],
          language,
          dismissible: true
        };
      }

      // User struggling with GST
      if (skillLevel && skillLevel.strugglingAreas.includes('gst-filing')) {
        guidance = {
          id: 'gst-help',
          trigger: 'struggling-with-gst',
          message: language === 'hi'
            ? 'GST filing मुश्किल लग रहा है? हमारे पास आसान गाइड है।'
            : 'GST filing seems difficult? We have an easy guide.',
          helpfulLinks: [
            { label: language === 'hi' ? 'GST गाइड देखें' : 'View GST Guide', url: '/help/gst-guide' },
            { label: language === 'hi' ? 'वीडियो देखें' : 'Watch Video', url: '/tutorials/gst-filing' }
          ],
          language,
          dismissible: true
        };
      }

      if (guidance) {
        this.logger.info(`Generated proactive guidance for user ${userId}: ${guidance.id}`);
      }

      return guidance;
    } catch (error) {
      return this.handleError(error, null);
    }
  }

  /**
   * Get personalized recommendations based on skill level
   */
  async getPersonalizedRecommendations(userId: string, language: string = 'hi'): Promise<string[]> {
    try {
      const skillLevel = this.userSkillLevels.get(userId);
      const recommendations: string[] = [];

      if (!skillLevel) {
        // New user recommendations
        if (language === 'hi') {
          recommendations.push('पहले अपना व्यवसाय विवरण सेटअप करें');
          recommendations.push('कुछ उत्पाद जोड़ें');
          recommendations.push('अपना पहला बिल बनाएं');
        } else {
          recommendations.push('First setup your business details');
          recommendations.push('Add some products');
          recommendations.push('Create your first invoice');
        }
        return recommendations;
      }

      // Recommendations based on skill level
      if (skillLevel.level === 'beginner') {
        if (language === 'hi') {
          recommendations.push('वीडियो ट्यूटोरियल देखें');
          recommendations.push('नमूना डेटा के साथ प्रैक्टिस करें');
          recommendations.push('बेसिक फीचर्स सीखें');
        } else {
          recommendations.push('Watch video tutorials');
          recommendations.push('Practice with sample data');
          recommendations.push('Learn basic features');
        }
      } else if (skillLevel.level === 'intermediate') {
        if (language === 'hi') {
          recommendations.push('GST filing सीखें');
          recommendations.push('रिपोर्ट्स explore करें');
          recommendations.push('शॉर्टकट keys का उपयोग करें');
        } else {
          recommendations.push('Learn GST filing');
          recommendations.push('Explore reports');
          recommendations.push('Use keyboard shortcuts');
        }
      } else {
        if (language === 'hi') {
          recommendations.push('API integration explore करें');
          recommendations.push('Advanced features का उपयोग करें');
          recommendations.push('Bulk operations सीखें');
        } else {
          recommendations.push('Explore API integration');
          recommendations.push('Use advanced features');
          recommendations.push('Learn bulk operations');
        }
      }

      // Add recommendations for struggling areas
      skillLevel.strugglingAreas.forEach(area => {
        if (language === 'hi') {
          recommendations.push(`${area} के लिए मदद लें`);
        } else {
          recommendations.push(`Get help with ${area}`);
        }
      });

      return recommendations;
    } catch (error) {
      return this.handleError(error, []);
    }
  }

  /**
   * Get user's skill level
   */
  getUserSkillLevel(userId: string): UserSkillLevel | null {
    return this.userSkillLevels.get(userId) || null;
  }

  /**
   * Track user progress and adapt assistance
   */
  async trackProgress(userId: string, achievement: string): Promise<void> {
    try {
      const skillLevel = this.userSkillLevels.get(userId);
      if (skillLevel) {
        if (!skillLevel.completedTasks.includes(achievement)) {
          skillLevel.completedTasks.push(achievement);
        }

        // Remove from struggling areas if they completed it
        const index = skillLevel.strugglingAreas.indexOf(achievement);
        if (index > -1) {
          skillLevel.strugglingAreas.splice(index, 1);
          skillLevel.strengths.push(achievement);
        }

        this.logger.info(`User ${userId} completed: ${achievement}`);
      }
    } catch (error) {
      this.handleError(error);
    }
  }

  /**
   * Reset daily tips (for testing or new day)
   */
  resetDailyTips(userId: string): void {
    this.sentTips.delete(userId);
  }
}

// Export singleton instance
export const virtualAssistant = new VirtualAssistant();
