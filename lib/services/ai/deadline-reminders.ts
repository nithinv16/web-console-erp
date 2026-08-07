// @ts-nocheck
/**
 * Deadline Reminders Service
 * 
 * Sends reminders for financial and compliance deadlines in simple language
 * with step-by-step guidance on what needs to be done.
 * 
 * Requirement 15.6
 */

export interface Deadline {
  id: string;
  type: 'gst_filing' | 'tds_payment' | 'payment_due' | 'invoice_due' | 'tax_payment' | 'other';
  title: string;
  titleHindi: string;
  dueDate: Date;
  description: string;
  descriptionHindi: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  status: 'pending' | 'completed' | 'overdue';
  amount?: number;
  relatedEntity?: string;
}

export interface DeadlineReminder {
  deadline: Deadline;
  daysUntilDue: number;
  message: string;
  messageHindi: string;
  urgency: 'urgent' | 'soon' | 'upcoming';
  actionSteps: ActionStep[];
  actionStepsHindi: ActionStep[];
}

export interface ActionStep {
  step: number;
  instruction: string;
  completed: boolean;
  helpText?: string;
}

/**
 * Deadline Reminders Service
 * Manages financial and compliance deadline reminders
 */
export class DeadlineReminders {
  /**
   * Generate reminder for a deadline
   */
  generateReminder(deadline: Deadline, language: 'hi' | 'en' = 'en'): DeadlineReminder {
    const now = new Date();
    const daysUntilDue = Math.ceil((deadline.dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    
    const urgency = this.determineUrgency(daysUntilDue, deadline.status);
    const message = this.generateReminderMessage(deadline, daysUntilDue, language);
    const actionSteps = this.generateActionSteps(deadline, language);

    return {
      deadline,
      daysUntilDue,
      message: message.en,
      messageHindi: message.hi,
      urgency,
      actionSteps: actionSteps.en,
      actionStepsHindi: actionSteps.hi
    };
  }

  /**
   * Generate reminder message in simple language
   */
  private generateReminderMessage(
    deadline: Deadline,
    daysUntilDue: number,
    language: 'hi' | 'en'
  ): { en: string; hi: string } {
    let messageEn = '';
    let messageHi = '';

    if (deadline.status === 'overdue') {
      messageEn = `⚠️ URGENT: ${deadline.title} was due ${Math.abs(daysUntilDue)} days ago! Please complete it immediately to avoid penalties.`;
      messageHi = `⚠️ जरूरी: ${deadline.titleHindi} ${Math.abs(daysUntilDue)} दिन पहले होना था! जुर्माने से बचने के लिए तुरंत पूरा करें।`;
    } else if (daysUntilDue === 0) {
      messageEn = `⚠️ TODAY: ${deadline.title} is due today! ${deadline.description}`;
      messageHi = `⚠️ आज: ${deadline.titleHindi} आज होना है! ${deadline.descriptionHindi}`;
    } else if (daysUntilDue === 1) {
      messageEn = `⚠️ TOMORROW: ${deadline.title} is due tomorrow. ${deadline.description}`;
      messageHi = `⚠️ कल: ${deadline.titleHindi} कल होना है। ${deadline.descriptionHindi}`;
    } else if (daysUntilDue <= 3) {
      messageEn = `⚠️ ${deadline.title} is due in ${daysUntilDue} days. ${deadline.description}`;
      messageHi = `⚠️ ${deadline.titleHindi} ${daysUntilDue} दिन में होना है। ${deadline.descriptionHindi}`;
    } else if (daysUntilDue <= 7) {
      messageEn = `📅 ${deadline.title} is due in ${daysUntilDue} days. ${deadline.description}`;
      messageHi = `📅 ${deadline.titleHindi} ${daysUntilDue} दिन में होना है। ${deadline.descriptionHindi}`;
    } else {
      messageEn = `📅 Reminder: ${deadline.title} is due on ${this.formatDate(deadline.dueDate)}. ${deadline.description}`;
      messageHi = `📅 याद दिलाना: ${deadline.titleHindi} ${this.formatDate(deadline.dueDate)} को होना है। ${deadline.descriptionHindi}`;
    }

    if (deadline.amount) {
      messageEn += ` Amount: ₹${this.formatCurrency(deadline.amount)}`;
      messageHi += ` रकम: ₹${this.formatCurrency(deadline.amount)}`;
    }

    return { en: messageEn, hi: messageHi };
  }

  /**
   * Generate step-by-step action steps for each deadline type
   */
  private generateActionSteps(deadline: Deadline, language: 'hi' | 'en'): { en: ActionStep[]; hi: ActionStep[] } {
    const stepsEn: ActionStep[] = [];
    const stepsHi: ActionStep[] = [];

    switch (deadline.type) {
      case 'gst_filing':
        stepsEn.push(
          {
            step: 1,
            instruction: 'Go to Reports → GST Reports',
            completed: false,
            helpText: 'This will show all your GST transactions for the period'
          },
          {
            step: 2,
            instruction: 'Review your sales and purchases',
            completed: false,
            helpText: 'Make sure all invoices are recorded correctly'
          },
          {
            step: 3,
            instruction: 'Click "Generate GSTR-1" or "Generate GSTR-3B"',
            completed: false,
            helpText: 'The system will prepare your return automatically'
          },
          {
            step: 4,
            instruction: 'Review the return and click "File Return"',
            completed: false,
            helpText: 'This will submit your return to GST portal'
          },
          {
            step: 5,
            instruction: 'Pay any tax due',
            completed: false,
            helpText: 'Use the challan generated by the system'
          }
        );

        stepsHi.push(
          {
            step: 1,
            instruction: 'रिपोर्ट → जीएसटी रिपोर्ट पर जाएं',
            completed: false,
            helpText: 'यह आपके सभी जीएसटी लेनदेन दिखाएगा'
          },
          {
            step: 2,
            instruction: 'अपनी बिक्री और खरीद देखें',
            completed: false,
            helpText: 'सुनिश्चित करें कि सभी बिल सही दर्ज हैं'
          },
          {
            step: 3,
            instruction: '"GSTR-1 बनाएं" या "GSTR-3B बनाएं" पर क्लिक करें',
            completed: false,
            helpText: 'सिस्टम आपका रिटर्न अपने आप तैयार करेगा'
          },
          {
            step: 4,
            instruction: 'रिटर्न देखें और "रिटर्न भरें" पर क्लिक करें',
            completed: false,
            helpText: 'यह आपका रिटर्न जीएसटी पोर्टल पर जमा करेगा'
          },
          {
            step: 5,
            instruction: 'कोई भी टैक्स चुकाएं',
            completed: false,
            helpText: 'सिस्टम द्वारा बनाया गया चालान उपयोग करें'
          }
        );
        break;

      case 'tds_payment':
        stepsEn.push(
          {
            step: 1,
            instruction: 'Go to Finance → TDS Reports',
            completed: false,
            helpText: 'This shows all TDS deducted this quarter'
          },
          {
            step: 2,
            instruction: 'Check the total TDS amount to pay',
            completed: false,
            helpText: 'Make sure all deductions are recorded'
          },
          {
            step: 3,
            instruction: 'Click "Generate Challan"',
            completed: false,
            helpText: 'This creates the payment challan'
          },
          {
            step: 4,
            instruction: 'Pay online through your bank',
            completed: false,
            helpText: 'Use net banking or visit bank branch'
          },
          {
            step: 5,
            instruction: 'Upload challan receipt in the system',
            completed: false,
            helpText: 'This keeps your records complete'
          }
        );

        stepsHi.push(
          {
            step: 1,
            instruction: 'फाइनेंस → टीडीएस रिपोर्ट पर जाएं',
            completed: false,
            helpText: 'यह इस तिमाही का सभी टीडीएस दिखाएगा'
          },
          {
            step: 2,
            instruction: 'कुल टीडीएस रकम देखें',
            completed: false,
            helpText: 'सुनिश्चित करें कि सभी कटौती दर्ज हैं'
          },
          {
            step: 3,
            instruction: '"चालान बनाएं" पर क्लिक करें',
            completed: false,
            helpText: 'यह पेमेंट चालान बनाएगा'
          },
          {
            step: 4,
            instruction: 'अपने बैंक से ऑनलाइन भुगतान करें',
            completed: false,
            helpText: 'नेट बैंकिंग या बैंक ब्रांच जाएं'
          },
          {
            step: 5,
            instruction: 'चालान रसीद सिस्टम में अपलोड करें',
            completed: false,
            helpText: 'यह आपके रिकॉर्ड पूरे रखेगा'
          }
        );
        break;

      case 'payment_due':
        stepsEn.push(
          {
            step: 1,
            instruction: 'Go to Finance → Payments',
            completed: false,
            helpText: 'This shows all pending payments'
          },
          {
            step: 2,
            instruction: `Find payment for ${deadline.relatedEntity || 'this supplier'}`,
            completed: false,
            helpText: 'Check the amount and due date'
          },
          {
            step: 3,
            instruction: 'Click "Record Payment"',
            completed: false,
            helpText: 'Enter payment details'
          },
          {
            step: 4,
            instruction: 'Select payment method (Cash/Bank/UPI)',
            completed: false,
            helpText: 'Choose how you paid'
          },
          {
            step: 5,
            instruction: 'Save the payment',
            completed: false,
            helpText: 'This updates your accounts'
          }
        );

        stepsHi.push(
          {
            step: 1,
            instruction: 'फाइनेंस → पेमेंट पर जाएं',
            completed: false,
            helpText: 'यह सभी बाकी पेमेंट दिखाएगा'
          },
          {
            step: 2,
            instruction: `${deadline.relatedEntity || 'इस सप्लायर'} का पेमेंट खोजें`,
            completed: false,
            helpText: 'रकम और तारीख देखें'
          },
          {
            step: 3,
            instruction: '"पेमेंट रिकॉर्ड करें" पर क्लिक करें',
            completed: false,
            helpText: 'पेमेंट की जानकारी भरें'
          },
          {
            step: 4,
            instruction: 'पेमेंट तरीका चुनें (नकद/बैंक/UPI)',
            completed: false,
            helpText: 'आपने कैसे दिया वह चुनें'
          },
          {
            step: 5,
            instruction: 'पेमेंट सेव करें',
            completed: false,
            helpText: 'यह आपके खाते अपडेट करेगा'
          }
        );
        break;

      case 'invoice_due':
        stepsEn.push(
          {
            step: 1,
            instruction: 'Go to Sales → Invoices',
            completed: false,
            helpText: 'This shows all pending invoices'
          },
          {
            step: 2,
            instruction: `Find invoice for ${deadline.relatedEntity || 'this customer'}`,
            completed: false,
            helpText: 'Check the amount due'
          },
          {
            step: 3,
            instruction: 'Click "Send Reminder"',
            completed: false,
            helpText: 'This sends a payment reminder to customer'
          },
          {
            step: 4,
            instruction: 'Or call the customer directly',
            completed: false,
            helpText: 'Personal follow-up works better'
          },
          {
            step: 5,
            instruction: 'Record payment when received',
            completed: false,
            helpText: 'Update the system immediately'
          }
        );

        stepsHi.push(
          {
            step: 1,
            instruction: 'सेल्स → बिल पर जाएं',
            completed: false,
            helpText: 'यह सभी बाकी बिल दिखाएगा'
          },
          {
            step: 2,
            instruction: `${deadline.relatedEntity || 'इस ग्राहक'} का बिल खोजें`,
            completed: false,
            helpText: 'बाकी रकम देखें'
          },
          {
            step: 3,
            instruction: '"रिमाइंडर भेजें" पर क्लिक करें',
            completed: false,
            helpText: 'यह ग्राहक को पेमेंट रिमाइंडर भेजेगा'
          },
          {
            step: 4,
            instruction: 'या ग्राहक को सीधे फोन करें',
            completed: false,
            helpText: 'व्यक्तिगत फॉलो-अप बेहतर काम करता है'
          },
          {
            step: 5,
            instruction: 'पेमेंट मिलने पर रिकॉर्ड करें',
            completed: false,
            helpText: 'सिस्टम तुरंत अपडेट करें'
          }
        );
        break;

      default:
        stepsEn.push({
          step: 1,
          instruction: deadline.description,
          completed: false
        });
        stepsHi.push({
          step: 1,
          instruction: deadline.descriptionHindi,
          completed: false
        });
    }

    return { en: stepsEn, hi: stepsHi };
  }

  /**
   * Determine urgency based on days until due
   */
  private determineUrgency(daysUntilDue: number, status: string): 'urgent' | 'soon' | 'upcoming' {
    if (status === 'overdue' || daysUntilDue <= 1) {
      return 'urgent';
    } else if (daysUntilDue <= 7) {
      return 'soon';
    } else {
      return 'upcoming';
    }
  }

  /**
   * Get all upcoming deadlines
   */
  getUpcomingDeadlines(deadlines: Deadline[], daysAhead: number = 30): Deadline[] {
    const now = new Date();
    const futureDate = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);

    return deadlines
      .filter(d => d.status !== 'completed' && d.dueDate <= futureDate)
      .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  }

  /**
   * Get overdue deadlines
   */
  getOverdueDeadlines(deadlines: Deadline[]): Deadline[] {
    const now = new Date();
    return deadlines
      .filter(d => d.status !== 'completed' && d.dueDate < now)
      .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  }

  /**
   * Get critical deadlines (due within 3 days)
   */
  getCriticalDeadlines(deadlines: Deadline[]): Deadline[] {
    const now = new Date();
    const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    return deadlines
      .filter(d => d.status !== 'completed' && d.dueDate <= threeDaysFromNow && d.dueDate >= now)
      .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  }

  /**
   * Generate daily deadline summary
   */
  generateDailySummary(deadlines: Deadline[], language: 'hi' | 'en' = 'en'): string {
    const overdue = this.getOverdueDeadlines(deadlines);
    const critical = this.getCriticalDeadlines(deadlines);
    const upcoming = this.getUpcomingDeadlines(deadlines, 7);

    let summary = '';

    if (language === 'hi') {
      summary = '📅 आज की डेडलाइन सारांश\n\n';
      
      if (overdue.length > 0) {
        summary += `⚠️ ${overdue.length} काम समय से पहले होने थे:\n`;
        overdue.forEach(d => {
          summary += `  • ${d.titleHindi}\n`;
        });
        summary += '\n';
      }

      if (critical.length > 0) {
        summary += `🔔 ${critical.length} काम जल्द होने हैं:\n`;
        critical.forEach(d => {
          const days = Math.ceil((d.dueDate.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
          summary += `  • ${d.titleHindi} (${days} दिन में)\n`;
        });
        summary += '\n';
      }

      if (upcoming.length > 0) {
        summary += `📋 अगले 7 दिन में ${upcoming.length} काम:\n`;
        upcoming.slice(0, 5).forEach(d => {
          summary += `  • ${d.titleHindi} - ${this.formatDate(d.dueDate)}\n`;
        });
      }

      if (overdue.length === 0 && critical.length === 0 && upcoming.length === 0) {
        summary += '✅ कोई जरूरी काम नहीं है। बढ़िया!';
      }
    } else {
      summary = '📅 Today\'s Deadline Summary\n\n';
      
      if (overdue.length > 0) {
        summary += `⚠️ ${overdue.length} overdue tasks:\n`;
        overdue.forEach(d => {
          summary += `  • ${d.title}\n`;
        });
        summary += '\n';
      }

      if (critical.length > 0) {
        summary += `🔔 ${critical.length} tasks due soon:\n`;
        critical.forEach(d => {
          const days = Math.ceil((d.dueDate.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
          summary += `  • ${d.title} (in ${days} days)\n`;
        });
        summary += '\n';
      }

      if (upcoming.length > 0) {
        summary += `📋 ${upcoming.length} tasks in next 7 days:\n`;
        upcoming.slice(0, 5).forEach(d => {
          summary += `  • ${d.title} - ${this.formatDate(d.dueDate)}\n`;
        });
      }

      if (overdue.length === 0 && critical.length === 0 && upcoming.length === 0) {
        summary += '✅ No urgent tasks. Great job!';
      }
    }

    return summary;
  }

  /**
   * Format date in DD/MM/YYYY format
   */
  private formatDate(date: Date): string {
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  }

  /**
   * Format currency
   */
  private formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: 2,
      minimumFractionDigits: 0
    }).format(amount);
  }
}

// Export singleton instance
export const deadlineReminders = new DeadlineReminders();
