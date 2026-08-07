// @ts-nocheck
/**
 * Contextual Suggestions Service
 * 
 * Provides intelligent, context-aware suggestions to help users complete tasks efficiently.
 * Learns from user behavior and adapts suggestions over time.
 * 
 * Requirements: 27.1, 27.2, 27.5
 */

import { RuleBasedAIService, AIPredictionInput, AIPredictionOutput } from './base-ai-service';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface Suggestion {
  id: string;
  action: string;
  label: string;
  labelHindi?: string;
  icon: string;
  priority: number;
  confidence: number;
  data?: any;
  reasoning?: string;
}

export interface ContextualSuggestion {
  context: string;
  suggestions: Suggestion[];
  reasoning: string;
  timestamp: Date;
}

export interface Context {
  screen: string;
  entityType?: string;
  entityId?: string;
  entityData?: any;
  userAction?: string;
  timestamp: Date;
}

export interface UserBehavior {
  userId: string;
  suggestionId: string;
  accepted: boolean;
  timestamp: Date;
  context: string;
}

export interface SuggestionRule {
  contextPattern: string;
  conditions: ((data: any) => boolean)[];
  suggestions: Omit<Suggestion, 'id' | 'confidence'>[];
}

// ============================================================================
// Contextual Suggestions Service
// ============================================================================

export class ContextualSuggestions extends RuleBasedAIService {
  private contextHistory: Map<string, Context[]> = new Map();
  private userBehaviorHistory: Map<string, UserBehavior[]> = new Map();
  private suggestionRules: SuggestionRule[] = [];

  constructor() {
    super({ serviceName: 'ContextualSuggestions', enableLogging: true });
    this.initializeSuggestionRules();
  }

  protected async execute(input: AIPredictionInput): Promise<AIPredictionOutput> {
    // Not used for this service
    return { prediction: null, confidence: 0 };
  }

