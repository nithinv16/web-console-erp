// @ts-nocheck
/**
 * WhatsApp Payment Reminders Service
 * 
 * Sends automated payment reminders
 * Includes payment links
 * Tracks response rates
 * 
 * Requirements: 22.6
 */

import { WhatsAppIntegration } from './whatsapp-integration';

// Payment reminder configuration
export interface PaymentReminder {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  amount: number;
  dueDate: Date;
  daysOverdue: number;
  reminderType: 'gentle' | 'standard' | 'urgent' | 'final';
  language: 'en' | 'hi';
  includePaymentLink: boolean;
  scheduledAt: Date;
  sentAt?: Date;
  status: 'scheduled' | 'sent' | 'delivered' | 'read' | 'failed';
}

// Payment link
export interface PaymentLink {
  invoiceId: string;
  url: string;
  expiresAt: Date;
  used: boolean;
}

// Reminder response
export interface ReminderResponse {
  reminderId: string;
  customerId: string;
  responseType: 'payment_made' | 'promise_to_pay' | 'dispute' | 'no_response';
  responseDate: Date;
  message?: string;
}

// Reminder schedule
export interface ReminderSchedule {
  invoiceId: string;
  reminders: Array<{
    daysAfterDue: number;
    type: PaymentReminder['reminderType'];
    sent: boolean;
  }>;
}

// Reminder statistics
export interface ReminderStats {
  totalSent: number;
  delivered: number;
  read: number;
  responded: number;
  paymentsMade: number;
  responseRate: number;
  conversionRate: number;
}

/**
 * WhatsApp Payment Reminders Service
 */
export class WhatsAppPaymentReminders {
  private whatsappService: WhatsAppIntegration;
  private reminders: Map<string, PaymentReminder>;
  private responses: Map<string, ReminderResponse>;
  private paymentLinks: Map<string, PaymentLink>;
  private schedules: Map<string, ReminderSchedule>;

  constructor() {
    this.whatsappService = new WhatsAppIntegration();
    this.reminders = new Map();
    this.responses = new Map();
    this.paymentLinks = new Map();
    this.schedules = new Map();
  }

  /**
   * Log message
   */
  protected log(message: string): void {
    console.log(`[WhatsAppPaymentReminders] ${message}`);
  }

  /**
   * Handle error
   */
  protected handleError(error: any, context: string): void {
    console.error(`[WhatsAppPaymentReminders] ${context}:`, error);
  }

  /**
   * Send payment reminder
   */
  async sendPaymentReminder(reminder: Omit<PaymentReminder, 'id' | 'status' | 'sentAt'>): Promise<string> {
    try {
      // Validate phone number
      if (!this.whatsappService.isValidPhoneNumber(reminder.customerPhone)) {
        throw new Error(`Invalid phone number: ${reminder.customerPhone}`);
      }

      // Generate payment link if requested
      let paymentLink: string | undefined;
      if (reminder.includePaymentLink) {
        paymentLink = await this.generatePaymentLink(reminder.invoiceId, reminder.amount);
      }

      // Build reminder message
      const message = this.buildReminderMessage(reminder, paymentLink);

      // Format phone number
      const phoneNumber = this.whatsappService.formatPhoneNumber(reminder.customerPhone);

      // Send message
      const messageId = await this.whatsappService.sendMessage({
        to: phoneNumber,
        type: 'text',
        content: message,
      });

      // Store reminder
      const reminderRecord: PaymentReminder = {
        ...reminder,
        id: messageId,
        status: 'sent',
        sentAt: new Date(),
      };

      this.reminders.set(messageId, reminderRecord);

      // Update schedule
      this.updateSchedule(reminder.invoiceId, reminder.reminderType);

      this.log(`Payment reminder sent for invoice ${reminder.invoiceNumber}`);
      return messageId;
    } catch (error) {
      this.handleError(error, `Failed to send payment reminder for invoice ${reminder.invoiceNumber}`);
      throw error;
    }
  }

