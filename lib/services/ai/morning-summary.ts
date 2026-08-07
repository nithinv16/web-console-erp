// @ts-nocheck
/**
 * Morning Summary Service
 * 
 * Generates daily agenda at 8 AM including deliveries, collections, meetings
 * personalized based on user role.
 * 
 * Requirements: 24.4
 */

import { notificationManager, SmartNotification } from './notification-manager';

export interface DailyAgenda {
  date: Date;
  deliveries: DeliveryItem[];
  collections: CollectionItem[];
  meetings: MeetingItem[];
  gstDeadlines: GSTDeadlineItem[];
  lowStockAlerts: LowStockItem[];
  pendingApprovals: ApprovalItem[];
  summary: string;
}

export interface DeliveryItem {
  id: string;
  customerName: string;
  orderNumber: string;
  amount: number;
  items: number;
  scheduledTime?: string;
  status: 'pending' | 'in_transit' | 'delivered';
}

export interface CollectionItem {
  id: string;
  customerName: string;
  invoiceNumber: string;
  amount: number;
  daysOverdue: number;
  priority: 'high' | 'medium' | 'low';
}

export interface MeetingItem {
  id: string;
  title: string;
  time: string;
  location?: string;
  attendees?: string[];
  type: 'customer' | 'supplier' | 'internal' | 'other';
}

export interface GSTDeadlineItem {
  returnType: 'GSTR1' | 'GSTR3B' | 'GSTR9';
  period: string;
  dueDate: Date;
  daysRemaining: number;
  status: 'not_started' | 'in_progress' | 'ready_to_file';
}

export interface LowStockItem {
  productName: string;
  currentStock: number;
  unit: string;
  urgency: 'critical' | 'high' | 'medium';
}

export interface ApprovalItem {
  id: string;
  type: 'purchase_order' | 'expense' | 'discount' | 'credit_note';
  description: string;
  amount: number;
  requestedBy: string;
  requestedAt: Date;
}

export interface UserRole {
  role: 'owner' | 'manager' | 'sales' | 'accounts' | 'warehouse';
  permissions: string[];
}

export class MorningSummaryService {
  private defaultSummaryTime = { hour: 8, minute: 0 }; // 8:00 AM

  /**
   * Generate and send morning summary for a user
   */
  async generateAndSendMorningSummary(userId: string): Promise<void> {
    const agenda = await this.generateDailyAgenda(userId);
    const notification = await this.createMorningSummaryNotification(userId, agenda);
    await notificationManager.sendNotification(notification);
  }

  /**
   * Generate daily agenda based on user role
   */
  async generateDailyAgenda(userId: string): Promise<DailyAgenda> {
    const userRole = await this.getUserRole(userId);
    const today = new Date();

    // Fetch relevant data based on user role
    const deliveries = await this.getTodayDeliveries(userId, userRole);
    const collections = await this.getTodayCollections(userId, userRole);
    const meetings = await this.getTodayMeetings(userId);
    const gstDeadlines = await this.getUpcomingGSTDeadlines(userId, userRole);
    const lowStockAlerts = await this.getLowStockAlerts(userId, userRole);
    const pendingApprovals = await this.getPendingApprovals(userId, userRole);

    const summary = this.generateSummaryText({
      deliveries,
      collections,
      meetings,
      gstDeadlines,
      lowStockAlerts,
      pendingApprovals,
      userRole,
      userId
    });

    return {
      date: today,
      deliveries,
      collections,
      meetings,
      gstDeadlines,
      lowStockAlerts,
      pendingApprovals,
      summary
    };
  }

  /**
   * Create morning summary notification
   */
  private async createMorningSummaryNotification(
    userId: string,
    agenda: DailyAgenda
  ): Promise<SmartNotification> {
    const language = await this.getUserLanguage(userId);
    const title = language === 'hi' ? 'Aaj Ka Agenda' : 'Today\'s Agenda';

    return {
      id: `morning_summary_${userId}_${agenda.date.toISOString().split('T')[0]}`,
      type: 'insight',
      priority: 'medium',
      category: 'general',
      title,
      message: agenda.summary,
      actionLabel: language === 'hi' ? 'Dashboard Dekhein' : 'View Dashboard',
      actionUrl: '/dashboard',
      channels: ['app', 'whatsapp'],
      language,
      userId,
      createdAt: new Date(),
      scheduledTime: this.getScheduledTime(),
      metadata: {
        agenda: {
          deliveriesCount: agenda.deliveries.length,
          collectionsCount: agenda.collections.length,
          meetingsCount: agenda.meetings.length,
          gstDeadlinesCount: agenda.gstDeadlines.length,
          lowStockCount: agenda.lowStockAlerts.length,
          approvalsCount: agenda.pendingApprovals.length
        }
      }
    };
  }