  /**
   * Initialize predefined suggestion rules
   */
  private initializeSuggestionRules(): void {
    this.suggestionRules = [
      // Customer with pending payment
      {
        contextPattern: 'customer_detail',
        conditions: [
          (data) => data.customer?.outstandingBalance > 0,
          (data) => data.customer?.paymentStatus === 'overdue'
        ],
        suggestions: [
          {
            action: 'send_payment_reminder',
            label: 'Send Payment Reminder',
            labelHindi: 'भुगतान रिमाइंडर भेजें',
            icon: 'bell',
            priority: 1,
            data: { type: 'whatsapp' }
          },
          {
            action: 'call_customer',
            label: 'Call Customer',
            labelHindi: 'ग्राहक को कॉल करें',
            icon: 'phone',
            priority: 2,
            data: {}
          },
          {
            action: 'offer_early_payment_discount',
            label: 'Offer Early Payment Discount',
            labelHindi: 'जल्दी भुगतान छूट दें',
            icon: 'percent',
            priority: 3,
            data: { discountPercent: 2 }
          }
        ]
      },

      // Low stock product
      {
        contextPattern: 'product_detail',
        conditions: [
          (data) => data.product?.currentStock <= data.product?.reorderPoint,
          (data) => data.product?.status === 'active'
        ],
        suggestions: [
          {
            action: 'create_purchase_order',
            label: 'Create Purchase Order',
            labelHindi: 'खरीद ऑर्डर बनाएं',
            icon: 'shopping-cart',
            priority: 1,
            data: { autoFillSupplier: true }
          },
          {
            action: 'check_alternative_products',
            label: 'Check Alternative Products',
            labelHindi: 'वैकल्पिक उत्पाद देखें',
            icon: 'search',
            priority: 2,
            data: {}
          },
          {
            action: 'notify_customers',
            label: 'Notify Customers of Low Stock',
            labelHindi: 'ग्राहकों को कम स्टॉक की सूचना दें',
            icon: 'alert-triangle',
            priority: 3,
            data: {}
          }
        ]
      },

      // Creating invoice
      {
        contextPattern: 'invoice_create',
        conditions: [
          (data) => data.customer?.id,
          (data) => data.invoice?.items?.length >= 0
        ],
        suggestions: [
          {
            action: 'suggest_frequently_bought_together',
            label: 'Frequently Bought Together',
            labelHindi: 'अक्सर साथ खरीदे गए',
            icon: 'package',
            priority: 1,
            data: {}
          },
          {
            action: 'apply_customer_discount',
            label: 'Apply Customer Discount',
            labelHindi: 'ग्राहक छूट लागू करें',
            icon: 'percent',
            priority: 2,
            data: {}
          },
          {
            action: 'use_last_transaction',
            label: 'Repeat Last Transaction',
            labelHindi: 'पिछला लेनदेन दोहराएं',
            icon: 'repeat',
            priority: 3,
            data: {}
          }
        ]
      },

      // Viewing sales report
      {
        contextPattern: 'sales_report',
        conditions: [
          (data) => data.report?.data?.length > 0
        ],
        suggestions: [
          {
            action: 'share_on_whatsapp',
            label: 'Share on WhatsApp',
            labelHindi: 'व्हाट्सएप पर शेयर करें',
            icon: 'message-circle',
            priority: 1,
            data: { format: 'pdf' }
          },
          {
            action: 'download_pdf',
            label: 'Download PDF',
            labelHindi: 'पीडीएफ डाउनलोड करें',
            icon: 'download',
            priority: 2,
            data: {}
          },
          {
            action: 'export_to_excel',
            label: 'Export to Excel',
            labelHindi: 'एक्सेल में निर्यात करें',
            icon: 'file-spreadsheet',
            priority: 3,
            data: {}
          }
        ]
      },

      // High inventory value
      {
        contextPattern: 'inventory_dashboard',
        conditions: [
          (data) => data.inventory?.totalValue > data.inventory?.averageValue * 1.5,
          (data) => data.inventory?.slowMovingCount > 5
        ],
        suggestions: [
          {
            action: 'run_clearance_sale',
            label: 'Run Clearance Sale',
            labelHindi: 'क्लीयरेंस सेल चलाएं',
            icon: 'tag',
            priority: 1,
            data: {}
          },
          {
            action: 'optimize_stock_levels',
            label: 'Optimize Stock Levels',
            labelHindi: 'स्टॉक स्तर अनुकूलित करें',
            icon: 'trending-down',
            priority: 2,
            data: {}
          }
        ]
      },

      // GST filing due
      {
        contextPattern: 'gst_dashboard',
        conditions: [
          (data) => {
            const daysUntilDue = data.gst?.daysUntilDue || 0;
            return daysUntilDue <= 7 && daysUntilDue > 0;
          }
        ],
        suggestions: [
          {
            action: 'file_gst_return',
            label: 'File GST Return Now',
            labelHindi: 'अभी जीएसटी रिटर्न दाखिल करें',
            icon: 'file-text',
            priority: 1,
            data: {}
          },
          {
            action: 'review_gst_data',
            label: 'Review GST Data',
            labelHindi: 'जीएसटी डेटा की समीक्षा करें',
            icon: 'eye',
            priority: 2,
            data: {}
          }
        ]
      }
    ];
  }

  /**
   * Get contextual suggestions based on current context and user data
   */
  async getSuggestions(
    context: string,
    userId: string,
    contextData?: any
  ): Promise<ContextualSuggestion> {
    try {
      // Find matching rules
      const matchingRules = this.suggestionRules.filter(rule => {
        if (rule.contextPattern !== context) return false;
        
        // Check all conditions
        return rule.conditions.every(condition => {
          try {
            return condition(contextData || {});
          } catch {
            return false;
          }
        });
      });

      // Collect all suggestions from matching rules
      let allSuggestions: Suggestion[] = [];
      
      for (const rule of matchingRules) {
        const suggestions = rule.suggestions.map(s => ({
          ...s,
          id: this.generateSuggestionId(s.action, context),
          confidence: this.calculateConfidence(s, userId, context)
        }));
        allSuggestions.push(...suggestions);
      }

      // Rank suggestions based on user behavior and confidence
      const rankedSuggestions = await this.rankSuggestions(
        allSuggestions,
        userId,
        context
      );

      // Store context
      this.storeContext(userId, {
        screen: context,
        entityData: contextData,
        timestamp: new Date()
      });

      return {
        context,
        suggestions: rankedSuggestions.slice(0, 5), // Top 5 suggestions
        reasoning: this.generateReasoning(rankedSuggestions, contextData),
        timestamp: new Date()
      };
    } catch (error) {
      this.handleError(error as Error, 'getSuggestions');
      return {
        context,
        suggestions: [],
        reasoning: 'Unable to generate suggestions',
        timestamp: new Date()
      };
    }
  }

