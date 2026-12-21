/**
 * Local Language Support Service
 * Hindi and regional languages for product names, categories, customer names
 * 
 * Requirements: 8.9
 */

import { createClient } from '@/lib/supabase';
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';

export type SupportedLanguage = 'en' | 'hi' | 'mr' | 'gu' | 'ta' | 'te' | 'bn';

export interface LocalizedText {
  en: string;
  hi?: string;
  mr?: string;
  gu?: string;
  ta?: string;
  te?: string;
  bn?: string;
}

export interface LocalizedProduct {
  id: string;
  name: LocalizedText;
  category?: LocalizedText;
  description?: LocalizedText;
}

export class LocalLanguageSupportService {
  private supabase = createClient();
  private currentLanguage: SupportedLanguage = 'en';

  /**
   * Set current language
   */
  setLanguage(language: SupportedLanguage): void {
    this.currentLanguage = language;
    if (typeof window !== 'undefined') {
      localStorage.setItem('pos_language', language);
    }
  }

  /**
   * Get current language
   */
  getLanguage(): SupportedLanguage {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('pos_language');
      if (saved) {
        return saved as SupportedLanguage;
      }
    }
    return this.currentLanguage;
  }

  /**
   * Get localized text
   */
  getLocalizedText(text: LocalizedText, language?: SupportedLanguage): string {
    const lang = language || this.getLanguage();
    return text[lang] || text.en || '';
  }

  /**
   * Save product localization
   */
  async saveProductLocalization(
    productId: string,
    localizedName: LocalizedText,
    localizedCategory?: LocalizedText
  ): Promise<boolean> {
    try {
      const { error } = await this.supabase
        .from('product_localizations')
        .upsert({
          product_id: productId,
          localized_name: localizedName,
          localized_category: localizedCategory,
          updated_at: new Date().toISOString()
        });

      return !error;
    } catch (error) {
      console.error('Error saving product localization:', error);
      return false;
    }
  }

  /**
   * Get product with localization
   */
  async getLocalizedProduct(productId: string): Promise<LocalizedProduct | null> {
    try {
      const { data: product, error: productError } = await this.supabase
        .from('products')
        .select('id, name, category')
        .eq('id', productId)
        .single();

      if (productError || !product) {
        return null;
      }

      const { data: localization } = await this.supabase
        .from('product_localizations')
        .select('localized_name, localized_category')
        .eq('product_id', productId)
        .single();

      return {
        id: product.id,
        name: localization?.localized_name || { en: product.name },
        category: localization?.localized_category || { en: product.category }
      };
    } catch (error) {
      console.error('Error getting localized product:', error);
      return null;
    }
  }

  /**
   * Search products in local language
   */
  async searchProductsInLanguage(query: string, language?: SupportedLanguage): Promise<any[]> {
    const lang = language || this.getLanguage();

    try {
      // Search in English first
      const safeQuery = sanitizePostgRestFilterValue(query);
      const { data: products, error } = await this.supabase
        .from('products')
        .select(`
          id,
          name,
          category,
          product_localizations (localized_name, localized_category)
        `)
        .or(`name.ilike.%${safeQuery}%,category.ilike.%${safeQuery}%`)
        .limit(20);

      if (error) {
        throw error;
      }

      // Filter and format results
      return (products || []).map(product => {
        const localizedName = product.product_localizations?.[0]?.localized_name;
        const localizedCategory = product.product_localizations?.[0]?.localized_category;

        return {
          id: product.id,
          name: localizedName?.[lang] || product.name,
          category: localizedCategory?.[lang] || product.category,
          originalName: product.name
        };
      });
    } catch (error) {
      console.error('Error searching products in language:', error);
      return [];
    }
  }

  /**
   * Get common POS phrases in local language
   */
  getPOSPhrases(language?: SupportedLanguage): Record<string, string> {
    const lang = language || this.getLanguage();

    const phrases: Record<SupportedLanguage, Record<string, string>> = {
      en: {
        welcome: 'Welcome',
        total: 'Total',
        cash: 'Cash',
        change: 'Change',
        thankyou: 'Thank You',
        receipt: 'Receipt',
        quantity: 'Quantity',
        price: 'Price',
        discount: 'Discount',
        tax: 'Tax'
      },
      hi: {
        welcome: 'स्वागत है',
        total: 'कुल',
        cash: 'नकद',
        change: 'बाकी',
        thankyou: 'धन्यवाद',
        receipt: 'रसीद',
        quantity: 'मात्रा',
        price: 'कीमत',
        discount: 'छूट',
        tax: 'कर'
      },
      mr: {
        welcome: 'स्वागत आहे',
        total: 'एकूण',
        cash: 'रोख',
        change: 'परत',
        thankyou: 'धन्यवाद',
        receipt: 'पावती',
        quantity: 'प्रमाण',
        price: 'किंमत',
        discount: 'सूट',
        tax: 'कर'
      },
      gu: {
        welcome: 'સ્વાગત છે',
        total: 'કુલ',
        cash: 'રોકડ',
        change: 'બાકી',
        thankyou: 'આભાર',
        receipt: 'રસીદ',
        quantity: 'જથ્થો',
        price: 'કિંમત',
        discount: 'છૂટ',
        tax: 'કર'
      },
      ta: {
        welcome: 'வரவேற்கிறோம்',
        total: 'மொத்தம்',
        cash: 'பணம்',
        change: 'மீதி',
        thankyou: 'நன்றி',
        receipt: 'ரசீது',
        quantity: 'அளவு',
        price: 'விலை',
        discount: 'தள்ளுபடி',
        tax: 'வரி'
      },
      te: {
        welcome: 'స్వాగతం',
        total: 'మొత్తం',
        cash: 'నగదు',
        change: 'మిగిలినది',
        thankyou: 'ధన్యవాదాలు',
        receipt: 'రసీదు',
        quantity: 'పరిమాణం',
        price: 'ధర',
        discount: 'తగ్గింపు',
        tax: 'పన్ను'
      },
      bn: {
        welcome: 'স্বাগতম',
        total: 'মোট',
        cash: 'নগদ',
        change: 'বাকি',
        thankyou: 'ধন্যবাদ',
        receipt: 'রসিদ',
        quantity: 'পরিমাণ',
        price: 'দাম',
        discount: 'ছাড়',
        tax: 'কর'
      }
    };

    return phrases[lang] || phrases.en;
  }

  /**
   * Format number in local format
   */
  formatNumber(number: number, language?: SupportedLanguage): string {
    const lang = language || this.getLanguage();

    // Indian numbering system (lakhs, crores)
    if (lang === 'hi' || lang === 'mr' || lang === 'gu') {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 2
      }).format(number);
    }

    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR'
    }).format(number);
  }
}

export const localLanguageSupportService = new LocalLanguageSupportService();
