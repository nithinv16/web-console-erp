/**
 * Printed labels per language. Statutory words (TAX INVOICE, GSTIN, HSN, CGST, SGST,
 * IGST) stay in English on every bill; the document title is shown in both.
 */
import type { Language } from './design';

export interface Labels {
  taxInvoice: string;
  billOfSupply: string;
  creditNote: string;
  invoiceNo: string;
  creditNoteNo: string;
  date: string;
  dueDate: string;
  placeOfSupply: string;
  billedTo: string;
  phone: string;
  item: string;
  qty: string;
  rate: string;
  discount: string;
  taxable: string;
  amount: string;
  total: string;
  paid: string;
  balance: string;
  amountInWords: string;
  bankDetails: string;
  accountName: string;
  accountNo: string;
  bank: string;
  terms: string;
  notes: string;
  signatory: string;
  walkIn: string;
  againstInvoice: string;
  batch: string;
  thankYou: string;
  roundOff: string;
  taxSummary: string;
  page: string;
  notRegistered: string;
  forSeller: (name: string) => string;
}

const EN: Labels = {
  taxInvoice: 'TAX INVOICE', billOfSupply: 'BILL OF SUPPLY', creditNote: 'CREDIT NOTE', invoiceNo: 'Invoice No',
  creditNoteNo: 'Credit Note No', date: 'Date', dueDate: 'Due date', placeOfSupply: 'Place of supply', billedTo: 'Billed to',
  phone: 'Phone', item: 'Item', qty: 'Qty', rate: 'Rate', discount: 'Disc', taxable: 'Taxable', amount: 'Amount', total: 'Total',
  paid: 'Paid', balance: 'Balance due', amountInWords: 'Amount in words', bankDetails: 'Bank details', accountName: 'Account name',
  accountNo: 'Account no', bank: 'Bank', terms: 'Terms & conditions', notes: 'Notes', signatory: 'Authorised signatory',
  walkIn: 'Cash / walk-in customer', againstInvoice: 'Against invoice', batch: 'Batch', thankYou: 'Thank you, please visit again',
  roundOff: 'Round off', taxSummary: 'Tax summary', page: 'Page',
  notRegistered: 'No GST charged: the supplier is not registered under GST.', forSeller: (n) => `For ${n}`,
};

const HI: Labels = {
  taxInvoice: 'कर बीजक', billOfSupply: 'आपूर्ति का बिल', creditNote: 'क्रेडिट नोट', invoiceNo: 'बीजक संख्या',
  creditNoteNo: 'क्रेडिट नोट संख्या', date: 'दिनांक', dueDate: 'देय तिथि', placeOfSupply: 'आपूर्ति का स्थान', billedTo: 'बिल प्राप्तकर्ता',
  phone: 'फ़ोन', item: 'वस्तु', qty: 'मात्रा', rate: 'दर', discount: 'छूट', taxable: 'कर योग्य मूल्य', amount: 'राशि', total: 'कुल',
  paid: 'भुगतान किया', balance: 'शेष राशि', amountInWords: 'राशि शब्दों में', bankDetails: 'बैंक विवरण', accountName: 'खाता नाम',
  accountNo: 'खाता संख्या', bank: 'बैंक', terms: 'नियम व शर्तें', notes: 'टिप्पणी', signatory: 'अधिकृत हस्ताक्षरकर्ता',
  walkIn: 'नकद ग्राहक', againstInvoice: 'मूल बीजक', batch: 'बैच', thankYou: 'धन्यवाद, फिर पधारें', roundOff: 'राउंड ऑफ',
  taxSummary: 'कर सारांश', page: 'पृष्ठ', notRegistered: 'जीएसटी नहीं लगाया गया: आपूर्तिकर्ता जीएसटी में पंजीकृत नहीं है।',
  forSeller: (n) => `${n} के लिए`,
};