  /**
   * Suggest next action based on current screen and user data
   */
  async suggestNextAction(
    currentScreen: string,
    userData: any
  ): Promise<Suggestion[]> {
    try {
      const contextSuggestions = await this.getSuggestions(
        currentScreen,
        userData.userId,
        userData
      );
      
      return contextSuggestions.suggestions;
    } catch (error) {
      this.handleError(error as Error, 'suggestNextAction');
      return [];
    }
  }

  /**
   * Learn from user action (acceptance or rejection of suggestion)
   */
  async learnFromUserAction(
    userId: string,
    suggestion: Suggestion,
    accepted: boolean
  ): Promise<void> {
    try {
      const behavior: UserBehavior = {
        userId,
        suggestionId: suggestion.id,
        accepted,
        timestamp: new Date(),
        context: suggestion.action
      };

      // Store behavior
      const userBehaviors = this.userBehaviorHistory.get(userId) || [];
      userBehaviors.push(behavior);
      
      // Keep only last 100 behaviors per user
      if (userBehaviors.length > 100) {
        userBehaviors.shift();
      }
      
      this.userBehaviorHistory.set(userId, userBehaviors);

      // Log learning
      this.log('info', `User ${userId} ${accepted ? 'accepted' : 'rejected'} suggestion: ${suggestion.action}`);
    } catch (error) {
      this.handleError(error as Error, 'learnFromUserAction');
    }
  }

  /**
   * Calculate confidence score for a suggestion based on user history
   */
  private calculateConfidence(
    suggestion: Omit<Suggestion, 'id' | 'confidence'>,
    userId: string,
    context: string
  ): number {
    const userBehaviors = this.userBehaviorHistory.get(userId) || [];
    
    // Filter behaviors for this specific action
    const relevantBehaviors = userBehaviors.filter(
      b => b.suggestionId.includes(suggestion.action)
    );

    if (relevantBehaviors.length === 0) {
      // No history, use default confidence based on priority
      return 1.0 - (suggestion.priority - 1) * 0.1;
    }

    // Calculate acceptance rate
    const acceptedCount = relevantBehaviors.filter(b => b.accepted).length;
    const acceptanceRate = acceptedCount / relevantBehaviors.length;

    // Adjust confidence based on acceptance rate
    return Math.max(0.1, Math.min(1.0, acceptanceRate));
  }

  /**
   * Rank suggestions based on priority, confidence, and user history
   */
  private async rankSuggestions(
    suggestions: Suggestion[],
    userId: string,
    context: string
  ): Promise<Suggestion[]> {
    // Calculate score for each suggestion
    const scoredSuggestions = suggestions.map(s => ({
      ...s,
      score: this.calculateSuggestionScore(s, userId, context)
    }));

    // Sort by score (descending)
    scoredSuggestions.sort((a, b) => b.score - a.score);

    return scoredSuggestions;
  }

  /**
   * Calculate overall score for a suggestion
   */
  private calculateSuggestionScore(
    suggestion: Suggestion,
    userId: string,
    context: string
  ): number {
    // Factors:
    // - Priority (40%): Lower priority number = higher score
    // - Confidence (40%): Based on user acceptance history
    // - Recency (20%): Recently accepted suggestions get boost

    const priorityScore = (10 - suggestion.priority) / 10;
    const confidenceScore = suggestion.confidence;
    const recencyScore = this.calculateRecencyScore(suggestion, userId);

    return (
      priorityScore * 0.4 +
      confidenceScore * 0.4 +
      recencyScore * 0.2
    );
  }