  /**
   * Build reminder message based on type and language
   */
  private buildReminderMessage(
    reminder: Omit<PaymentReminder, 'id' | 'status' | 'sentAt'>,
    paymentLink?: string
  ): string {
    const { language, reminderType, customerName, invoiceNumber, amount, dueDate, daysOverdue } = reminder;

    if (language === 'hi') {
      return this.buildHindiMessage(reminderType, customerName, invoiceNumber, amount, dueDate, daysOverdue, paymentLink);
    } else {
      return this.buildEnglishMessage(reminderType, customerName, invoiceNumber, amount, dueDate, daysOverdue, paymentLink);
    }
  }

  /**
   * Build Hindi reminder message
   */
  private buildHindiMessage(
    type: PaymentReminder['reminderType'],
    customerName: string,
    invoiceNumber: string,
    amount: number,
    dueDate: Date,
    daysOverdue: number,
    paymentLink?: string
  ): string {
    const formattedAmount = `₹${amount.toLocaleString('en-IN')}`;
    const formattedDate = dueDate.toLocaleDateString('hi-IN');

    let message = `नमस्ते ${customerName},\n\n`;

    switch (type) {
      case 'gentle':
        message += `यह एक अनुस्मारक है कि आपका बिल संख्या ${invoiceNumber} का भुगतान ${formattedDate} को देय था।\n\n`;
        message += `बकाया राशि: ${formattedAmount}\n\n`;
        message += `कृपया जल्द से जल्द भुगतान करें। धन्यवाद!`;
        break;

      case 'standard':
        message += `आपका बिल संख्या ${invoiceNumber} ${daysOverdue} दिन से बकाया है।\n\n`;
        message += `बकाया राशि: ${formattedAmount}\n`;
        message += `नियत तारीख: ${formattedDate}\n\n`;
        message += `कृपया तुरंत भुगतान करें या हमसे संपर्क करें।`;
        break;

      case 'urgent':
        message += `⚠️ महत्वपूर्ण: आपका बिल संख्या ${invoiceNumber} ${daysOverdue} दिन से बकाया है।\n\n`;
        message += `बकाया राशि: ${formattedAmount}\n\n`;
        message += `कृपया आज ही भुगतान करें। देरी से अतिरिक्त शुल्क लग सकता है।`;
        break;

      case 'final':
        message += `🚨 अंतिम सूचना: आपका बिल संख्या ${invoiceNumber} ${daysOverdue} दिन से बकाया है।\n\n`;
        message += `बकाया राशि: ${formattedAmount}\n\n`;
        message += `यह अंतिम अनुस्मारक है। कृपया 24 घंटे में भुगतान करें, अन्यथा कानूनी कार्रवाई की जा सकती है।`;
        break;
    }

    if (paymentLink) {
      message += `\n\n💳 ऑनलाइन भुगतान करें:\n${paymentLink}`;
    }

    message += `\n\nकिसी भी प्रश्न के लिए हमसे संपर्क करें।`;

    return message;
  }

  /**
   * Build English reminder message
   */
  private buildEnglishMessage(
    type: PaymentReminder['reminderType'],
    customerName: string,
    invoiceNumber: string,
    amount: number,
    dueDate: Date,
    daysOverdue: number,
    paymentLink?: string
  ): string {
    const formattedAmount = `₹${amount.toLocaleString('en-IN')}`;
    const formattedDate = dueDate.toLocaleDateString('en-IN');

    let message = `Hello ${customerName},\n\n`;

    switch (type) {
      case 'gentle':
        message += `This is a friendly reminder that payment for invoice ${invoiceNumber} was due on ${formattedDate}.\n\n`;
        message += `Outstanding Amount: ${formattedAmount}\n\n`;
        message += `Please make the payment at your earliest convenience. Thank you!`;
        break;

      case 'standard':
        message += `Your invoice ${invoiceNumber} is ${daysOverdue} days overdue.\n\n`;
        message += `Outstanding Amount: ${formattedAmount}\n`;
        message += `Due Date: ${formattedDate}\n\n`;
        message += `Please make the payment immediately or contact us to discuss.`;
        break;

      case 'urgent':
        message += `⚠️ URGENT: Your invoice ${invoiceNumber} is ${daysOverdue} days overdue.\n\n`;
        message += `Outstanding Amount: ${formattedAmount}\n\n`;
        message += `Please make the payment today to avoid late fees.`;
        break;

      case 'final':
        message += `🚨 FINAL NOTICE: Your invoice ${invoiceNumber} is ${daysOverdue} days overdue.\n\n`;
        message += `Outstanding Amount: ${formattedAmount}\n\n`;
        message += `This is the final reminder. Please pay within 24 hours to avoid legal action.`;
        break;
    }

    if (paymentLink) {
      message += `\n\n💳 Pay Online:\n${paymentLink}`;
    }

    message += `\n\nPlease contact us if you have any questions.`;

    return message;
  }

