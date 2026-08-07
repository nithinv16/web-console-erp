// @ts-nocheck
/**
 * Professional Invoice Templates System
 * 
 * Provides a comprehensive set of production-ready invoice templates
 * for Indian businesses with GST compliance, multi-language support,
 * and customization options.
 * 
 * Template Types:
 * 1. Standard B2B Tax Invoice
 * 2. B2C Retail Invoice
 * 3. Export Invoice
 * 4. Proforma Invoice
 * 5. Credit Note
 * 6. Debit Note
 * 7. Delivery Challan
 * 8. Receipt/Cash Memo
 */

export interface InvoiceTemplateConfig {
    id: string;
    name: string;
    type: InvoiceTemplateType;
    description: string;
    thumbnail?: string;
    isDefault?: boolean;
    settings: TemplateSettings;
    layout: TemplateLayout;
}

export type InvoiceTemplateType =
    | 'tax_invoice'
    | 'proforma_invoice'
    | 'export_invoice'
    | 'retail_invoice'
    | 'credit_note'
    | 'debit_note'
    | 'delivery_challan'
    | 'receipt';

export interface TemplateSettings {
    paperSize: 'A4' | 'A5' | 'Letter' | 'Thermal';
    orientation: 'portrait' | 'landscape';
    fontSize: 'small' | 'medium' | 'large';
    fontFamily: string;
    primaryColor: string;
    secondaryColor: string;
    showLogo: boolean;
    logoPosition: 'left' | 'center' | 'right';
    showWatermark: boolean;
    watermarkText?: string;
    showQRCode: boolean;
    showBankDetails: boolean;
    showTermsAndConditions: boolean;
    showSignature: boolean;
    language: 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'mr' | 'bn' | 'gu';
    dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
    currencyFormat: 'INR' | 'USD' | 'EUR';
}

export interface TemplateLayout {
    header: HeaderConfig;
    customerSection: CustomerSectionConfig;
    itemsTable: ItemsTableConfig;
    totalsSection: TotalsSectionConfig;
    footer: FooterConfig;
    customSections?: CustomSection[];
}

export interface HeaderConfig {
    showCompanyName: boolean;
    showCompanyAddress: boolean;
    showGSTIN: boolean;
    showPhone: boolean;
    showEmail: boolean;
    showWebsite: boolean;
    headerStyle: 'classic' | 'modern' | 'minimal' | 'professional';
}

export interface CustomerSectionConfig {
    showBillTo: boolean;
    showShipTo: boolean;
    showCustomerGSTIN: boolean;
    showPlaceOfSupply: boolean;
    layout: 'side_by_side' | 'stacked';
}

export interface ItemsTableConfig {
    columns: ItemColumn[];
    showSerialNumber: boolean;
    showHSNCode: boolean;
    showUnit: boolean;
    showTaxBreakup: boolean;
    showDiscount: boolean;
    alternateRowColors: boolean;
}

export interface ItemColumn {
    key: string;
    label: string;
    width: number;
    align: 'left' | 'center' | 'right';
    visible: boolean;
}

export interface TotalsSectionConfig {
    showSubtotal: boolean;
    showDiscount: boolean;
    showTaxBreakup: boolean;
    showCGST: boolean;
    showSGST: boolean;
    showIGST: boolean;
    showCESS: boolean;
    showRoundOff: boolean;
    showAmountInWords: boolean;
    position: 'left' | 'right' | 'center';
}

export interface FooterConfig {
    showBankDetails: boolean;
    showTerms: boolean;
    showSignature: boolean;
    showDeclaration: boolean;
    showThankYouNote: boolean;
    customFooterText?: string;
}

export interface CustomSection {
    id: string;
    title: string;
    content: string;
    position: 'before_items' | 'after_items' | 'before_totals' | 'after_totals';
}