  /**
   * Calculate recency score based on recent user behavior
   */
  private calculateRecencyScore(suggestion: Suggestion, userId: string): number {
    const userBehaviors = this.userBehaviorHistory.get(userId) || [];
    
    // Get recent behaviors (last 10)
    const recentBehaviors = userBehaviors.slice(-10);
    
    // Check if this action was recently accepted
    const recentlyAccepted = recentBehaviors.some(
      b => b.suggestionId.includes(suggestion.action) && b.accepted
    );

    return recentlyAccepted ? 1.0 : 0.5;
  }

  /**
   * Generate reasoning for suggestions
   */
  private generateReasoning(
    suggestions: Suggestion[],
    contextData: any
  ): string {
    if (suggestions.length === 0) {
      return 'No suggestions available for current context';
    }

    const topSuggestion = suggestions[0];
    
    // Generate context-specific reasoning
    if (contextData?.customer?.outstandingBalance > 0) {
      return `Customer has pending payment of ₹${contextData.customer.outstandingBalance}`;
    }
    
    if (contextData?.product?.currentStock <= contextData?.product?.reorderPoint) {
      return `Product stock is low (${contextData.product.currentStock} units remaining)`;
    }

    return `Based on current context and your usage patterns`;
  }

  /**
   * Store context for future analysis
   */
  private storeContext(userId: string, context: Context): void {
    const contexts = this.contextHistory.get(userId) || [];
    contexts.push(context);
    
    // Keep only last 50 contexts per user
    if (contexts.length > 50) {
      contexts.shift();
    }
    
    this.contextHistory.set(userId, contexts);
  }

  /**
   * Generate unique suggestion ID
   */
  private generateSuggestionId(action: string, context: string): string {
    return `${context}_${action}_${Date.now()}`;
  }

  /**
   * Get user's context history
   */
  getUserContextHistory(userId: string, limit: number = 10): Context[] {
    const contexts = this.contextHistory.get(userId) || [];
    return contexts.slice(-limit);
  }

  /**
   * Get user's behavior history
   */
  getUserBehaviorHistory(userId: string, limit: number = 20): UserBehavior[] {
    const behaviors = this.userBehaviorHistory.get(userId) || [];
    return behaviors.slice(-limit);
  }

  /**
   * Clear user history (for testing or privacy)
   */
  clearUserHistory(userId: string): void {
    this.contextHistory.delete(userId);
    this.userBehaviorHistory.delete(userId);
  }

  /**
   * Get suggestion statistics for a user
   */
  getUserSuggestionStats(userId: string): {
    totalSuggestions: number;
    acceptedSuggestions: number;
    rejectedSuggestions: number;
    acceptanceRate: number;
    topAcceptedActions: string[];
  } {
    const behaviors = this.userBehaviorHistory.get(userId) || [];
    
    const accepted = behaviors.filter(b => b.accepted);
    const rejected = behaviors.filter(b => !b.accepted);
    
    // Count action frequencies
    const actionCounts = new Map<string, number>();
    accepted.forEach(b => {
      const count = actionCounts.get(b.context) || 0;
      actionCounts.set(b.context, count + 1);
    });
    
    // Get top 5 accepted actions
    const topActions = Array.from(actionCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([action]) => action);

    return {
      totalSuggestions: behaviors.length,
      acceptedSuggestions: accepted.length,
      rejectedSuggestions: rejected.length,
      acceptanceRate: behaviors.length > 0 ? accepted.length / behaviors.length : 0,
      topAcceptedActions: topActions
    };
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let contextualSuggestionsInstance: ContextualSuggestions | null = null;

export function getContextualSuggestions(): ContextualSuggestions {
  if (!contextualSuggestionsInstance) {
    contextualSuggestionsInstance = new ContextualSuggestions();
  }
  return contextualSuggestionsInstance;
}

export default ContextualSuggestions;
