/**
 * Invoice design settings (stored in invoice_design_versions.settings, checked by
 * erp_clean_design_settings). A design only styles a bill and adds or hides OPTIONAL
 * parts; identity, title, number, date, buyer, quantities, rates, tax and totals are
 * always rendered.
 */
export type Paper = 'a4' | 'a5' | 'thermal80' | 'thermal58';
export type Language = 'en' | 'hi' | 'ml' | 'ta';

export interface DesignShow {
  hsn: boolean;
  discount: boolean;
  line_tax: boolean;
  amount_in_words: boolean;
  bank_details: boolean;
  upi: boolean;
  terms: boolean;
  notes: boolean;
  signature: boolean;
  customer_address: boolean;
  customer_gstin: boolean;
  balance: boolean;
  batch: boolean;
  logo: boolean;
  footer: boolean;
}

export interface DesignPayment {
  bank_name: string;
  account_name: string;
  account_number: string;
  ifsc: string;
  upi_id: string;
}

export interface DesignSettings {
  accent: string;
  language: Language;
  font_scale: 'small' | 'normal' | 'large';
  header_style: 'band' | 'plain';
  logo_position: 'left' | 'right';
  logo: string | null;
  terms_text: string;
  footer_text: string;
  show: DesignShow;
  payment: DesignPayment;
}

export const DEFAULT_DESIGN: DesignSettings = {
  accent: '#1F4E79',
  language: 'en',
  font_scale: 'normal',
  header_style: 'band',
  logo_position: 'left',
  logo: null,
  terms_text: '',
  footer_text: '',
  show: {
    hsn: true, discount: true, line_tax: true, amount_in_words: true, bank_details: true, upi: true, terms: true, notes: true,
    signature: true, customer_address: true, customer_gstin: true, balance: true, batch: false, logo: true, footer: true,
  },
  payment: { bank_name: '', account_name: '', account_number: '', ifsc: '', upi_id: '' },
};

/** Fill a stored (partial) settings object with defaults. Unknown keys are ignored. */
export function resolveDesign(stored: unknown): DesignSettings {
  const s = (stored && typeof stored === 'object' ? stored : {}) as Partial<DesignSettings> & Record<string, any>;
  const pick = <T,>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
  return {
    accent: typeof s.accent === 'string' && /^#[0-9A-Fa-f]{6}$/.test(s.accent) ? s.accent : DEFAULT_DESIGN.accent,
    language: pick(s.language, ['en', 'hi', 'ml', 'ta'] as const, 'en'),
    font_scale: pick(s.font_scale, ['small', 'normal', 'large'] as const, 'normal'),
    header_style: pick(s.header_style, ['band', 'plain'] as const, 'band'),
    logo_position: pick(s.logo_position, ['left', 'right'] as const, 'left'),
    logo: typeof s.logo === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(s.logo) ? s.logo : null,
    terms_text: typeof s.terms_text === 'string' ? s.terms_text : '',
    footer_text: typeof s.footer_text === 'string' ? s.footer_text : '',
    show: { ...DEFAULT_DESIGN.show, ...(s.show && typeof s.show === 'object' ? s.show : {}) },
    payment: { ...DEFAULT_DESIGN.payment, ...(s.payment && typeof s.payment === 'object' ? s.payment : {}) },
  };
}

export const PAPER_LABEL: Record<Paper, string> = {
  a4: 'A4', a5: 'A5', thermal80: 'Thermal 80 mm', thermal58: 'Thermal 58 mm',
};
export const isRoll = (p: Paper) => p === 'thermal80' || p === 'thermal58';