  /**
   * Generate payment link
   */
  private async generatePaymentLink(invoiceId: string, amount: number): Promise<string> {
    try {
      // In real implementation, this would integrate with payment gateway
      // For now, generate a placeholder link
      const linkId = `pay_${Date.now()}`;
      const url = `https://pay.example.com/${linkId}`;

      const paymentLink: PaymentLink = {
        invoiceId,
        url,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
        used: false,
      };

      this.paymentLinks.set(invoiceId, paymentLink);

      return url;
    } catch (error) {
      this.handleError(error, 'Failed to generate payment link');
      throw error;
    }
  }

  /**
   * Schedule automatic reminders for an invoice
   */
  async scheduleReminders(
    invoiceId: string,
    invoiceNumber: string,
    customerId: string,
    customerName: string,
    customerPhone: string,
    amount: number,
    dueDate: Date,
    language: 'en' | 'hi' = 'en'
  ): Promise<void> {
    const schedule: ReminderSchedule = {
      invoiceId,
      reminders: [
        { daysAfterDue: 0, type: 'gentle', sent: false },      // On due date
        { daysAfterDue: 7, type: 'standard', sent: false },    // 7 days overdue
        { daysAfterDue: 14, type: 'urgent', sent: false },     // 14 days overdue
        { daysAfterDue: 21, type: 'final', sent: false },      // 21 days overdue
      ],
    };

    this.schedules.set(invoiceId, schedule);

    // Schedule first reminder
    const firstReminderDate = new Date(dueDate);
    await this.scheduleReminder({
      invoiceId,
      invoiceNumber,
      customerId,
      customerName,
      customerPhone,
      amount,
      dueDate,
      daysOverdue: 0,
      reminderType: 'gentle',
      language,
      includePaymentLink: true,
      scheduledAt: firstReminderDate,
    });

    this.log(`Scheduled reminders for invoice ${invoiceNumber}`);
  }

  /**
   * Schedule a single reminder
   */
  private async scheduleReminder(reminder: Omit<PaymentReminder, 'id' | 'status' | 'sentAt'>): Promise<void> {
    // In real implementation, this would use a job queue or scheduler
    // For now, just log the scheduled reminder
    this.log(`Reminder scheduled for ${reminder.scheduledAt.toISOString()}`);
  }

  /**
   * Update schedule when reminder is sent
   */
  private updateSchedule(invoiceId: string, reminderType: PaymentReminder['reminderType']): void {
    const schedule = this.schedules.get(invoiceId);
    if (schedule) {
      const reminder = schedule.reminders.find(r => r.type === reminderType);
      if (reminder) {
        reminder.sent = true;
      }
    }
  }

  /**
   * Record customer response to reminder
   */
  async recordResponse(
    reminderId: string,
    responseType: ReminderResponse['responseType'],
    message?: string
  ): Promise<void> {
    const reminder = this.reminders.get(reminderId);
    if (!reminder) {
      throw new Error(`Reminder not found: ${reminderId}`);
    }

    const response: ReminderResponse = {
      reminderId,
      customerId: reminder.customerId,
      responseType,
      responseDate: new Date(),
      message,
    };

    this.responses.set(reminderId, response);

    // If payment made, cancel future reminders
    if (responseType === 'payment_made') {
      await this.cancelFutureReminders(reminder.invoiceId);
    }

    this.log(`Response recorded for reminder ${reminderId}: ${responseType}`);
  }

