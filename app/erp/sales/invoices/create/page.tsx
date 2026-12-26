// @ts-nocheck
'use client';

import React, { Suspense, useState, useEffect, useCallback } from 'react';
import {
    Box,
    Typography,
    Button,
    TextField,
    Grid,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Paper,
    IconButton,
    FormControl,
    InputLabel,
    Select,
    MenuItem,
    LinearProgress,
    InputAdornment,
    Autocomplete,
    Divider,
    Stepper,
    Step,
    StepLabel,
    Chip,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Drawer,
    Tooltip,
    Alert,
    List,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Switch,
    Checkbox,
    FormControlLabel,
} from '@mui/material';
import {
    Add,
    Delete,
    Save,
    Send,
    SmartToy,
    Close,
    Receipt,
    Person,
    CheckCircle,
    Preview,
    ContentCopy,
    Mic,
    MicOff,
    Download,
    LocalShipping,
} from '@mui/icons-material';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase';
import { toast } from 'react-hot-toast';
import BatchPicker from '@/components/erp/BatchPicker';
import { useSaleableLots } from '@/hooks/useSaleableLots';
import PageShell from '@/components/erp/PageShell';
import { amountInWords } from '@/lib/services/pdf/amount-in-words';
import { usePricesIncludeGst } from '@/hooks/usePricesIncludeGst';
import { useCustomerPrices } from '@/hooks/useCustomerPrices';
import { useCustomerSchemes, schemeErrorMessage } from '@/hooks/useCustomerSchemes';
import { rewardLines, schemeLineTags } from '@/lib/services/schemes/evaluate';
import SchemeOffersPanel from '@/components/erp/SchemeOffersPanel';
import CreditBlockDialog from '@/components/erp/CreditBlockDialog';
import { parseCreditError } from '@/lib/repositories/credit';
import { SOURCE_LABEL } from '@/lib/services/price-lists/resolve';
import { fetchAllRows } from '@/lib/utils/fetch-all';
import { localDate } from '@/lib/services/print-document';

// Types
interface Customer {
    id: string;
    name: string;
    gst_number?: string;
    address?: string;
    phone?: string;
    email?: string;
    payment_terms?: string;
    credit_limit?: number;
}

interface Product {
    id: string;
    name: string;
    sku?: string;
    hsn_code?: string;
    price: number;
    tax_rate: number;
    tax_inclusive: boolean;
    unit?: string;
    stock_available?: number;
}

interface InvoiceItem {
    id: string;
    product_id?: string;
    description: string;
    hsn_code: string;
    quantity: number;
    unit: string;
    unit_price: number;
    discount_percent: number;
    discount_amount: number;
    taxable_amount: number;
    tax_rate: number;
    cgst_amount: number;
    sgst_amount: number;
    igst_amount: number;
    total_amount: number;
    /** Price contains GST. Products: the product's setting; typed lines: the bill switch. */
    tax_inclusive?: boolean;
    /** The price was filled in (catalogue / price list): it follows customer and quantity until edited. */
    auto_price?: boolean;
    /** discount_percent was set by a trade offer (and is cleared when the offer stops applying). */
    scheme_discount?: boolean;
    /** Batch chosen for a product that tracks batches; empty = earliest expiry first. */
    batch_number?: string | null;
}

interface InvoiceData {
    invoice_type: 'sales' | 'purchase';
    customer_id?: string;
    customer_name: string;
    customer_gst: string;
    customer_address: string;
    customer_phone: string;
    customer_email: string;
    billing_address: string;
    shipping_address: string;
    same_as_billing: boolean;
    place_of_supply: string;
    invoice_date: string;
    due_date: string;
    payment_terms: string;
    reference_number?: string;
    items: InvoiceItem[];
    notes: string;
    terms_conditions: string;
    bank_details: string;
    subtotal: number;
    total_discount: number;
    cgst_total: number;
    sgst_total: number;
    igst_total: number;
    total_tax: number;
    round_off: number;
    grand_total: number;
    generate_einvoice: boolean;
    generate_ewaybill: boolean;
}

// Indian States for Place of Supply
const INDIAN_STATES = [
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
    'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
    'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
    'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
    'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
    'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
    'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Puducherry',
    'Chandigarh', 'Lakshadweep', 'Andaman and Nicobar Islands',
];

// Payment Terms
const PAYMENT_TERMS = [
    'Due on Receipt',
    'Net 7',
    'Net 15',
    'Net 30',
    'Net 45',
    'Net 60',
    'Net 90',
    '2/10 Net 30',
];

// Steps
const steps = ['Customer Details', 'Add Items', 'Review & Send'];

/** GST brackets offered on a line (all accepted by erp_create_invoice). */
const GST_BRACKETS = [0, 0.25, 3, 5, 12, 18, 28, 40];
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Line amounts, matching erp_create_invoice. With `inclusive` the price already contains
 * GST: the taxable value is taken out of it and GST is the remainder, so the line total
 * equals the price. Otherwise GST is added on top.
 */
function priceLine<T extends { quantity: number; unit_price: number; discount_percent: number; tax_rate: number }>(
    item: T,
    inclusive: boolean
): T & { discount_amount: number; taxable_amount: number; cgst_amount: number; sgst_amount: number; igst_amount: number; total_amount: number } {
    const gross = r2((Number(item.quantity) || 0) * (Number(item.unit_price) || 0));
    const discount = r2((gross * (Number(item.discount_percent) || 0)) / 100);
    const net = r2(gross - discount);
    const rate = Number(item.tax_rate) || 0;
    const taxable = inclusive && rate > 0 ? r2((net * 100) / (100 + rate)) : net;
    const tax = inclusive && rate > 0 ? r2(net - taxable) : r2((taxable * rate) / 100);
    const sgst = r2(tax / 2);
    return {
        ...item,
        discount_amount: discount,
        taxable_amount: taxable,
        cgst_amount: r2(tax - sgst),
        sgst_amount: sgst,
        igst_amount: 0,
        total_amount: r2(taxable + tax),
    };
}

function CreateInvoicePageContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const aiMode = searchParams?.get('ai') === 'true';
    const { user, loading: authLoading } = useAuth();
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [activeStep, setActiveStep] = useState(0);

    // Data
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

    // Invoice data
    const [invoice, setInvoice] = useState<InvoiceData>({
        invoice_type: 'sales',
        customer_name: '',
        customer_gst: '',
        customer_address: '',
        customer_phone: '',
        customer_email: '',
        billing_address: '',
        shipping_address: '',
        same_as_billing: true,
        place_of_supply: '',
        invoice_date: localDate(),
        due_date: localDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
        payment_terms: 'Net 30',
        items: [],
        notes: '',
        terms_conditions: 'Goods once sold will not be taken back. E.& O.E.',
        bank_details: '',
        subtotal: 0,
        total_discount: 0,
        cgst_total: 0,
        sgst_total: 0,
        igst_total: 0,
        total_tax: 0,
        round_off: 0,
        grand_total: 0,
        generate_einvoice: true,
        generate_ewaybill: false,
    });

    // AI Assistant
    const [aiDrawerOpen, setAiDrawerOpen] = useState(aiMode);
    const [aiSuggestions, setAiSuggestions] = useState<any[]>([]);
    const [voiceActive, setVoiceActive] = useState(false);
    const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
    const [previewDialogOpen, setPreviewDialogOpen] = useState(false);

    // Seller/Company Details
    const [sellerDetails, setSellerDetails] = useState<any>(null);

    const supabase = createClient();

    // Fetch customers and products
    const fetchData = useCallback(async () => {
        if (!user?.id) return;

        try {
            setLoading(true);

            // Get user's company_id
            const { data: profile } = await supabase.from('profiles').select('company_id').eq('id', user.id).single();
            const companyId = profile?.company_id || user.id;

            // Fetch customers from 'customers' table first (Preferred)
            const { data: customersData } = await supabase
                .from('customers')
                .select('*')
                .eq('company_id', companyId);

            if (customersData && customersData.length > 0) {
                setCustomers(customersData.map((c: any) => ({
                    id: c.id,
                    name: c.name,
                    email: c.email || '',
                    phone: c.phone || '',
                    gst_number: c.gst_number || '',
                    address: typeof c.address === 'object'
                        ? [c.address?.street, c.address?.city, c.address?.state].filter(Boolean).join(', ')
                        : (c.address || ''),
                    payment_terms: c.payment_terms
                })));
            } else {
                // Fallback: Fetch from orders -> profiles (Original Logic)
                const { data: ordersData } = await supabase
                    .from('orders')
                    .select('retailer_id')
                    .eq('seller_id', user.id);

                if (ordersData && ordersData.length > 0) {
                    const uniqueIds = ordersData.map((o: any) => o.retailer_id).filter(Boolean);
                    const customerIds = Array.from(new Set(uniqueIds));

                    if (customerIds.length > 0) {
                        const { data: profilesData } = await supabase
                            .from('profiles')
                            .select('id, phone_number, email, business_name, business_details')
                            .in('id', customerIds);

                        const mappedCustomers = ((profilesData || []) as any[]).map((p: any) => ({
                            id: p.id,
                            name: p.business_name || p.business_details?.shopName || p.business_details?.ownerName || 'Unknown',
                            phone: p.phone_number || '',
                            email: p.email || '',
                            gst_number: p.business_details?.gstin || '',
                            address: p.business_details?.address || ''
                        }));
                        setCustomers(mappedCustomers);
                    }
                }
            }

            // Fetch products
            // All of the seller's products (it used to load only the first 100).
            const productsData = await fetchAllRows(() => supabase
                .from('products')
                .select('*')
                .eq('seller_id', user.id)
                .order('name')
                .order('id'));

            setProducts((productsData || []).map((p: any) => ({
                id: p.id,
                name: p.name,
                sku: p.sku || p.barcode,
                hsn_code: p.hsn_code || '',
                price: p.price || p.unit_price || 0,
                // ?? not ||: a 0% GST product (salt, rice) must stay 0, not become 18.
                tax_rate: p.tax_rate ?? p.gst_percentage ?? 18,
                unit: p.unit || 'Nos',
                tax_inclusive: p.tax_inclusive !== false,
                stock_available: p.stock_available || 0,
            })));

        } catch (error) {
            console.warn('Error fetching data:', error);
        } finally {
            setLoading(false);
        }
    }, [user?.id, supabase]);

    // Fetch seller details for bank details and receipt
    const fetchCompanyDetails = useCallback(async () => {
        if (!user?.id) return;

        try {
            // 1. Fetch Seller Details
            const { data: sellerData } = await supabase
                .from('seller_details')
                .select('*')
                .eq('user_id', user.id)
                .single();

            // 2. Fetch Profile Details (Explicitly asking for phone_number)
            const { data: profileData } = await supabase
                .from('profiles')
                .select('email, phone_number, company_id')
                .eq('id', user.id)
                .single();

            // Determine optimal values
            let companyName = 'MY COMPANY NAME';
            let address = '';
            let phone = '';
            let email = '';
            let gstin = '';
            let bankDetails = '';
            let placeOfSupply = '';

            // Extract Phone from Profile (High Priority)
            const profilePhone = profileData?.phone_number || '';
            const profileEmail = profileData?.email || user.email || '';

            // Strategy 1: Use Seller Details
            if (sellerData) {
                // @ts-ignore
                const s = sellerData as any;
                companyName = s.business_name || s.company_name || 'MY COMPANY NAME';
                address = s.location_address || s.address || '';
                // Prefer profile phone, then seller phone, then fallback
                phone = profilePhone || s.phone_number || s.phone || '';
                email = profileEmail || '';
                gstin = s.gst_number || s.gstin || '';

                bankDetails = s.bank_name
                    ? `Bank: ${s.bank_name}\nA/C: ${s.bank_account_number || s.account_number}\nIFSC: ${s.ifsc_code || s.bank_ifsc}`
                    : '';

                placeOfSupply = s.state || s.location_state || (typeof s.address === 'object' ? s.address?.state : '') || 'Kerala';
            }
            // Strategy 2: Use Company Details via Profile
            else if (profileData?.company_id) {
                const { data: companyData } = await supabase.from('companies').select('*').eq('id', profileData.company_id).single();
                if (companyData) {
                    companyName = companyData.name;
                    address = companyData.address;
                    phone = profilePhone || companyData.phone || '';
                    email = profileEmail || companyData.email || '';
                    gstin = companyData.gst_number;
                    placeOfSupply = companyData.state || 'Kerala';
                }
            } else {
                // Strategy 3: Profile only fallback
                phone = profilePhone;
                email = profileEmail;
            }

            // Update State
            setSellerDetails({
                company_name: companyName,
                address: address,
                phone: phone, // This should now contain the profile phone number
                email: email,
                gstin: gstin,
            });

            setInvoice(prev => ({
                ...prev,
                bank_details: bankDetails,
                place_of_supply: placeOfSupply,
            }));

        } catch (error) {
            console.warn('Error fetching seller details:', error);
        }
    }, [user?.id, user?.email, supabase]);

    useEffect(() => {
        if (!authLoading && user?.id) {
            fetchData();
            fetchCompanyDetails();
        } else if (!authLoading && !user?.id) {
            setLoading(false);
        }
    }, [authLoading, user?.id, fetchData, fetchCompanyDetails]);

    useEffect(() => {
        if (selectedCustomer) {
            setInvoice(prev => ({
                ...prev,
                customer_id: selectedCustomer.id,
                customer_name: selectedCustomer.name,
                customer_gst: selectedCustomer.gst_number || '',
                customer_address: selectedCustomer.address || '',
                customer_phone: selectedCustomer.phone || '',
                customer_email: selectedCustomer.email || '',
                billing_address: selectedCustomer.address || '',
                shipping_address: prev.same_as_billing ? selectedCustomer.address || '' : prev.shipping_address,
                payment_terms: selectedCustomer.payment_terms || 'Net 30',
            }));
            setAiSuggestions([
                {
                    type: 'info',
                    title: 'Customer Selected',
                    description: `${selectedCustomer.name}'s details have been auto-filled. Their usual payment terms are ${selectedCustomer.payment_terms || 'Net 30'}.`,
                },
            ]);
        }
    }, [selectedCustomer]);

    // Prices are GST-inclusive by default: GST is taken out of the price and shown separately.
    const [pricesIncludeGst, setPricesIncludeGst] = usePricesIncludeGst(user?.id);

    useEffect(() => {
        calculateTotals();
    }, [invoice.items]);

    // Re-price every line when the seller switches between inclusive and exclusive prices.
    useEffect(() => {
        setInvoice(prev => ({ ...prev, items: prev.items.map(item => priceLine(item, item.tax_inclusive ?? pricesIncludeGst)) }));
    }, [pricesIncludeGst]);

    const calculateTotals = () => {
        const subtotal = invoice.items.reduce((sum, item) => sum + item.taxable_amount, 0);
        const totalDiscount = invoice.items.reduce((sum, item) => sum + item.discount_amount, 0);
        const cgstTotal = invoice.items.reduce((sum, item) => sum + item.cgst_amount, 0);
        const sgstTotal = invoice.items.reduce((sum, item) => sum + item.sgst_amount, 0);
        const igstTotal = invoice.items.reduce((sum, item) => sum + item.igst_amount, 0);
        const totalTax = cgstTotal + sgstTotal + igstTotal;
        const grandTotal = subtotal + totalTax;
        const roundOff = Math.round(grandTotal) - grandTotal;

        setInvoice(prev => ({
            ...prev,
            subtotal,
            total_discount: totalDiscount,
            cgst_total: cgstTotal,
            sgst_total: sgstTotal,
            igst_total: igstTotal,
            total_tax: totalTax,
            round_off: roundOff,
            grand_total: Math.round(grandTotal),
        }));
    };

    const addItem = () => {
        const newItem: InvoiceItem = {
            id: `item_${Date.now()}`,
            description: '',
            hsn_code: '',
            quantity: 1,
            unit: 'Nos',
            unit_price: 0,
            discount_percent: 0,
            discount_amount: 0,
            taxable_amount: 0,
            tax_rate: 18,
            cgst_amount: 0,
            sgst_amount: 0,
            igst_amount: 0,
            total_amount: 0,
        };
        setInvoice(prev => ({
            ...prev,
            items: [...prev.items, newItem],
        }));
    };

    const removeItem = (itemId: string) => {
        setInvoice(prev => ({
            ...prev,
            items: prev.items.filter(item => item.id !== itemId),
        }));
    };

    // Price lists: the selected customer's rates (no customer = lists for everyone).
    const rates = useCustomerPrices(user?.id || '', selectedCustomer?.id ?? null);
    const catalogue = (productId: string) => Number(products.find((p) => p.id === productId)?.price) || 0;
    const lineRate = (item: InvoiceItem, qty = item.quantity) =>
        rates.priceFor(item.product_id as string, Number(qty) || 1, catalogue(item.product_id as string));
    useEffect(() => {
        if (!rates.enabled) return;
        setInvoice(prev => {
            let changed = false;
            const items = prev.items.map(item => {
                if (!item.auto_price || !item.product_id) return item;
                const price = lineRate(item).price;
                if (price === item.unit_price) return item;
                changed = true;
                return priceLine({ ...item, unit_price: price }, item.tax_inclusive ?? pricesIncludeGst);
            });
            return changed ? { ...prev, items } : prev;
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rates.version, products.length]);
    // Trade offers. A line with a typed discount takes no offer.
    const [creditError, setCreditError] = useState<string | null>(null);
    const offers = useCustomerSchemes(user?.id || '', invoice.invoice_type === 'sales' ? (selectedCustomer?.id ?? null) : undefined);
    const productName = (productId: string) => products.find((p) => p.id === productId)?.name || 'Item';
    const schemeResult = React.useMemo(() => offers.evaluate(
        invoice.items
            .filter((i) => i.product_id && (!(Number(i.discount_percent) > 0) || i.scheme_discount))
            .map((i) => ({ key: i.id, product_id: i.product_id, quantity: Number(i.quantity) || 0, unit_price: Number(i.unit_price) || 0 })),
        catalogue),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [invoice.items, offers.evaluate, products]);
    const schemeTags = React.useMemo(() => schemeLineTags(schemeResult), [schemeResult]);
    const lotsByProduct = useSaleableLots(user?.id || '', invoice.items.map((i) => i.product_id));
    // Put each discount offer's percent on its lines (and take it off when it stops applying).
    useEffect(() => {
        setInvoice(prev => {
            let changed = false;
            const items = prev.items.map(item => {
                const pct = schemeTags.get(item.id)?.discount_percentage ?? null;
                if (pct != null && (item.scheme_discount || !(Number(item.discount_percent) > 0)) && Number(item.discount_percent) !== pct) {
                    changed = true;
                    return priceLine({ ...item, discount_percent: pct, scheme_discount: true }, item.tax_inclusive ?? pricesIncludeGst);
                }
                if (pct == null && item.scheme_discount) {
                    changed = true;
                    return priceLine({ ...item, discount_percent: 0, scheme_discount: false }, item.tax_inclusive ?? pricesIncludeGst);
                }
                return item;
            });
            return changed ? { ...prev, items } : prev;
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [schemeTags]);
    const updateItem = (itemId: string, field: keyof InvoiceItem, value: any) => {
        setInvoice(prev => ({
            ...prev,
            items: prev.items.map(item => {
                if (item.id !== itemId) return item;
                const next = { ...item, [field]: value };
                // A typed price stays; a filled-in one follows quantity slabs.
                if (field === 'unit_price') next.auto_price = false;
                // A typed discount replaces any offer on this line.
                if (field === 'discount_percent') next.scheme_discount = false;
                if (field === 'quantity' && next.auto_price && next.product_id) next.unit_price = lineRate(next, value).price;
                return priceLine(next, next.tax_inclusive ?? pricesIncludeGst);
            }),
        }));
    };

    const selectProductForItem = (itemId: string, product: Product | null) => {
        if (!product) return;
        setInvoice(prev => ({
            ...prev,
            items: prev.items.map(item => {
                if (item.id !== itemId) return item;
                const updatedItem = {
                    ...item,
                    product_id: product.id,
                    description: product.name,
                    hsn_code: product.hsn_code || '',
                    unit: product.unit || 'Nos',
                    unit_price: rates.priceFor(product.id, Number(item.quantity) || 1, Number(product.price) || 0).price,
                    auto_price: true,
                    tax_rate: product.tax_rate ?? 18,
                    tax_inclusive: product.tax_inclusive,
                    batch_number: null,
                };
                return priceLine(updatedItem, product.tax_inclusive);
            }),
        }));
        if (product.stock_available !== undefined && product.stock_available < 10) {
            setAiSuggestions(prev => [...prev, {
                type: 'warning',
                title: `Low Stock: ${product.name}`,
                description: `Only ${product.stock_available} units available.`,
            }]);
        }
    };

    const handleSave = async (status: 'draft' | 'sent' = 'draft') => {
        if (invoice.items.length === 0) {
            toast.error('Please add at least one item');
            return;
        }
        try {
            setSaving(true);
            const requestBody = {
                invoice_type: invoice.invoice_type,
                customer_id: invoice.customer_id,
                customer_name: invoice.customer_name,
                customer_gst: invoice.customer_gst,
                customer_address: invoice.customer_address,
                customer_phone: invoice.customer_phone,
                customer_email: invoice.customer_email,
                billing_address: invoice.billing_address,
                shipping_address: invoice.shipping_address,
                place_of_supply: invoice.place_of_supply,
                invoice_date: invoice.invoice_date,
                due_date: invoice.due_date,
                payment_terms: invoice.payment_terms,
                notes: invoice.notes,
                terms_conditions: invoice.terms_conditions,
                generate_einvoice: invoice.generate_einvoice,
                generate_ewaybill: invoice.generate_ewaybill,
                items: [...invoice.items.map(item => ({
                    product_id: item.product_id,
                    description: item.description,
                    hsn_code: item.hsn_code,
                    quantity: item.quantity,
                    unit: item.unit,
                    unit_price: item.unit_price,
                    discount_percent: item.discount_percent,
                    tax_rate: item.tax_rate,
                    // Per line, the same choice the preview used (and the POS makes).
                    tax_inclusive: item.tax_inclusive ?? pricesIncludeGst,
                    ...(schemeTags.get(item.id) ? { scheme_id: schemeTags.get(item.id)!.scheme_id, scheme_role: 'qualifying' } : {}),
                    ...(invoice.invoice_type === 'sales' && item.product_id && item.batch_number ? { batch_number: item.batch_number } : {}),
                })),
                // Free goods from offers: ₹0 lines that still leave stock.
                ...(invoice.invoice_type === 'sales' ? rewardLines(schemeResult, productName).map((r) => ({
                    product_id: r.product_id, description: r.description, quantity: r.quantity, unit_price: 0,
                    discount_percent: 0, scheme_id: r.scheme_id, scheme_role: r.scheme_role,
                })) : [])],
            };

            const response = await fetch('/api/erp/invoices', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestBody),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to create invoice');
            }

            const data = await response.json();
            toast.success(`Invoice ${data.invoice?.invoice_number || ''} ${status === 'sent' ? 'created and sent' : 'saved as draft'}`);
            router.push('/erp/sales/invoices');
        } catch (error) {
            console.error('Error saving invoice:', error);
            const message = error instanceof Error ? error.message : 'Failed to save invoice';
            const offerMessage = schemeErrorMessage(message);
            if (offerMessage) offers.refresh();
            if (parseCreditError(message)) setCreditError(message);
            else toast.error(offerMessage || message);
        } finally {
            setSaving(false);
        }
    };

    const handleVoiceCommand = () => {
        setVoiceActive(!voiceActive);
        if (!voiceActive) {
            toast.success('Voice mode activated. Say "Add item"');
        }
    };

    const handleAISuggestion = (suggestion: any) => {
        toast.success(`Processing: ${suggestion.title}`);
    };

    const handleNext = () => {
        if (activeStep === 0 && !invoice.customer_name) {
            toast.error('Please select or enter customer details');
            return;
        }
        if (activeStep === 1 && invoice.items.length === 0) {
            toast.error('Please add at least one item');
            return;
        }
        setActiveStep(prev => Math.min(prev + 1, 2));
    };

    const handleBack = () => {
        setActiveStep(prev => Math.max(prev - 1, 0));
    };

    // Print Handler
    const handlePrint = () => {
        window.print();
    };

    // Invoice Template Component (Internal)
    const InvoiceTemplate = () => (
        <Box
            id="invoice-print-area"
            sx={{
                bgcolor: 'white !important',
                color: 'black !important',
                minHeight: '297mm', // A4 height
                width: '100%',
                maxWidth: '210mm', // A4 width
                mx: 'auto',
                p: { xs: 2, md: 8 },
                boxSizing: 'border-box',
                position: 'relative',
                fontFamily: '"Times New Roman", Times, serif', // More formal look
                '@media print': {
                    p: 0,
                    margin: 0,
                    width: '100%',
                    minHeight: '100%',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    bgcolor: 'white !important',
                    color: 'black !important',
                    printColorAdjust: 'exact',
                    WebkitPrintColorAdjust: 'exact',
                }
            }}
        >
            {/* Header Section */}
            <Box sx={{ borderBottom: '3px double #000', pb: 2, mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Box>
                    <Typography variant="h4" fontWeight="900" sx={{ letterSpacing: 1, color: '#000 !important', textTransform: 'uppercase', mb: 1 }}>
                        {sellerDetails?.company_name || 'MY COMPANY NAME'}
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#000 !important', maxWidth: 300, fontSize: '0.9rem', lineHeight: 1.4 }}>
                        {typeof sellerDetails?.address === 'object'
                            ? [sellerDetails.address.street, sellerDetails.address.city, sellerDetails.address.state, sellerDetails.address.pincode].filter(Boolean).join(', ')
                            : (sellerDetails?.address || 'Company Address Line 1, City, State, ZIP')}
                    </Typography>
                    <Box sx={{ mt: 1 }}>
                        <Typography variant="body2" sx={{ color: '#000 !important' }}><strong>Phone:</strong> {sellerDetails?.phone || '+91 0000000000'}</Typography>
                        <Typography variant="body2" sx={{ color: '#000 !important' }}><strong>Email:</strong> {sellerDetails?.email || 'email@company.com'}</Typography>
                        <Typography variant="body2" sx={{ color: '#000 !important' }}><strong>GSTIN:</strong> {sellerDetails?.gstin || 'XXXXXXXXXXXXXXX'}</Typography>
                    </Box>
                </Box>
                <Box sx={{ textAlign: 'right' }}>
                    <Typography variant="h3" fontWeight="bold" sx={{ color: '#444 !important', opacity: 0.9 }}>
                        TAX INVOICE
                    </Typography>
                    <Box sx={{ mt: 2, border: '1px solid #000', p: 1, display: 'inline-block', textAlign: 'left', minWidth: 200 }}>
                        <Typography variant="body2" sx={{ color: '#000 !important' }}><strong>Invoice No:</strong> Assigned when saved (INV/&lt;FY&gt;/NNNNNN)</Typography>
                        <Typography variant="body2" sx={{ color: '#000 !important' }}><strong>Date:</strong> {invoice.invoice_date}</Typography>
                        <Typography variant="body2" sx={{ color: '#000 !important' }}><strong>Due Date:</strong> {invoice.due_date}</Typography>
                    </Box>
                </Box>
            </Box>

            {/* Client Details */}
            <Grid container spacing={4} sx={{ mb: 4 }}>
                <Grid item xs={6}>
                    <Box sx={{ border: '1px solid #000', height: '100%', p: 2 }}>
                        <Typography variant="h6" fontWeight="bold" sx={{ borderBottom: '1px solid #000', pb: 0.5, mb: 1.5, color: '#000 !important', textTransform: 'uppercase', fontSize: '1rem' }}>
                            Billed To
                        </Typography>
                        <Typography variant="subtitle1" fontWeight="bold" sx={{ color: '#000 !important' }}>{invoice.customer_name || 'Walking Customer'}</Typography>
                        <Typography variant="body2" sx={{ color: '#000 !important', whiteSpace: 'pre-line', mb: 1 }}>{invoice.billing_address || 'Address not provided'}</Typography>

                        {invoice.customer_gst && (
                            <Typography variant="body2" sx={{ color: '#000 !important' }}><strong>GSTIN:</strong> {invoice.customer_gst}</Typography>
                        )}
                        {invoice.customer_phone && (
                            <Typography variant="body2" sx={{ color: '#000 !important' }}><strong>Phone:</strong> {invoice.customer_phone}</Typography>
                        )}
                    </Box>
                </Grid>
                <Grid item xs={6}>
                    <Box sx={{ border: '1px solid #000', height: '100%', p: 2 }}>
                        <Typography variant="h6" fontWeight="bold" sx={{ borderBottom: '1px solid #000', pb: 0.5, mb: 1.5, color: '#000 !important', textTransform: 'uppercase', fontSize: '1rem' }}>
                            Shipped To
                        </Typography>
                        <Typography variant="body2" sx={{ color: '#000 !important', whiteSpace: 'pre-line', mb: 2 }}>
                            {invoice.same_as_billing ? (invoice.billing_address || 'Same as billing address') : invoice.shipping_address}
                        </Typography>
                        <Typography variant="body2" sx={{ color: '#000 !important' }}><strong>Place of Supply:</strong> {invoice.place_of_supply}</Typography>
                        <Typography variant="body2" sx={{ color: '#000 !important' }}><strong>Payment Terms:</strong> {invoice.payment_terms}</Typography>
                    </Box>
                </Grid>
            </Grid>

            {/* Item Table */}
            <TableContainer sx={{ mb: 4, border: '1px solid #000' }}>
                <Table size="small">
                    <TableHead>
                        <TableRow sx={{ bgcolor: '#eee', '& th': { fontWeight: 'bold !important', color: '#000 !important', borderBottom: '1px solid #000 !important', borderRight: '1px solid #ccc', fontSize: '0.9rem' } }}>
                            <TableCell align="center" width="5%">#</TableCell>
                            <TableCell>Item Name & Description</TableCell>
                            <TableCell align="center" width="10%">HSN/SAC</TableCell>
                            <TableCell align="center" width="10%">Qty</TableCell>
                            <TableCell align="right" width="10%">Rate</TableCell>
                            <TableCell align="right" width="8%">Disc</TableCell>
                            <TableCell align="right" width="8%">GST%</TableCell>
                            <TableCell align="right" width="15%">Amount</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {invoice.items.map((item, index) => (
                            <TableRow key={item.id} sx={{ '& td': { color: '#000 !important', borderBottom: '1px solid #ddd', borderRight: '1px solid #eee', fontSize: '0.9rem', py: 1 } }}>
                                <TableCell align="center">{index + 1}</TableCell>
                                <TableCell>
                                    <Typography variant="body2" fontWeight="bold" sx={{ color: '#000 !important' }}>{item.description}</Typography>
                                </TableCell>
                                <TableCell align="center">{item.hsn_code}</TableCell>
                                <TableCell align="center">{item.quantity} {item.unit}</TableCell>
                                <TableCell align="right">{item.unit_price.toFixed(2)}</TableCell>
                                <TableCell align="right">{item.discount_amount > 0 ? item.discount_amount.toFixed(2) : '-'}</TableCell>
                                <TableCell align="right">{item.tax_rate}%</TableCell>
                                <TableCell align="right" fontWeight="bold">{(item.taxable_amount).toFixed(2)}</TableCell>
                            </TableRow>
                        ))}
                        {/* Empty rows filler */}
                        {invoice.items.length < 5 && Array.from({ length: 5 - invoice.items.length }).map((_, i) => (
                            <TableRow key={`empty-${i}`} sx={{ height: 35, '& td': { borderRight: '1px solid #eee' } }}>
                                <TableCell colSpan={8} sx={{ borderBottom: '1px solid #eee' }}></TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Totals Section */}
            <Grid container spacing={2}>
                <Grid item xs={7}>
                    <Box sx={{ p: 0, pr: 2 }}>
                        <Typography variant="subtitle2" fontWeight="bold" sx={{ color: '#000 !important', textDecoration: 'underline', mb: 1 }}>Amount in Words:</Typography>
                        <Typography variant="body2" sx={{ color: '#333 !important', fontStyle: 'italic', mb: 3 }}>
                            {amountInWords(invoice.grand_total)}
                        </Typography>

                        <Box sx={{ border: '1px solid #ccc', p: 1.5, borderRadius: 1, bgcolor: '#f9f9f9' }}>
                            <Typography variant="subtitle2" fontWeight="bold" sx={{ color: '#000 !important' }}>Bank Details:</Typography>
                            <Typography variant="body2" sx={{ color: '#000 !important', whiteSpace: 'pre-line', mt: 0.5 }}>
                                {invoice.bank_details || 'Contact admin for bank details'}
                            </Typography>
                        </Box>

                        <Typography variant="subtitle2" fontWeight="bold" sx={{ color: '#000 !important', mt: 2 }}>Terms & Conditions:</Typography>
                        <Typography variant="caption" sx={{ color: '#444 !important', whiteSpace: 'pre-line' }}>
                            {invoice.terms_conditions}
                        </Typography>
                    </Box>
                </Grid>
                <Grid item xs={5}>
                    <Box sx={{ border: '1px solid #000' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', p: 1, borderBottom: '1px solid #ddd' }}>
                            <Typography variant="body2" sx={{ color: '#000 !important' }}>Taxable Amount:</Typography>
                            <Typography variant="body2" fontWeight="bold" sx={{ color: '#000 !important' }}>{invoice.subtotal.toFixed(2)}</Typography>
                        </Box>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', p: 1, borderBottom: '1px solid #ddd' }}>
                            <Typography variant="body2" sx={{ color: '#000 !important' }}>Total Tax (GST):</Typography>
                            <Typography variant="body2" sx={{ color: '#000 !important' }}>{invoice.total_tax.toFixed(2)}</Typography>
                        </Box>
                        {invoice.total_discount > 0 && (
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', p: 1, borderBottom: '1px solid #ddd' }}>
                                <Typography variant="body2" sx={{ color: '#000 !important' }}>Discount:</Typography>
                                <Typography variant="body2" sx={{ color: 'red !important' }}>-{invoice.total_discount.toFixed(2)}</Typography>
                            </Box>
                        )}
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', p: 1, borderBottom: '1px solid #ddd' }}>
                            <Typography variant="body2" sx={{ color: '#000 !important' }}>Round Off:</Typography>
                            <Typography variant="body2" sx={{ color: '#000 !important' }}>{invoice.round_off.toFixed(2)}</Typography>
                        </Box>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', p: 1.5, bgcolor: '#000', color: 'white' }}>
                            <Typography variant="subtitle1" fontWeight="bold" sx={{ color: 'white !important' }}>Grand Total:</Typography>
                            <Typography variant="subtitle1" fontWeight="bold" sx={{ color: 'white !important' }}>₹ {invoice.grand_total.toFixed(2)}</Typography>
                        </Box>
                    </Box>
                </Grid>
            </Grid>

            {/* Footer Signatures */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 8, pt: 4 }}>
                <Box sx={{ textAlign: 'center', width: 200 }}>
                    <Box sx={{ borderBottom: '1px solid #000', mb: 1 }}></Box>
                    <Typography variant="caption" sx={{ color: '#000 !important' }}>Customer Signature</Typography>
                </Box>
                <Box sx={{ textAlign: 'center', width: 200 }}>
                    <Typography variant="caption" fontWeight="bold" display="block" sx={{ mb: 4, color: '#000 !important' }}>
                        For {sellerDetails?.company_name || 'Company Name'}
                    </Typography>
                    <Box sx={{ borderBottom: '1px solid #000', mb: 1 }}></Box>
                    <Typography variant="caption" sx={{ color: '#000 !important' }}>Authorized Signatory</Typography>
                </Box>
            </Box>
            <Box sx={{ textAlign: 'center', mt: 4 }}>
                <Typography variant="caption" color="text.secondary">This is a computer generated invoice.</Typography>
            </Box>
        </Box>
    );

    if (authLoading || loading) {
        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
                <LinearProgress sx={{ width: 300, mb: 2 }} />
                <Typography color="text.secondary">Loading...</Typography>
            </Box>
        );
    }

    return (
        <PageShell
            title="Create Invoice (v2)"
            subtitle={aiMode ? 'AI-Assisted Invoice Creation' : 'Manual Invoice Creation'}
            actions={
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <Tooltip title={voiceActive ? 'Disable Voice' : 'Enable Voice'}>
                        <IconButton
                            onClick={handleVoiceCommand}
                            sx={{
                                color: voiceActive ? 'var(--accent-primary)' : 'var(--accent-secondary)',
                                bgcolor: voiceActive ? 'rgba(255, 125, 0, 0.1)' : 'transparent',
                                border: '1px solid',
                                borderColor: voiceActive ? 'var(--accent-primary)' : 'var(--obsidian-border)'
                            }}
                        >
                            {voiceActive ? <Mic /> : <MicOff />}
                        </IconButton>
                    </Tooltip>
                    <Button
                        variant="outlined"
                        onClick={() => setAiDrawerOpen(true)}
                        startIcon={<SmartToy />}
                        sx={{ borderColor: 'var(--obsidian-border)', color: 'var(--accent-secondary)' }}
                        size={typeof window !== 'undefined' && window.innerWidth < 600 ? 'small' : 'medium'}
                    >
                        AI Help
                    </Button>
                </Box>
            }
        >
            <style jsx global>{`
                @media print {
                    @page { size: A4; margin: 0; }
                    body { visibility: hidden; }
                    #invoice-print-area {
                        visibility: visible;
                        position: absolute;
                        left: 0;
                        top: 0;
                        width: 210mm;
                        height: 297mm;
                    }
                }
            `}</style>
            <CreditBlockDialog message={creditError} sellerId={user?.id || ''} customerId={selectedCustomer?.id} onClose={() => setCreditError(null)} />
            <Stepper
                activeStep={activeStep}
                sx={{
                    mb: { xs: 2, md: 4 },
                    '& .MuiStepLabel-label': {
                        fontSize: { xs: '0.75rem', sm: '0.875rem' },
                        color: 'var(--accent-secondary) !important'
                    },
                    '& .MuiStepLabel-label.Mui-active': {
                        color: 'var(--accent-primary) !important',
                        fontWeight: 600
                    },
                    '& .MuiStepLabel-label.Mui-completed': {
                        color: 'var(--status-success-text) !important'
                    },
                    '& .MuiStepIcon-root': {
                        color: 'var(--obsidian-border)',
                        '&.Mui-active': { color: 'var(--accent-primary)' },
                        '&.Mui-completed': { color: 'var(--status-success-text)' }
                    }
                }}
                alternativeLabel={typeof window !== 'undefined' && window.innerWidth < 600}
            >
                {steps.map((label) => (
                    <Step key={label}>
                        <StepLabel>{label}</StepLabel>
                    </Step>
                ))}
            </Stepper>

            {/* Step 1: Customer Details */}
            {activeStep === 0 && (
                <Grid container spacing={3}>
                    <Grid item xs={12} md={6}>
                        <Box className="erp-panel" sx={{ p: 3 }}>
                            <Typography variant="h6" className="erp-header-title" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Person sx={{ color: 'var(--accent-primary)' }} />
                                Customer Information
                            </Typography>
                            <Box sx={{ mt: 2 }}>
                                <Autocomplete
                                    options={customers}
                                    getOptionLabel={(option) => option.name}
                                    value={selectedCustomer}
                                    onChange={(_, value) => setSelectedCustomer(value)}
                                    isOptionEqualToValue={(option, value) => option.id === value.id}
                                    renderOption={(props, option) => {
                                        const { key, ...otherProps } = props;
                                        return (
                                            <li key={typeof option === 'string' ? option : option.id} {...otherProps} style={{ backgroundColor: 'var(--obsidian-surface)', color: 'var(--accent-primary)' }}>
                                                {typeof option === 'string' ? option : option.name}
                                            </li>
                                        );
                                    }}
                                    renderInput={(params) => (
                                        <TextField {...params} label="Select Customer" fullWidth />
                                    )}
                                    sx={{
                                        mb: 2,
                                        '& .MuiAutocomplete-paper': { bgcolor: 'var(--obsidian-surface)', color: 'var(--accent-primary)', border: '1px solid var(--obsidian-border)' }
                                    }}
                                />
                                <Divider sx={{ my: 2, borderColor: 'var(--obsidian-border)' }}>
                                    <Chip label="OR" size="small" sx={{ bgcolor: 'var(--obsidian-surface-hover)', color: 'var(--accent-secondary)', border: '1px solid var(--obsidian-border)' }} />
                                </Divider>
                                <Grid container spacing={2}>
                                    <Grid item xs={12}>
                                        <TextField fullWidth label="Customer Name" value={invoice.customer_name} onChange={(e) => setInvoice(prev => ({ ...prev, customer_name: e.target.value }))} />
                                    </Grid>
                                    <Grid item xs={12}>
                                        <TextField fullWidth label="GSTIN" value={invoice.customer_gst} onChange={(e) => setInvoice(prev => ({ ...prev, customer_gst: e.target.value }))} placeholder="22AAAAA0000A1Z5" />
                                    </Grid>
                                    <Grid item xs={12} sm={6}>
                                        <TextField fullWidth label="Phone" value={invoice.customer_phone} onChange={(e) => setInvoice(prev => ({ ...prev, customer_phone: e.target.value }))} />
                                    </Grid>
                                    <Grid item xs={12} sm={6}>
                                        <TextField fullWidth label="Email" value={invoice.customer_email} onChange={(e) => setInvoice(prev => ({ ...prev, customer_email: e.target.value }))} />
                                    </Grid>
                                </Grid>
                            </Box>
                        </Box>
                    </Grid>
                    <Grid item xs={12} md={6}>
                        <Box className="erp-panel" sx={{ p: 3 }}>
                            <Typography variant="h6" className="erp-header-title" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <LocalShipping sx={{ color: 'var(--accent-primary)' }} />
                                Address & Shipping
                            </Typography>
                            <Box sx={{ mt: 2 }}>
                                <TextField fullWidth multiline rows={3} label="Billing Address" value={invoice.billing_address} onChange={(e) => setInvoice(prev => ({ ...prev, billing_address: e.target.value, shipping_address: prev.same_as_billing ? e.target.value : prev.shipping_address }))} sx={{ mb: 2 }} />
                                <FormControlLabel
                                    control={
                                        <Switch
                                            checked={invoice.same_as_billing}
                                            onChange={(e) => setInvoice(prev => ({ ...prev, same_as_billing: e.target.checked, shipping_address: e.target.checked ? prev.billing_address : prev.shipping_address }))}
                                            sx={{ '& .MuiSwitch-switchBase.Mui-checked': { color: 'var(--accent-primary)' }, '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': { backgroundColor: 'var(--accent-primary)' } }}
                                        />
                                    }
                                    label={<Typography sx={{ color: 'var(--accent-primary)' }}>Shipping same as billing</Typography>}
                                    sx={{ mb: 2 }}
                                />
                                {!invoice.same_as_billing && (
                                    <TextField fullWidth multiline rows={3} label="Shipping Address" value={invoice.shipping_address} onChange={(e) => setInvoice(prev => ({ ...prev, shipping_address: e.target.value }))} sx={{ mb: 2 }} />
                                )}
                                <FormControl fullWidth>
                                    <InputLabel>Place of Supply</InputLabel>
                                    <Select value={invoice.place_of_supply} label="Place of Supply" onChange={(e) => setInvoice(prev => ({ ...prev, place_of_supply: e.target.value }))}>
                                        {INDIAN_STATES.map(state => (<MenuItem key={state} value={state}>{state}</MenuItem>))}
                                    </Select>
                                </FormControl>
                            </Box>
                        </Box>

                        <Box className="erp-panel" sx={{ p: 3, mt: 3 }}>
                            <Typography variant="h6" className="erp-header-title" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Receipt sx={{ color: 'var(--accent-primary)' }} />
                                Invoice Details
                            </Typography>
                            <Grid container spacing={2} sx={{ mt: 1 }}>
                                <Grid item xs={12} sm={6}>
                                    <TextField fullWidth type="date" label="Invoice Date" InputLabelProps={{ shrink: true }} value={invoice.invoice_date} onChange={(e) => setInvoice(prev => ({ ...prev, invoice_date: e.target.value }))} />
                                </Grid>
                                <Grid item xs={12} sm={6}>
                                    <TextField fullWidth type="date" label="Due Date" InputLabelProps={{ shrink: true }} value={invoice.due_date} onChange={(e) => setInvoice(prev => ({ ...prev, due_date: e.target.value }))} />
                                </Grid>
                                <Grid item xs={12}>
                                    <FormControl fullWidth>
                                        <InputLabel>Payment Terms</InputLabel>
                                        <Select value={invoice.payment_terms} label="Payment Terms" onChange={(e) => setInvoice(prev => ({ ...prev, payment_terms: e.target.value }))}>
                                            {PAYMENT_TERMS.map(term => (<MenuItem key={term} value={term}>{term}</MenuItem>))}
                                        </Select>
                                    </FormControl>
                                </Grid>
                            </Grid>
                        </Box>
                    </Grid>
                </Grid>
            )}

            {/* Step 2: Add Items */}
            {activeStep === 1 && (
                <Box className="erp-panel" sx={{ p: 0, overflow: 'hidden' }}>
                    <Box sx={{ p: 3, borderBottom: '1px solid var(--obsidian-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Typography variant="h6" className="erp-header-title" sx={{ mb: 0 }}>
                            Invoice Items
                        </Typography>
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                            <FormControlLabel
                                control={<Switch checked={pricesIncludeGst} onChange={(e) => setPricesIncludeGst(e.target.checked)} />}
                                label={pricesIncludeGst ? 'Typed lines: prices include GST' : 'Typed lines: GST added on top'}
                            />
                            <Button variant="contained" startIcon={<Add />} onClick={addItem} className="erp-btn-primary">
                                Add Line Item
                            </Button>
                        </Box>
                    </Box>
                    <TableContainer>
                        <Table sx={{ minWidth: 800 }}>
                            <TableHead>
                                <TableRow>
                                    <TableCell width="30%">Description</TableCell>
                                    <TableCell width="10%">HSN/SAC</TableCell>
                                    <TableCell width="10%" align="right">Qty</TableCell>
                                    <TableCell width="12%" align="right">Price</TableCell>
                                    <TableCell width="8%" align="right">Disc %</TableCell>
                                    <TableCell width="9%" align="right">GST bracket</TableCell>
                                    <TableCell width="10%" align="right">Taxable</TableCell>
                                    <TableCell width="8%" align="right">GST</TableCell>
                                    <TableCell width="10%" align="right">Total</TableCell>
                                    <TableCell width="5%"></TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {invoice.items.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={10} align="center" sx={{ py: 8 }}>
                                            <Typography color="text.secondary">No items added. Click &quot;Add Line Item&quot; or &quot;Select Product&quot; to start.</Typography>
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    invoice.items.map((item) => (
                                        <TableRow key={item.id} hover>
                                            <TableCell>
                                                <Autocomplete
                                                    freeSolo
                                                    options={products}
                                                    getOptionLabel={(option) => typeof option === 'string' ? option : option.name}
                                                    value={products.find(p => p.id === item.product_id) || null}
                                                    onChange={(_, newValue) => newValue && typeof newValue !== 'string' && selectProductForItem(item.id, newValue)}
                                                    inputValue={item.description}
                                                    onInputChange={(_, newInputValue) => updateItem(item.id, 'description', newInputValue)}
                                                    renderOption={(props, option) => {
                                                        const { key, ...otherProps } = props;
                                                        return (
                                                            <li key={typeof option === 'string' ? option : option.id} {...otherProps} style={{ backgroundColor: 'var(--obsidian-surface)', color: 'var(--accent-primary)' }}>
                                                                {typeof option === 'string' ? option : option.name}
                                                            </li>
                                                        );
                                                    }}
                                                    renderInput={(params) => <TextField {...params} placeholder="Item Name" variant="standard" fullWidth InputProps={{ ...params.InputProps, disableUnderline: true }} />}
                                                />
                                                {item.product_id && invoice.invoice_type === 'sales' && (
                                                    <BatchPicker lots={lotsByProduct[item.product_id]} value={item.batch_number} quantity={Number(item.quantity) || 0}
                                                        onChange={(b) => setInvoice((prev) => ({ ...prev, items: prev.items.map((x) => (x.id === item.id ? { ...x, batch_number: b } : x)) }))} />
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <TextField value={item.hsn_code} onChange={(e) => updateItem(item.id, 'hsn_code', e.target.value)} variant="standard" fullWidth InputProps={{ disableUnderline: true }} />
                                            </TableCell>
                                            <TableCell align="right">
                                                <TextField type="number" value={item.quantity} onChange={(e) => updateItem(item.id, 'quantity', Number(e.target.value))} variant="standard" fullWidth inputProps={{ style: { textAlign: 'right' } }} InputProps={{ disableUnderline: true }} />
                                            </TableCell>
                                            <TableCell align="right">
                                                <TextField type="number" value={item.unit_price} onChange={(e) => updateItem(item.id, 'unit_price', Number(e.target.value))} variant="standard" fullWidth inputProps={{ style: { textAlign: 'right' } }} InputProps={{ disableUnderline: true }} />
                                                {item.auto_price && item.product_id && (() => {
                                                    const r = lineRate(item);
                                                    if (r.source === 'catalogue' && !r.nextSlab) return null;
                                                    return (
                                                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'right', lineHeight: 1.3 }}>
                                                            {r.source !== 'catalogue' ? SOURCE_LABEL[r.source] : ''}
                                                            {r.nextSlab ? `${r.source !== 'catalogue' ? ' · ' : ''}₹${r.nextSlab.price} from ${r.nextSlab.minQuantity}` : ''}
                                                        </Typography>
                                                    );
                                                })()}
                                                <FormControlLabel
                                                    sx={{ display: 'flex', justifyContent: 'flex-end', mr: 0, '& .MuiFormControlLabel-label': { fontSize: 12 } }}
                                                    control={<Checkbox size="small" checked={item.tax_inclusive ?? pricesIncludeGst} onChange={(e) => updateItem(item.id, 'tax_inclusive', e.target.checked)} />}
                                                    label="incl. GST"
                                                />
                                            </TableCell>
                                            <TableCell align="right">
                                                <TextField type="number" value={item.discount_percent} onChange={(e) => updateItem(item.id, 'discount_percent', Number(e.target.value))} variant="standard" fullWidth inputProps={{ style: { textAlign: 'right' } }} InputProps={{ disableUnderline: true }} />
                                            </TableCell>
                                            <TableCell align="right">
                                                <Select value={item.tax_rate} onChange={(e) => updateItem(item.id, 'tax_rate', Number(e.target.value))} variant="standard" disableUnderline fullWidth sx={{ textAlign: 'right' }}>
                                                    {GST_BRACKETS.map(rate => <MenuItem key={rate} value={rate}>{rate}%</MenuItem>)}
                                                </Select>
                                            </TableCell>
                                            <TableCell align="right">₹{item.taxable_amount.toFixed(2)}</TableCell>
                                            <TableCell align="right">₹{(item.cgst_amount + item.sgst_amount + item.igst_amount).toFixed(2)}</TableCell>
                                            <TableCell align="right">
                                                <Typography fontWeight="medium">₹{item.total_amount.toFixed(2)}</Typography>
                                            </TableCell>
                                            <TableCell>
                                                <IconButton size="small" onClick={() => removeItem(item.id)} sx={{ color: 'var(--status-error-text)' }}>
                                                    <Delete fontSize="small" />
                                                </IconButton>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                    {invoice.invoice_type === 'sales' && (
                        <Box sx={{ px: 3 }}>
                            <SchemeOffersPanel result={schemeResult} declined={offers.declinedList} onToggle={offers.toggle} productName={productName} />
                        </Box>
                    )}
                    <Box sx={{ p: 3, borderTop: '1px solid var(--obsidian-border)', bgcolor: 'var(--obsidian-surface)' }}>
                        <Grid container justifyContent="flex-end">
                            <Grid item xs={12} md={5} lg={4}>
                                <Table size="small">
                                    <TableBody>
                                        <TableRow>
                                            <TableCell sx={{ color: 'var(--accent-secondary)', borderBottom: 'none' }}>Taxable value</TableCell>
                                            <TableCell align="right" sx={{ borderBottom: 'none', fontWeight: 600 }}>₹{invoice.subtotal.toFixed(2)}</TableCell>
                                        </TableRow>
                                        <TableRow>
                                            <TableCell sx={{ color: 'var(--accent-secondary)', borderBottom: 'none' }}>Total Tax</TableCell>
                                            <TableCell align="right" sx={{ borderBottom: 'none' }}>₹{invoice.total_tax.toFixed(2)}</TableCell>
                                        </TableRow>
                                        <TableRow>
                                            <TableCell sx={{ color: 'var(--accent-secondary)', borderBottom: 'none' }}>Discount</TableCell>
                                            <TableCell align="right" sx={{ color: 'var(--status-success-text)', borderBottom: 'none' }}>-₹{invoice.total_discount.toFixed(2)}</TableCell>
                                        </TableRow>
                                        <TableRow>
                                            <TableCell sx={{ borderBottom: 'none' }}><Typography variant="h6" sx={{ color: 'var(--accent-primary)' }}>Grand Total</Typography></TableCell>
                                            <TableCell align="right" sx={{ borderBottom: 'none' }}><Typography variant="h6" sx={{ color: 'var(--accent-primary)' }}>₹{invoice.grand_total.toFixed(2)}</Typography></TableCell>
                                        </TableRow>
                                    </TableBody>
                                </Table>
                            </Grid>
                        </Grid>
                    </Box>
                </Box>
            )}

            {/* Step 3: Review & Send */}
            {activeStep === 2 && (
                <Grid container spacing={3}>
                    <Grid item xs={12} md={8}>
                        <Box className="erp-panel" sx={{ p: 4, bgcolor: 'white', color: 'black' }}>
                            <InvoiceTemplate />
                        </Box>
                    </Grid>
                    <Grid item xs={12} md={4}>
                        <Box className="erp-panel" sx={{ p: 3 }}>
                            <Typography variant="h6" className="erp-header-title" gutterBottom>Actions</Typography>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                <Button variant="contained" startIcon={<Save />} onClick={() => handleSave('draft')} fullWidth className="erp-btn-primary">Save as Draft</Button>
                                <Button variant="outlined" startIcon={<Send />} onClick={() => handleSave('sent')} fullWidth sx={{ borderColor: 'var(--obsidian-border)', color: 'var(--accent-secondary)' }}>Save & Send</Button>
                                <Button variant="outlined" startIcon={<Download />} onClick={handlePrint} fullWidth sx={{ borderColor: 'var(--obsidian-border)', color: 'var(--accent-secondary)' }}>Print / Download PDF</Button>
                            </Box>
                            <Divider sx={{ my: 3, borderColor: 'var(--obsidian-border)' }} />
                            <Typography variant="subtitle2" sx={{ color: 'var(--accent-primary)', mb: 2 }}>Details</Typography>
                            <TextField label="Notes" multiline rows={3} fullWidth value={invoice.notes} onChange={(e) => setInvoice(prev => ({ ...prev, notes: e.target.value }))} sx={{ mb: 2 }} />
                            <TextField label="Terms & Conditions" multiline rows={3} fullWidth value={invoice.terms_conditions} onChange={(e) => setInvoice(prev => ({ ...prev, terms_conditions: e.target.value }))} />
                        </Box>
                    </Grid>
                </Grid>
            )}

            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'space-between' }}>
                <Button disabled={activeStep === 0} onClick={handleBack} sx={{ color: 'var(--accent-secondary)' }}>Back</Button>
                <Button variant="contained" onClick={activeStep === steps.length - 1 ? () => handleSave('sent') : handleNext} className="erp-btn-primary">
                    {activeStep === steps.length - 1 ? 'Finish' : 'Next'}
                </Button>
            </Box>

            <Drawer anchor="right" open={aiDrawerOpen} onClose={() => setAiDrawerOpen(false)} PaperProps={{ sx: { width: 360 } }}>
                <Box sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <SmartToy color="primary" />
                            <Typography variant="h6">AI Assistant</Typography>
                        </Box>
                        <IconButton onClick={() => setAiDrawerOpen(false)}><Close /></IconButton>
                    </Box>
                    <Divider sx={{ mb: 2 }} />
                    <Typography variant="subtitle2" color="text.secondary" gutterBottom>Quick Actions</Typography>
                    <List dense>
                        <ListItemButton onClick={() => { addItem(); toast.success('Item added!'); }}>
                            <ListItemIcon><Add /></ListItemIcon>
                            <ListItemText primary="Add Item" secondary="Add a new line item" />
                        </ListItemButton>
                        <ListItemButton onClick={() => setTemplateDialogOpen(true)}>
                            <ListItemIcon><ContentCopy /></ListItemIcon>
                            <ListItemText primary="Use Template" secondary="Load from a template" />
                        </ListItemButton>
                        <ListItemButton onClick={() => { toast.success('Validating GST details...'); }}>
                            <ListItemIcon><CheckCircle /></ListItemIcon>
                            <ListItemText primary="Validate GSTIN" secondary="Verify customer's GST number" />
                        </ListItemButton>
                    </List>
                    <Divider sx={{ my: 2 }} />
                    {aiSuggestions.length > 0 && (
                        <>
                            <Typography variant="subtitle2" color="text.secondary" gutterBottom>Suggestions</Typography>
                            {aiSuggestions.map((suggestion, index) => (
                                <Box key={index} sx={{ mb: 1, p: 1, border: '1px solid', borderColor: suggestion.type === 'warning' ? 'warning.main' : 'info.main', borderRadius: 1, cursor: 'pointer' }} onClick={() => handleAISuggestion(suggestion)}>
                                    <Typography variant="subtitle2">{suggestion.title}</Typography>
                                    <Typography variant="caption" color="text.secondary">{suggestion.description}</Typography>
                                </Box>
                            ))}
                        </>
                    )}
                </Box>
            </Drawer>

            <Dialog open={previewDialogOpen} onClose={() => setPreviewDialogOpen(false)} maxWidth="md" fullWidth scroll="paper">
                <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', className: 'no-print' }}>
                    <Typography variant="h6">Invoice Preview</Typography>
                    <Box>
                        <IconButton onClick={handlePrint} title="Print Invoice">
                            <Download />
                        </IconButton>
                        <IconButton onClick={() => setPreviewDialogOpen(false)}>
                            <Close />
                        </IconButton>
                    </Box>
                </DialogTitle>
                <DialogContent dividers sx={{ p: 0, bgcolor: '#f5f5f5' }}>
                    <Box sx={{ transform: 'scale(0.9)', transformOrigin: 'top center', my: 2 }}>
                        <InvoiceTemplate />
                    </Box>
                </DialogContent>
                <DialogActions className="no-print">
                    <Button onClick={() => setPreviewDialogOpen(false)}>Close</Button>
                    <Button variant="contained" onClick={handlePrint} startIcon={<Download />}>Print / Download</Button>
                </DialogActions>
            </Dialog>
        </PageShell>
    );
}

/**
 * useSearchParams() forces a client-side bailout, which Next.js requires to sit
 * inside a Suspense boundary. Without it this route failed production
 * prerendering with "useSearchParams() should be wrapped in a suspense boundary".
 */
export default function CreateInvoicePage() {
  return (
    <Suspense fallback={null}>
      <CreateInvoicePageContent />
    </Suspense>
  );
}
