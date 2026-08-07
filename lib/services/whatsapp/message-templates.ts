// @ts-nocheck
/**
 * WhatsApp Message Templates
 * 
 * Pre-approved message templates for WhatsApp Business API
 * Templates must be approved by Meta before use
 */

import { MessageTemplate } from './whatsapp-business-api';

/**
 * Invoice sharing template
 */
export const invoiceTemplate = (
  customerName: string,
  invoiceNumber: string,
  amount: string,
  invoiceLink: string
): MessageTemplate => ({
  name: 'invoice_share',
  language: 'en',
  components: [
    {
      type: 'header',
      parameters: [
        {
          type: 'document',
          document: {
            link: invoiceLink,
            filename: `Invoice_${invoiceNumber}.pdf`,
          },
        },
      ],
    },
    {
      type: 'body',
      parameters: [
        { type: 'text', text: customerName },
        { type: 'text', text: invoiceNumber },
        { type: 'text', text: amount },
      ],
    },
  ],
});

/**
 * Payment reminder template
 */
export const paymentReminderTemplate = (
  customerName: string,
  amount: string,
  dueDate: string,
  paymentLink: string
): MessageTemplate => ({
  name: 'payment_reminder',
  language: 'en',
  components: [
    {
      type: 'body',
      parameters: [
        { type: 'text', text: customerName },
        { type: 'text', text: amount },
        { type: 'text', text: dueDate },
      ],
    },
    {
      type: 'button',
      parameters: [
        { type: 'text', text: paymentLink },
      ],
    },
  ],
});

/**
 * Payment confirmation template
 */
export const paymentConfirmationTemplate = (
  customerName: string,
  amount: string,
  invoiceNumber: string,
  paymentDate: string
): MessageTemplate => ({
  name: 'payment_confirmation',
  language: 'en',
  components: [
    {
      type: 'body',
      parameters: [
        { type: 'text', text: customerName },
        { type: 'text', text: amount },
        { type: 'text', text: invoiceNumber },
        { type: 'text', text: paymentDate },
      ],
    },
  ],
});

/**
 * Order confirmation template
 */
export const orderConfirmationTemplate = (
  customerName: string,
  orderNumber: string,
  deliveryDate: string
): MessageTemplate => ({
  name: 'order_confirmation',
  language: 'en',
  components: [
    {
      type: 'body',
      parameters: [
        { type: 'text', text: customerName },
        { type: 'text', text: orderNumber },
        { type: 'text', text: deliveryDate },
      ],
    },
  ],
});

/**
 * Order status update template
 */
export const orderStatusTemplate = (
  customerName: string,
  orderNumber: string,
  status: string,
  estimatedDelivery?: string
): MessageTemplate => ({
  name: 'order_status',
  language: 'en',
  components: [
    {
      type: 'body',
      parameters: [
        { type: 'text', text: customerName },
        { type: 'text', text: orderNumber },
        { type: 'text', text: status },
        { type: 'text', text: estimatedDelivery || 'N/A' },
      ],
    },
  ],
});

/**
 * Low stock alert template
 */
export const lowStockAlertTemplate = (
  productName: string,
  currentStock: string,
  reorderLevel: string
): MessageTemplate => ({
  name: 'low_stock_alert',
  language: 'en',
  components: [
    {
      type: 'body',
      parameters: [
        { type: 'text', text: productName },
        { type: 'text', text: currentStock },
        { type: 'text', text: reorderLevel },
      ],
    },
  ],
});

/**
 * Daily business summary template
 */
export const dailySummaryTemplate = (
  date: string,
  totalSales: string,
  totalCollections: string,
  pendingOrders: string,
  lowStockItems: string
): MessageTemplate => ({
  name: 'daily_summary',
  language: 'en',
  components: [
    {
      type: 'body',
      parameters: [
        { type: 'text', text: date },
        { type: 'text', text: totalSales },
        { type: 'text', text: totalCollections },
        { type: 'text', text: pendingOrders },
        { type: 'text', text: lowStockItems },
      ],
    },
  ],
});

/**
 * Welcome message template
 */
export const welcomeTemplate = (customerName: string): MessageTemplate => ({
  name: 'welcome_message',
  language: 'en',
  components: [
    {
      type: 'body',
      parameters: [
        { type: 'text', text: customerName },
      ],
    },
  ],
});

/**
 * Template for Hindi language
 */
export const invoiceTemplateHindi = (
  customerName: string,
  invoiceNumber: string,
  amount: string,
  invoiceLink: string
): MessageTemplate => ({
  name: 'invoice_share_hindi',
  language: 'hi',
  components: [
    {
      type: 'header',
      parameters: [
        {
          type: 'document',
          document: {
            link: invoiceLink,
            filename: `Invoice_${invoiceNumber}.pdf`,
          },
        },
      ],
    },
    {
      type: 'body',
      parameters: [
        { type: 'text', text: customerName },
        { type: 'text', text: invoiceNumber },
        { type: 'text', text: amount },
      ],
    },
  ],
});

/**
 * Get template by name and language
 */
export function getTemplate(
  templateName: string,
  language: 'en' | 'hi' = 'en',
  params: Record<string, string>
): MessageTemplate | null {
  const templates: Record<string, (params: Record<string, string>) => MessageTemplate> = {
    invoice_share: (p) => invoiceTemplate(p.customerName, p.invoiceNumber, p.amount, p.invoiceLink),
    payment_reminder: (p) => paymentReminderTemplate(p.customerName, p.amount, p.dueDate, p.paymentLink),
    payment_confirmation: (p) => paymentConfirmationTemplate(p.customerName, p.amount, p.invoiceNumber, p.paymentDate),
    order_confirmation: (p) => orderConfirmationTemplate(p.customerName, p.orderNumber, p.deliveryDate),
    order_status: (p) => orderStatusTemplate(p.customerName, p.orderNumber, p.status, p.estimatedDelivery),
    low_stock_alert: (p) => lowStockAlertTemplate(p.productName, p.currentStock, p.reorderLevel),
    daily_summary: (p) => dailySummaryTemplate(p.date, p.totalSales, p.totalCollections, p.pendingOrders, p.lowStockItems),
    welcome_message: (p) => welcomeTemplate(p.customerName),
  };

  const templateFn = templates[templateName];
  if (!templateFn) return null;

  return templateFn(params);
}