  /**
   * Cancel future reminders for an invoice
   */
  async cancelFutureReminders(invoiceId: string): Promise<void> {
    const schedule = this.schedules.get(invoiceId);
    if (schedule) {
      schedule.reminders.forEach(r => r.sent = true); // Mark all as sent to prevent future sends
      this.log(`Cancelled future reminders for invoice ${invoiceId}`);
    }
  }

  /**
   * Send bulk reminders
   */
  async sendBulkReminders(reminders: Array<Omit<PaymentReminder, 'id' | 'status' | 'sentAt'>>): Promise<string[]> {
    const reminderIds: string[] = [];

    for (const reminder of reminders) {
      try {
        const id = await this.sendPaymentReminder(reminder);
        reminderIds.push(id);
        
        // Add delay to respect rate limits
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (error) {
        this.handleError(error, `Failed to send reminder for invoice ${reminder.invoiceNumber}`);
      }
    }

    return reminderIds;
  }

  /**
   * Get overdue invoices that need reminders
   */
  async getOverdueInvoices(): Promise<Array<{
    invoiceId: string;
    invoiceNumber: string;
    customerId: string;
    customerName: string;
    customerPhone: string;
    amount: number;
    dueDate: Date;
    daysOverdue: number;
  }>> {
    // In real implementation, this would query the database
    // For now, return empty array
    return [];
  }

  /**
   * Update reminder status
   */
  async updateReminderStatus(
    reminderId: string,
    status: 'delivered' | 'read' | 'failed'
  ): Promise<void> {
    const reminder = this.reminders.get(reminderId);
    if (reminder) {
      reminder.status = status;
      this.reminders.set(reminderId, reminder);
      this.log(`Reminder ${reminderId} status updated to ${status}`);
    }
  }

  /**
   * Get reminder statistics
   */
  getReminderStats(): ReminderStats {
    const allReminders = Array.from(this.reminders.values());
    const allResponses = Array.from(this.responses.values());

    const totalSent = allReminders.length;
    const delivered = allReminders.filter(r => r.status === 'delivered' || r.status === 'read').length;
    const read = allReminders.filter(r => r.status === 'read').length;
    const responded = allResponses.length;
    const paymentsMade = allResponses.filter(r => r.responseType === 'payment_made').length;
    const responseRate = totalSent > 0 ? (responded / totalSent) * 100 : 0;
    const conversionRate = totalSent > 0 ? (paymentsMade / totalSent) * 100 : 0;

    return {
      totalSent,
      delivered,
      read,
      responded,
      paymentsMade,
      responseRate,
      conversionRate,
    };
  }

  /**
   * Get customer reminder history
   */
  getCustomerReminders(customerId: string): PaymentReminder[] {
    return Array.from(this.reminders.values())
      .filter(r => r.customerId === customerId)
      .sort((a, b) => (b.sentAt?.getTime() || 0) - (a.sentAt?.getTime() || 0));
  }

  /**
   * Get invoice reminders
   */
  getInvoiceReminders(invoiceId: string): PaymentReminder[] {
    return Array.from(this.reminders.values())
      .filter(r => r.invoiceId === invoiceId)
      .sort((a, b) => (b.sentAt?.getTime() || 0) - (a.sentAt?.getTime() || 0));
  }

  /**
   * Check if payment link is valid
   */
  isPaymentLinkValid(invoiceId: string): boolean {
    const link = this.paymentLinks.get(invoiceId);
    if (!link) return false;
    
    return !link.used && link.expiresAt > new Date();
  }

  /**
   * Mark payment link as used
   */
  markPaymentLinkUsed(invoiceId: string): void {
    const link = this.paymentLinks.get(invoiceId);
    if (link) {
      link.used = true;
      this.paymentLinks.set(invoiceId, link);
    }
  }
}

// Export singleton instance
export const whatsappPaymentReminders = new WhatsAppPaymentReminders();