const ML: Labels = {
  taxInvoice: 'നികുതി ഇൻവോയ്സ്', billOfSupply: 'ബിൽ ഓഫ് സപ്ലൈ', creditNote: 'ക്രെഡിറ്റ് നോട്ട്', invoiceNo: 'ഇൻവോയ്സ് നമ്പർ',
  creditNoteNo: 'ക്രെഡിറ്റ് നോട്ട് നമ്പർ', date: 'തീയതി', dueDate: 'അടയ്ക്കേണ്ട തീയതി', placeOfSupply: 'വിതരണ സ്ഥലം',
  billedTo: 'ബിൽ ചെയ്തത്', phone: 'ഫോൺ', item: 'ഇനം', qty: 'അളവ്', rate: 'നിരക്ക്', discount: 'കിഴിവ്', taxable: 'നികുതി വിധേയം',
  amount: 'തുക', total: 'ആകെ', paid: 'അടച്ചത്', balance: 'ബാക്കി', amountInWords: 'തുക അക്ഷരത്തിൽ', bankDetails: 'ബാങ്ക് വിവരങ്ങൾ',
  accountName: 'അക്കൗണ്ട് പേര്', accountNo: 'അക്കൗണ്ട് നമ്പർ', bank: 'ബാങ്ക്', terms: 'നിബന്ധനകൾ', notes: 'കുറിപ്പുകൾ',
  signatory: 'അംഗീകൃത ഒപ്പ്', walkIn: 'നേരിട്ടുള്ള ഉപഭോക്താവ്', againstInvoice: 'മൂല ഇൻവോയ്സ്', batch: 'ബാച്ച്',
  thankYou: 'നന്ദി, വീണ്ടും വരിക', roundOff: 'റൗണ്ട് ഓഫ്', taxSummary: 'നികുതി സംഗ്രഹം', page: 'പേജ്',
  notRegistered: 'ജിഎസ്ടി ഈടാക്കിയിട്ടില്ല: വിതരണക്കാരൻ ജിഎസ്ടി രജിസ്റ്റർ ചെയ്തിട്ടില്ല.', forSeller: (n) => `${n}-നു വേണ്ടി`,
};

const TA: Labels = {
  taxInvoice: 'வரி விலைப்பட்டியல்', billOfSupply: 'வழங்கல் பட்டியல்', creditNote: 'கடன் குறிப்பு', invoiceNo: 'விலைப்பட்டியல் எண்',
  creditNoteNo: 'கடன் குறிப்பு எண்', date: 'தேதி', dueDate: 'செலுத்த வேண்டிய தேதி', placeOfSupply: 'வழங்கல் இடம்', billedTo: 'பெறுநர்',
  phone: 'தொலைபேசி', item: 'பொருள்', qty: 'அளவு', rate: 'விலை', discount: 'தள்ளுபடி', taxable: 'வரிக்குட்பட்ட மதிப்பு', amount: 'தொகை',
  total: 'மொத்தம்', paid: 'செலுத்தியது', balance: 'நிலுவை', amountInWords: 'தொகை எழுத்தில்', bankDetails: 'வங்கி விவரங்கள்',
  accountName: 'கணக்கு பெயர்', accountNo: 'கணக்கு எண்', bank: 'வங்கி', terms: 'விதிமுறைகள்', notes: 'குறிப்புகள்',
  signatory: 'அங்கீகரிக்கப்பட்ட கையொப்பம்', walkIn: 'நேரடி வாடிக்கையாளர்', againstInvoice: 'அசல் விலைப்பட்டியல்', batch: 'தொகுதி',
  thankYou: 'நன்றி, மீண்டும் வருக', roundOff: 'முழுமையாக்கல்', taxSummary: 'வரி சுருக்கம்', page: 'பக்கம்',
  notRegistered: 'ஜிஎஸ்டி வசூலிக்கப்படவில்லை: வழங்குநர் ஜிஎஸ்டியில் பதிவு செய்யவில்லை.', forSeller: (n) => `${n} சார்பாக`,
};

const ALL: Record<Language, Labels> = { en: EN, hi: HI, ml: ML, ta: TA };

export function labelsFor(lang: Language): Labels {
  return ALL[lang] || EN;
}

export const LANGUAGE_LABEL: Record<Language, string> = { en: 'English', hi: 'हिन्दी (Hindi)', ml: 'മലയാളം (Malayalam)', ta: 'தமிழ் (Tamil)' };