  /**
   * Generate summary text based on agenda items and user role
   */
  private generateSummaryText(data: {
    deliveries: DeliveryItem[];
    collections: CollectionItem[];
    meetings: MeetingItem[];
    gstDeadlines: GSTDeadlineItem[];
    lowStockAlerts: LowStockItem[];
    pendingApprovals: ApprovalItem[];
    userRole: UserRole;
    userId: string;
  }): string {
    const language = this.getUserLanguageSync(data.userId);
    const {
      deliveries,
      collections,
      meetings,
      gstDeadlines,
      lowStockAlerts,
      pendingApprovals,
      userRole
    } = data;

    if (language === 'hi') {
      return this.generateHindiSummary({
        deliveries,
        collections,
        meetings,
        gstDeadlines,
        lowStockAlerts,
        pendingApprovals,
        userRole
      });
    } else {
      return this.generateEnglishSummary({
        deliveries,
        collections,
        meetings,
        gstDeadlines,
        lowStockAlerts,
        pendingApprovals,
        userRole
      });
    }
  }

  /**
   * Generate Hindi summary
   */
  private generateHindiSummary(data: {
    deliveries: DeliveryItem[];
    collections: CollectionItem[];
    meetings: MeetingItem[];
    gstDeadlines: GSTDeadlineItem[];
    lowStockAlerts: LowStockItem[];
    pendingApprovals: ApprovalItem[];
    userRole: UserRole;
  }): string {
    const parts: string[] = ['Namaste! Aaj ka agenda:'];

    // Deliveries
    if (data.deliveries.length > 0) {
      const totalAmount = data.deliveries.reduce((sum, d) => sum + d.amount, 0);
      parts.push(
        `\n📦 ${data.deliveries.length} deliveries - ₹${this.formatAmount(totalAmount)}`
      );
    }

    // Collections
    if (data.collections.length > 0) {
      const totalAmount = data.collections.reduce((sum, c) => sum + c.amount, 0);
      const highPriority = data.collections.filter(c => c.priority === 'high').length;
      parts.push(
        `\n💰 ${data.collections.length} collections - ₹${this.formatAmount(totalAmount)}` +
        (highPriority > 0 ? ` (${highPriority} urgent)` : '')
      );
    }

    // Meetings
    if (data.meetings.length > 0) {
      parts.push(`\n🤝 ${data.meetings.length} meetings`);
      // Show first 2 meetings
      data.meetings.slice(0, 2).forEach(m => {
        parts.push(`   • ${m.time} - ${m.title}`);
      });
    }

    // GST Deadlines
    if (data.gstDeadlines.length > 0) {
      parts.push(`\n📋 ${data.gstDeadlines.length} GST deadlines`);
      data.gstDeadlines.forEach(d => {
        parts.push(`   • ${d.returnType} - ${d.daysRemaining} din bache hain`);
      });
    }

    // Low Stock Alerts
    if (data.lowStockAlerts.length > 0) {
      const critical = data.lowStockAlerts.filter(a => a.urgency === 'critical').length;
      parts.push(
        `\n⚠️ ${data.lowStockAlerts.length} products ka stock kam hai` +
        (critical > 0 ? ` (${critical} critical)` : '')
      );
    }

    // Pending Approvals (for managers/owners)
    if (data.pendingApprovals.length > 0 && ['owner', 'manager'].includes(data.userRole.role)) {
      parts.push(`\n✅ ${data.pendingApprovals.length} approvals pending hain`);
    }

    // Closing message
    if (parts.length === 1) {
      parts.push('\n\nAaj koi urgent kaam nahi hai. Acha din ho!');
    } else {
      parts.push('\n\nShubh din!');
    }

    return parts.join('');
  }