// Pre-built Templates
export const INVOICE_TEMPLATES: InvoiceTemplateConfig[] = [
    {
        id: 'tpl_standard_b2b',
        name: 'Standard B2B Tax Invoice',
        type: 'tax_invoice',
        description: 'Professional GST-compliant tax invoice for business-to-business transactions',
        isDefault: true,
        settings: {
            paperSize: 'A4',
            orientation: 'portrait',
            fontSize: 'medium',
            fontFamily: 'Inter',
            primaryColor: '#1a365d',
            secondaryColor: '#2b6cb0',
            showLogo: true,
            logoPosition: 'left',
            showWatermark: false,
            showQRCode: true,
            showBankDetails: true,
            showTermsAndConditions: true,
            showSignature: true,
            language: 'en',
            dateFormat: 'DD/MM/YYYY',
            currencyFormat: 'INR',
        },
        layout: {
            header: {
                showCompanyName: true,
                showCompanyAddress: true,
                showGSTIN: true,
                showPhone: true,
                showEmail: true,
                showWebsite: true,
                headerStyle: 'professional',
            },
            customerSection: {
                showBillTo: true,
                showShipTo: true,
                showCustomerGSTIN: true,
                showPlaceOfSupply: true,
                layout: 'side_by_side',
            },
            itemsTable: {
                columns: [
                    { key: 'sno', label: 'S.No', width: 5, align: 'center', visible: true },
                    { key: 'description', label: 'Description', width: 30, align: 'left', visible: true },
                    { key: 'hsn', label: 'HSN/SAC', width: 10, align: 'center', visible: true },
                    { key: 'qty', label: 'Qty', width: 8, align: 'right', visible: true },
                    { key: 'unit', label: 'Unit', width: 7, align: 'center', visible: true },
                    { key: 'rate', label: 'Rate', width: 12, align: 'right', visible: true },
                    { key: 'discount', label: 'Discount', width: 8, align: 'right', visible: true },
                    { key: 'taxable', label: 'Taxable', width: 10, align: 'right', visible: true },
                    { key: 'tax', label: 'GST %', width: 5, align: 'center', visible: true },
                    { key: 'amount', label: 'Amount', width: 10, align: 'right', visible: true },
                ],
                showSerialNumber: true,
                showHSNCode: true,
                showUnit: true,
                showTaxBreakup: true,
                showDiscount: true,
                alternateRowColors: true,
            },
            totalsSection: {
                showSubtotal: true,
                showDiscount: true,
                showTaxBreakup: true,
                showCGST: true,
                showSGST: true,
                showIGST: true,
                showCESS: false,
                showRoundOff: true,
                showAmountInWords: true,
                position: 'right',
            },
            footer: {
                showBankDetails: true,
                showTerms: true,
                showSignature: true,
                showDeclaration: true,
                showThankYouNote: true,
            },
        },
    },
    {
        id: 'tpl_retail_pos',
        name: 'Retail POS Receipt',
        type: 'retail_invoice',
        description: 'Compact receipt format for retail point-of-sale transactions',
        settings: {
            paperSize: 'Thermal',
            orientation: 'portrait',
            fontSize: 'small',
            fontFamily: 'Courier',
            primaryColor: '#000000',
            secondaryColor: '#333333',
            showLogo: true,
            logoPosition: 'center',
            showWatermark: false,
            showQRCode: true,
            showBankDetails: false,
            showTermsAndConditions: false,
            showSignature: false,
            language: 'en',
            dateFormat: 'DD/MM/YYYY',
            currencyFormat: 'INR',
        },
        layout: {
            header: {
                showCompanyName: true,
                showCompanyAddress: true,
                showGSTIN: true,
                showPhone: true,
                showEmail: false,
                showWebsite: false,
                headerStyle: 'minimal',
            },
            customerSection: {
                showBillTo: false,
                showShipTo: false,
                showCustomerGSTIN: false,
                showPlaceOfSupply: false,
                layout: 'stacked',
            },
            itemsTable: {
                columns: [
                    { key: 'description', label: 'Item', width: 50, align: 'left', visible: true },
                    { key: 'qty', label: 'Qty', width: 15, align: 'center', visible: true },
                    { key: 'rate', label: 'Rate', width: 15, align: 'right', visible: true },
                    { key: 'amount', label: 'Amt', width: 20, align: 'right', visible: true },
                ],
                showSerialNumber: false,
                showHSNCode: false,
                showUnit: false,
                showTaxBreakup: false,
                showDiscount: false,
                alternateRowColors: false,
            },
            totalsSection: {
                showSubtotal: true,
                showDiscount: true,
                showTaxBreakup: false,
                showCGST: false,
                showSGST: false,
                showIGST: false,
                showCESS: false,
                showRoundOff: true,
                showAmountInWords: false,
                position: 'right',
            },
            footer: {
                showBankDetails: false,
                showTerms: false,
                showSignature: false,
                showDeclaration: false,
                showThankYouNote: true,
                customFooterText: 'Thank you for shopping with us!',
            },
        },
    },
    {
        id: 'tpl_proforma',
        name: 'Proforma Invoice',
        type: 'proforma_invoice',
        description: 'Pre-sale quotation format with validity period',
        settings: {
            paperSize: 'A4',
            orientation: 'portrait',
            fontSize: 'medium',
            fontFamily: 'Inter',
            primaryColor: '#2d3748',
            secondaryColor: '#4a5568',
            showLogo: true,
            logoPosition: 'left',
            showWatermark: true,
            watermarkText: 'PROFORMA',
            showQRCode: false,
            showBankDetails: true,
            showTermsAndConditions: true,
            showSignature: true,
            language: 'en',
            dateFormat: 'DD/MM/YYYY',
            currencyFormat: 'INR',
        },
        layout: {
            header: {
                showCompanyName: true,
                showCompanyAddress: true,
                showGSTIN: true,
                showPhone: true,
                showEmail: true,
                showWebsite: true,
                headerStyle: 'modern',
            },
            customerSection: {
                showBillTo: true,
                showShipTo: true,
                showCustomerGSTIN: true,
                showPlaceOfSupply: true,
                layout: 'side_by_side',
            },
            itemsTable: {
                columns: [
                    { key: 'sno', label: 'S.No', width: 5, align: 'center', visible: true },
                    { key: 'description', label: 'Description', width: 35, align: 'left', visible: true },
                    { key: 'hsn', label: 'HSN/SAC', width: 10, align: 'center', visible: true },
                    { key: 'qty', label: 'Qty', width: 10, align: 'right', visible: true },
                    { key: 'rate', label: 'Rate', width: 15, align: 'right', visible: true },
                    { key: 'tax', label: 'GST %', width: 10, align: 'center', visible: true },
                    { key: 'amount', label: 'Amount', width: 15, align: 'right', visible: true },
                ],
                showSerialNumber: true,
                showHSNCode: true,
                showUnit: true,
                showTaxBreakup: true,
                showDiscount: false,
                alternateRowColors: true,
            },
            totalsSection: {
                showSubtotal: true,
                showDiscount: false,
                showTaxBreakup: true,
                showCGST: true,
                showSGST: true,
                showIGST: true,
                showCESS: false,
                showRoundOff: true,
                showAmountInWords: true,
                position: 'right',
            },
            footer: {
                showBankDetails: true,
                showTerms: true,
                showSignature: true,
                showDeclaration: false,
                showThankYouNote: true,
                customFooterText: 'This is a proforma invoice. Valid for 30 days.',
            },
        },
    },
    {
        id: 'tpl_export',
        name: 'Export Invoice',
        type: 'export_invoice',
        description: 'International export invoice with foreign currency support',
        settings: {
            paperSize: 'A4',
            orientation: 'portrait',
            fontSize: 'medium',
            fontFamily: 'Inter',
            primaryColor: '#1e3a5f',
            secondaryColor: '#3d5a80',
            showLogo: true,
            logoPosition: 'left',
            showWatermark: true,
            watermarkText: 'EXPORT',
            showQRCode: true,
            showBankDetails: true,
            showTermsAndConditions: true,
            showSignature: true,
            language: 'en',
            dateFormat: 'DD/MM/YYYY',
            currencyFormat: 'USD',
        },
        layout: {
            header: {
                showCompanyName: true,
                showCompanyAddress: true,
                showGSTIN: true,
                showPhone: true,
                showEmail: true,
                showWebsite: true,
                headerStyle: 'professional',
            },
            customerSection: {
                showBillTo: true,
                showShipTo: true,
                showCustomerGSTIN: false,
                showPlaceOfSupply: false,
                layout: 'side_by_side',
            },
            itemsTable: {
                columns: [
                    { key: 'sno', label: 'S.No', width: 5, align: 'center', visible: true },
                    { key: 'description', label: 'Description', width: 35, align: 'left', visible: true },
                    { key: 'hsn', label: 'HS Code', width: 12, align: 'center', visible: true },
                    { key: 'qty', label: 'Qty', width: 10, align: 'right', visible: true },
                    { key: 'unit', label: 'Unit', width: 8, align: 'center', visible: true },
                    { key: 'rate', label: 'Unit Price', width: 15, align: 'right', visible: true },
                    { key: 'amount', label: 'Amount', width: 15, align: 'right', visible: true },
                ],
                showSerialNumber: true,
                showHSNCode: true,
                showUnit: true,
                showTaxBreakup: false,
                showDiscount: false,
                alternateRowColors: true,
            },
            totalsSection: {
                showSubtotal: true,
                showDiscount: true,
                showTaxBreakup: false,
                showCGST: false,
                showSGST: false,
                showIGST: false,
                showCESS: false,
                showRoundOff: false,
                showAmountInWords: true,
                position: 'right',
            },
            footer: {
                showBankDetails: true,
                showTerms: true,
                showSignature: true,
                showDeclaration: true,
                showThankYouNote: true,
            },
            customSections: [
                {
                    id: 'export_info',
                    title: 'Export Details',
                    content: 'IEC Code: | Port of Loading: | Port of Discharge: | Terms of Payment: | Country of Origin: India',
                    position: 'before_items',
                },
            ],
        },
    },
    {
        id: 'tpl_credit_note',
        name: 'Credit Note',
        type: 'credit_note',
        description: 'Credit note for returns and adjustments',
        settings: {
            paperSize: 'A4',
            orientation: 'portrait',
            fontSize: 'medium',
            fontFamily: 'Inter',
            primaryColor: '#c53030',
            secondaryColor: '#e53e3e',
            showLogo: true,
            logoPosition: 'left',
            showWatermark: true,
            watermarkText: 'CREDIT NOTE',
            showQRCode: false,
            showBankDetails: false,
            showTermsAndConditions: true,
            showSignature: true,
            language: 'en',
            dateFormat: 'DD/MM/YYYY',
            currencyFormat: 'INR',
        },
        layout: {
            header: {
                showCompanyName: true,
                showCompanyAddress: true,
                showGSTIN: true,
                showPhone: true,
                showEmail: true,
                showWebsite: false,
                headerStyle: 'professional',
            },
            customerSection: {
                showBillTo: true,
                showShipTo: false,
                showCustomerGSTIN: true,
                showPlaceOfSupply: true,
                layout: 'stacked',
            },
            itemsTable: {
                columns: [
                    { key: 'sno', label: 'S.No', width: 5, align: 'center', visible: true },
                    { key: 'description', label: 'Description', width: 40, align: 'left', visible: true },
                    { key: 'hsn', label: 'HSN/SAC', width: 12, align: 'center', visible: true },
                    { key: 'qty', label: 'Qty', width: 10, align: 'right', visible: true },
                    { key: 'rate', label: 'Rate', width: 15, align: 'right', visible: true },
                    { key: 'amount', label: 'Amount', width: 18, align: 'right', visible: true },
                ],
                showSerialNumber: true,
                showHSNCode: true,
                showUnit: false,
                showTaxBreakup: true,
                showDiscount: false,
                alternateRowColors: true,
            },
            totalsSection: {
                showSubtotal: true,
                showDiscount: false,
                showTaxBreakup: true,
                showCGST: true,
                showSGST: true,
                showIGST: true,
                showCESS: false,
                showRoundOff: true,
                showAmountInWords: true,
                position: 'right',
            },
            footer: {
                showBankDetails: false,
                showTerms: true,
                showSignature: true,
                showDeclaration: true,
                showThankYouNote: false,
            },
            customSections: [
                {
                    id: 'ref_invoice',
                    title: 'Reference',
                    content: 'Original Invoice No: | Original Invoice Date: | Reason for Credit:',
                    position: 'before_items',
                },
            ],
        },
    },
    {
        id: 'tpl_delivery_challan',
        name: 'Delivery Challan',
        type: 'delivery_challan',
        description: 'Goods delivery note without tax invoice',
        settings: {
            paperSize: 'A4',
            orientation: 'portrait',
            fontSize: 'medium',
            fontFamily: 'Inter',
            primaryColor: '#2f855a',
            secondaryColor: '#38a169',
            showLogo: true,
            logoPosition: 'left',
            showWatermark: true,
            watermarkText: 'DELIVERY CHALLAN',
            showQRCode: false,
            showBankDetails: false,
            showTermsAndConditions: false,
            showSignature: true,
            language: 'en',
            dateFormat: 'DD/MM/YYYY',
            currencyFormat: 'INR',
        },
        layout: {
            header: {
                showCompanyName: true,
                showCompanyAddress: true,
                showGSTIN: true,
                showPhone: true,
                showEmail: true,
                showWebsite: false,
                headerStyle: 'modern',
            },
            customerSection: {
                showBillTo: true,
                showShipTo: true,
                showCustomerGSTIN: true,
                showPlaceOfSupply: false,
                layout: 'side_by_side',
            },
            itemsTable: {
                columns: [
                    { key: 'sno', label: 'S.No', width: 8, align: 'center', visible: true },
                    { key: 'description', label: 'Description', width: 50, align: 'left', visible: true },
                    { key: 'hsn', label: 'HSN', width: 12, align: 'center', visible: true },
                    { key: 'qty', label: 'Quantity', width: 15, align: 'right', visible: true },
                    { key: 'unit', label: 'Unit', width: 15, align: 'center', visible: true },
                ],
                showSerialNumber: true,
                showHSNCode: true,
                showUnit: true,
                showTaxBreakup: false,
                showDiscount: false,
                alternateRowColors: true,
            },
            totalsSection: {
                showSubtotal: false,
                showDiscount: false,
                showTaxBreakup: false,
                showCGST: false,
                showSGST: false,
                showIGST: false,
                showCESS: false,
                showRoundOff: false,
                showAmountInWords: false,
                position: 'right',
            },
            footer: {
                showBankDetails: false,
                showTerms: false,
                showSignature: true,
                showDeclaration: false,
                showThankYouNote: false,
                customFooterText: 'Received the above goods in good condition.',
            },
            customSections: [
                {
                    id: 'challan_info',
                    title: 'Challan Details',
                    content: 'Challan Type: | Transport Mode: | Vehicle No: | LR/RR No:',
                    position: 'before_items',
                },
                {
                    id: 'receiver',
                    title: 'Receiver Signature',
                    content: 'Name: _________________ | Signature: _________________ | Date: _________________',
                    position: 'after_totals',
                },
            ],
        },
    },
    {
        id: 'tpl_modern_dark',
        name: 'Modern Dark',
        type: 'tax_invoice',
        description: 'Contemporary dark-themed invoice for tech and creative businesses',
        settings: {
            paperSize: 'A4',
            orientation: 'portrait',
            fontSize: 'medium',
            fontFamily: 'Inter',
            primaryColor: '#1a1a2e',
            secondaryColor: '#16213e',
            showLogo: true,
            logoPosition: 'left',
            showWatermark: false,
            showQRCode: true,
            showBankDetails: true,
            showTermsAndConditions: true,
            showSignature: true,
            language: 'en',
            dateFormat: 'DD/MM/YYYY',
            currencyFormat: 'INR',
        },
        layout: {
            header: {
                showCompanyName: true,
                showCompanyAddress: true,
                showGSTIN: true,
                showPhone: true,
                showEmail: true,
                showWebsite: true,
                headerStyle: 'modern',
            },
            customerSection: {
                showBillTo: true,
                showShipTo: true,
                showCustomerGSTIN: true,
                showPlaceOfSupply: true,
                layout: 'side_by_side',
            },
            itemsTable: {
                columns: [
                    { key: 'sno', label: '#', width: 5, align: 'center', visible: true },
                    { key: 'description', label: 'Item & Description', width: 35, align: 'left', visible: true },
                    { key: 'hsn', label: 'HSN', width: 10, align: 'center', visible: true },
                    { key: 'qty', label: 'Qty', width: 8, align: 'center', visible: true },
                    { key: 'rate', label: 'Rate', width: 14, align: 'right', visible: true },
                    { key: 'tax', label: 'Tax', width: 8, align: 'center', visible: true },
                    { key: 'amount', label: 'Total', width: 15, align: 'right', visible: true },
                ],
                showSerialNumber: true,
                showHSNCode: true,
                showUnit: false,
                showTaxBreakup: true,
                showDiscount: false,
                alternateRowColors: false,
            },
            totalsSection: {
                showSubtotal: true,
                showDiscount: true,
                showTaxBreakup: true,
                showCGST: true,
                showSGST: true,
                showIGST: true,
                showCESS: false,
                showRoundOff: true,
                showAmountInWords: true,
                position: 'right',
            },
            footer: {
                showBankDetails: true,
                showTerms: true,
                showSignature: true,
                showDeclaration: false,
                showThankYouNote: true,
            },
        },
    },
    {
        id: 'tpl_hindi',
        name: 'हिंदी टैक्स इनवॉइस',
        type: 'tax_invoice',
        description: 'Hindi language tax invoice for local businesses',
        settings: {
            paperSize: 'A4',
            orientation: 'portrait',
            fontSize: 'medium',
            fontFamily: 'Noto Sans Devanagari',
            primaryColor: '#b45309',
            secondaryColor: '#d97706',
            showLogo: true,
            logoPosition: 'left',
            showWatermark: false,
            showQRCode: true,
            showBankDetails: true,
            showTermsAndConditions: true,
            showSignature: true,
            language: 'hi',
            dateFormat: 'DD/MM/YYYY',
            currencyFormat: 'INR',
        },
        layout: {
            header: {
                showCompanyName: true,
                showCompanyAddress: true,
                showGSTIN: true,
                showPhone: true,
                showEmail: true,
                showWebsite: false,
                headerStyle: 'classic',
            },
            customerSection: {
                showBillTo: true,
                showShipTo: true,
                showCustomerGSTIN: true,
                showPlaceOfSupply: true,
                layout: 'side_by_side',
            },
            itemsTable: {
                columns: [
                    { key: 'sno', label: 'क्र.सं.', width: 5, align: 'center', visible: true },
                    { key: 'description', label: 'विवरण', width: 30, align: 'left', visible: true },
                    { key: 'hsn', label: 'HSN कोड', width: 10, align: 'center', visible: true },
                    { key: 'qty', label: 'मात्रा', width: 10, align: 'right', visible: true },
                    { key: 'unit', label: 'इकाई', width: 7, align: 'center', visible: true },
                    { key: 'rate', label: 'दर', width: 13, align: 'right', visible: true },
                    { key: 'tax', label: 'GST %', width: 7, align: 'center', visible: true },
                    { key: 'amount', label: 'राशि', width: 13, align: 'right', visible: true },
                ],
                showSerialNumber: true,
                showHSNCode: true,
                showUnit: true,
                showTaxBreakup: true,
                showDiscount: false,
                alternateRowColors: true,
            },
            totalsSection: {
                showSubtotal: true,
                showDiscount: true,
                showTaxBreakup: true,
                showCGST: true,
                showSGST: true,
                showIGST: true,
                showCESS: false,
                showRoundOff: true,
                showAmountInWords: true,
                position: 'right',
            },
            footer: {
                showBankDetails: true,
                showTerms: true,
                showSignature: true,
                showDeclaration: true,
                showThankYouNote: true,
                customFooterText: 'हमारे साथ व्यापार करने के लिए धन्यवाद!',
            },
        },
    },
];

// Template helper functions
export const getTemplateById = (id: string): InvoiceTemplateConfig | undefined => {
    return INVOICE_TEMPLATES.find(t => t.id === id);
};

export const getTemplatesByType = (type: InvoiceTemplateType): InvoiceTemplateConfig[] => {
    return INVOICE_TEMPLATES.filter(t => t.type === type);
};

export const getDefaultTemplate = (type: InvoiceTemplateType): InvoiceTemplateConfig | undefined => {
    return INVOICE_TEMPLATES.find(t => t.type === type && t.isDefault) ||
        INVOICE_TEMPLATES.find(t => t.type === type);
};

// Export template configurations for customization
export const DEFAULT_TEMPLATE_SETTINGS: TemplateSettings = {
    paperSize: 'A4',
    orientation: 'portrait',
    fontSize: 'medium',
    fontFamily: 'Inter',
    primaryColor: '#1a365d',
    secondaryColor: '#2b6cb0',
    showLogo: true,
    logoPosition: 'left',
    showWatermark: false,
    showQRCode: true,
    showBankDetails: true,
    showTermsAndConditions: true,
    showSignature: true,
    language: 'en',
    dateFormat: 'DD/MM/YYYY',
    currencyFormat: 'INR',
};