  /**
   * Generate English summary
   */
  private generateEnglishSummary(data: {
    deliveries: DeliveryItem[];
    collections: CollectionItem[];
    meetings: MeetingItem[];
    gstDeadlines: GSTDeadlineItem[];
    lowStockAlerts: LowStockItem[];
    pendingApprovals: ApprovalItem[];
    userRole: UserRole;
  }): string {
    const parts: string[] = ['Good morning! Here\'s your agenda for today:'];

    // Deliveries
    if (data.deliveries.length > 0) {
      const totalAmount = data.deliveries.reduce((sum, d) => sum + d.amount, 0);
      parts.push(
        `\n📦 ${data.deliveries.length} deliveries - ₹${this.formatAmount(totalAmount)}`
      );
    }

    // Collections
    if (data.collections.length > 0) {
      const totalAmount = data.collections.reduce((sum, c) => sum + c.amount, 0);
      const highPriority = data.collections.filter(c => c.priority === 'high').length;
      parts.push(
        `\n💰 ${data.collections.length} collections - ₹${this.formatAmount(totalAmount)}` +
        (highPriority > 0 ? ` (${highPriority} urgent)` : '')
      );
    }

    // Meetings
    if (data.meetings.length > 0) {
      parts.push(`\n🤝 ${data.meetings.length} meetings`);
      // Show first 2 meetings
      data.meetings.slice(0, 2).forEach(m => {
        parts.push(`   • ${m.time} - ${m.title}`);
      });
    }

    // GST Deadlines
    if (data.gstDeadlines.length > 0) {
      parts.push(`\n📋 ${data.gstDeadlines.length} GST deadlines`);
      data.gstDeadlines.forEach(d => {
        parts.push(`   • ${d.returnType} - ${d.daysRemaining} days remaining`);
      });
    }

    // Low Stock Alerts
    if (data.lowStockAlerts.length > 0) {
      const critical = data.lowStockAlerts.filter(a => a.urgency === 'critical').length;
      parts.push(
        `\n⚠️ ${data.lowStockAlerts.length} low stock alerts` +
        (critical > 0 ? ` (${critical} critical)` : '')
      );
    }

    // Pending Approvals (for managers/owners)
    if (data.pendingApprovals.length > 0 && ['owner', 'manager'].includes(data.userRole.role)) {
      parts.push(`\n✅ ${data.pendingApprovals.length} pending approvals`);
    }

    // Closing message
    if (parts.length === 1) {
      parts.push('\n\nNo urgent tasks for today. Have a great day!');
    } else {
      parts.push('\n\nHave a productive day!');
    }

    return parts.join('');
  }

  /**
   * Schedule morning summaries for all users
   */
  async scheduleMorningSummaries(): Promise<void> {
    const users = await this.getAllActiveUsers();
    
    for (const user of users) {
      const preferences = await this.getUserPreferences(user.id);
      if (preferences.enableMorningSummary) {
        await this.generateAndSendMorningSummary(user.id);
      }
    }
  }

  /**
   * Get scheduled time for morning summary
   */
  private getScheduledTime(): Date {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(this.defaultSummaryTime.hour, this.defaultSummaryTime.minute, 0, 0);
    return tomorrow;
  }

  /**
   * Format amount in Indian numbering system
   */
  private formatAmount(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: 0
    }).format(amount);
  }

  // Database operations (to be implemented with actual database)

  private async getUserRole(userId: string): Promise<UserRole> {
    // In production, fetch from database
    return {
      role: 'owner',
      permissions: ['all']
    };
  }

  private async getTodayDeliveries(userId: string, userRole: UserRole): Promise<DeliveryItem[]> {
    // In production, fetch from database based on user role
    // Warehouse staff see all deliveries, sales see their deliveries
    return [];
  }

  private async getTodayCollections(userId: string, userRole: UserRole): Promise<CollectionItem[]> {
    // In production, fetch from database
    // Accounts team sees all, sales see their customers
    return [];
  }

  private async getTodayMeetings(userId: string): Promise<MeetingItem[]> {
    // In production, fetch from calendar/CRM
    return [];
  }

  private async getUpcomingGSTDeadlines(userId: string, userRole: UserRole): Promise<GSTDeadlineItem[]> {
    // In production, calculate based on current date
    // Only show to accounts team and owners
    if (!['owner', 'manager', 'accounts'].includes(userRole.role)) {
      return [];
    }
    return [];
  }

  private async getLowStockAlerts(userId: string, userRole: UserRole): Promise<LowStockItem[]> {
    // In production, fetch from inventory
    // Show to warehouse, purchase, and management
    if (!['owner', 'manager', 'warehouse'].includes(userRole.role)) {
      return [];
    }
    return [];
  }

  private async getPendingApprovals(userId: string, userRole: UserRole): Promise<ApprovalItem[]> {
    // In production, fetch from workflow system
    // Only show to users with approval permissions
    if (!['owner', 'manager'].includes(userRole.role)) {
      return [];
    }
    return [];
  }

  private async getUserLanguage(userId: string): Promise<string> {
    // In production, fetch from user profile
    return 'en';
  }

  private getUserLanguageSync(userId: string): string {
    // Synchronous version for internal use
    return 'en';
  }

  private async getAllActiveUsers(): Promise<Array<{ id: string }>> {
    // In production, fetch from database
    return [];
  }

  private async getUserPreferences(userId: string): Promise<{ enableMorningSummary: boolean }> {
    // In production, fetch from database
    return { enableMorningSummary: true };
  }
}

// Export singleton instance
export const morningSummaryService = new MorningSummaryService();
