'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
    Box,
    Card,
    CardContent,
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
    Chip,
    IconButton,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    FormControl,
    InputLabel,
    Select,
    MenuItem,
    LinearProgress,
    Tab,
    Tabs,
    InputAdornment,
    Tooltip,
    Menu,
    ListItemIcon,
    ListItemText,
    Fab,
    Drawer,
    Divider,
    Avatar,
    Badge,
    Alert,
} from '@mui/material';
import {
    Add,
    Search,
    FilterList,
    Download,
    Send,
    Print,
    MoreVert,
    Visibility,
    Edit,
    Delete,
    Receipt,
    WhatsApp,
    Email,
    ContentCopy,
    AssignmentReturn,
    Block,
    Refresh,
    TrendingUp,
    TrendingDown,
    CurrencyRupee,
    Schedule,
    CheckCircle,
    Warning,
    AutoAwesome,
    SmartToy,
    Close,
    Lightbulb,
} from '@mui/icons-material';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import { createClient } from '@/lib/supabase';
import { toast } from 'react-hot-toast';
import MobileTableWrapper from '@/components/common/MobileResponsive';
import PageShell from '@/components/erp/PageShell';
import CreditNoteDialog from '@/components/finance/CreditNoteDialog';
import InvoiceProfitDialog from '@/components/erp/InvoiceProfitDialog';
import BillActionsDialog from '@/components/erp/BillActionsDialog';
import CancelInvoiceDialog from '@/components/finance/CancelInvoiceDialog';
import { downloadCsv } from '@/lib/utils/csv';
import { localDate } from '@/lib/services/print-document';

// Types
interface Invoice {
    id: string;
    invoice_number: string;
    /** Set on credit notes: the invoice this one reverses. */
    reverses_invoice_id?: string | null;
    invoice_type: 'sales' | 'purchase';
    customer_id?: string;
    customer_name?: string;
    supplier_id?: string;
    supplier_name?: string;
    invoice_date: string;
    due_date?: string;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    paid_amount: number;
    credited_amount: number;
    /** Never negative. When credits exceed what was still owed, the surplus is in refund_due. */
    balance_due: number;
    /** Paid more than the credited invoice now owes: money the seller owes back. */
    refund_due: number;
    status: 'draft' | 'sent' | 'paid' | 'partial' | 'overdue' | 'cancelled';
    created_at: string;
    e_invoice_status?: string;
    e_waybill_status?: string;
}

interface InvoiceStats {
    totalInvoices: number;
    totalAmount: number;
    creditedAmount: number;
    paidAmount: number;
    pendingAmount: number;
    /** Share of the amount billed net of credit notes that is no longer outstanding. */
    collectedPct: number;
    overdueAmount: number;
    overdueCount: number;
}

/** A credit note reverses an invoice; it is never money owed, so it is never overdue. */
const isCreditNote = (inv: { reverses_invoice_id?: string | null }) => !!inv.reverses_invoice_id;

const isOverdue = (inv: Invoice, today = new Date()) =>
    !isCreditNote(inv) &&
    !['paid', 'draft', 'cancelled'].includes(inv.status) &&
    inv.balance_due > 0 &&
    (inv.status === 'overdue' || (!!inv.due_date && new Date(inv.due_date) < today));

const inr = (n: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

interface AISuggestion {
    id: string;
    type: 'action' | 'insight' | 'warning';
    title: string;
    description: string;
    action?: string;
}

// Invoice status colors
const getStatusColor = (status: string): 'default' | 'primary' | 'success' | 'warning' | 'error' => {
    switch (status) {
        case 'paid': return 'success';
        case 'sent': return 'primary';
        case 'partial': return 'warning';
        case 'overdue': return 'error';
        case 'cancelled': return 'default';
        case 'draft': return 'default';
        default: return 'default';
    }
};

export default function InvoicesPage() {
    const router = useRouter();
    const { user, loading: authLoading } = useAuth();
    // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
    // never passed and the page spun forever.
    const { sellerId } = useSellerScope();
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [typeFilter, setTypeFilter] = useState<string>('all');
    const [tabValue, setTabValue] = useState(0);
    const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    // Dialog targets outlive the menu, which clears selectedInvoice on close.
    const [creditTarget, setCreditTarget] = useState<{ id: string; invoice_number?: string } | null>(null);
    const [profitTarget, setProfitTarget] = useState<{ id: string; invoice_number?: string } | null>(null);
    const [billTarget, setBillTarget] = useState<any>(null);
    const [cancelTarget, setCancelTarget] = useState<{ id: string; invoice_number?: string } | null>(null);
    const [stats, setStats] = useState<InvoiceStats>({
        totalInvoices: 0,
        totalAmount: 0,
        creditedAmount: 0,
        paidAmount: 0,
        collectedPct: 0,
        pendingAmount: 0,
        overdueAmount: 0,
        overdueCount: 0,
    });

    // AI Assistant state
    const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
    const [aiSuggestions, setAiSuggestions] = useState<AISuggestion[]>([]);
    const [aiQuery, setAiQuery] = useState('');
    const [aiLoading, setAiLoading] = useState(false);

    const supabase = createClient();

    // Fetch company ID from user
    const getCompanyId = useCallback(() => {
        return sellerId || user?.id;
    }, [user]);


    // Fetch invoices directly from Supabase (more reliable than API)
    const fetchInvoices = useCallback(async () => {
        if (!user?.id) return;

        try {
            setLoading(true);

            // Query invoices directly using seller_id pattern (like other pages)
            let query = supabase
                .from('invoices')
                // invoices stores ids, not names: embed the party so the list does not
                // show "N/A" for every customer.
                .select('*, customer:customers(business_name), supplier:suppliers(name)')
                .eq('seller_id', user.id)
                .order('created_at', { ascending: false })
                .limit(100);

            if (statusFilter !== 'all') {
                query = query.eq('status', statusFilter);
            }
            if (typeFilter !== 'all') {
                query = query.eq('invoice_type', typeFilter);
            }
            if (searchTerm) {
                query = query.ilike('invoice_number', `%${searchTerm}%`);
            }

            const { data, error } = await query;

            if (error) {
                console.warn('Invoice fetch warning:', error.message);
                setInvoices([]);
                return;
            }

            const formattedInvoices: Invoice[] = (data || []).map((inv: any) => ({
                id: inv.id,
                invoice_number: inv.invoice_number || 'N/A',
                invoice_type: inv.invoice_type || 'sales',
                customer_id: inv.customer_id,
                customer_name: inv.customer?.business_name || (inv.customer_id ? 'N/A' : 'Walk-in customer'),
                supplier_id: inv.supplier_id,
                supplier_name: inv.supplier?.name,
                invoice_date: inv.invoice_date || inv.created_at,
                due_date: inv.due_date,
                subtotal: inv.subtotal || 0,
                tax_amount: inv.tax_amount || 0,
                total_amount: inv.total_amount || 0,
                // The column is balance_amount; there is no balance_due. Falling back to the
                // total showed a fully paid bill as still owing its whole amount.
                // balance_amount is generated (total - paid - credited). On a credit note
                // row it is just the negative total, not money owed, so show 0 there.
                // A paid invoice that is later credited goes negative: that is a refund owed
                // to the customer, not a negative balance.
                ...(() => {
                    const raw = inv.reverses_invoice_id ? 0 : Number(inv.balance_amount ?? (Number(inv.total_amount || 0) - Number(inv.paid_amount || 0))) || 0;
                    return { balance_due: Math.max(0, raw), refund_due: Math.max(0, -raw) };
                })(),
                paid_amount: Number(inv.paid_amount || 0),
                credited_amount: Number(inv.credited_amount || 0),
                status: inv.status || 'draft',
                reverses_invoice_id: inv.reverses_invoice_id ?? null,
                created_at: inv.created_at,
                // E-invoicing (IRN) applies to B2B supplies only; a walk-in or B2C bill has none.
                e_invoice_status: inv.e_invoice_status ?? (inv.supply_segment && inv.supply_segment !== 'b2b' ? 'Not required' : undefined),
                e_waybill_status: inv.e_waybill_status,
            }));

            setInvoices(formattedInvoices);
            calculateStats(formattedInvoices);
        } catch (error) {
            console.warn('Unexpected error in fetchInvoices:', error);
            setInvoices([]);
        } finally {
            setLoading(false);
        }
    }, [user?.id, statusFilter, typeFilter, searchTerm]);


    // Calculate stats
    const calculateStats = (data: Invoice[]) => {
        const today = new Date();
        // Receivables only: issued sales invoices. Credit notes are counted through the
        // credited_amount of the invoice they reverse, so adding their negative totals
        // here as well would cancel the invoices out.
        const issued = data.filter(inv =>
            inv.invoice_type === 'sales' && !isCreditNote(inv) && !['draft', 'cancelled'].includes(inv.status));
        const totalAmount = issued.reduce((sum, inv) => sum + inv.total_amount, 0);
        const creditedAmount = issued.reduce((sum, inv) => sum + inv.credited_amount, 0);
        const pendingAmount = issued.reduce((sum, inv) => sum + inv.balance_due, 0);
        const net = totalAmount - creditedAmount;
        const overdue = issued.filter(inv => isOverdue(inv, today));
        const stats: InvoiceStats = {
            totalInvoices: issued.length,
            totalAmount,
            creditedAmount,
            paidAmount: issued.reduce((sum, inv) => sum + inv.paid_amount, 0),
            pendingAmount,
            collectedPct: net > 0 ? Math.round(Math.max(0, Math.min(1, (net - pendingAmount) / net)) * 100) : 100,
            overdueAmount: overdue.reduce((sum, inv) => sum + inv.balance_due, 0),
            overdueCount: overdue.length,
        };
        setStats(stats);
    };

    // Fetch AI suggestions from API
    const fetchAISuggestions = useCallback(async () => {
        if (!user?.id) return;

        try {
            setAiLoading(true);

            const response = await fetch('/api/erp/invoices/ai-suggestions');

            if (!response.ok) {
                throw new Error('Failed to fetch AI suggestions');
            }

            const data = await response.json();

            // Map API suggestions to local format
            const suggestions: AISuggestion[] = (data.suggestions || []).map((s: any) => ({
                id: s.id,
                type: s.type,
                title: s.title,
                description: s.description,
                action: s.action,
            }));

            // Always add the "Create with AI" action
            suggestions.push({
                id: 'create_with_ai',
                type: 'action',
                title: 'Create Invoice with AI',
                description: 'Let AI help you create an invoice quickly by auto-filling customer and product details.',
                action: 'create_with_ai',
            });

            setAiSuggestions(suggestions);
        } catch (error) {
            console.error('Error fetching AI suggestions:', error);
            // Fallback to basic suggestions if API fails
            const fallbackSuggestions: AISuggestion[] = [];
            if (stats.overdueCount > 0) {
                fallbackSuggestions.push({
                    id: '1',
                    type: 'warning',
                    title: `${stats.overdueCount} Overdue Invoices`,
                    description: `₹${stats.overdueAmount.toLocaleString()} is overdue.`,
                    action: 'send_reminders',
                });
            }
            fallbackSuggestions.push({
                id: 'create_with_ai',
                type: 'action',
                title: 'Create Invoice with AI',
                description: 'Let AI help you create an invoice quickly.',
                action: 'create_with_ai',
            });
            setAiSuggestions(fallbackSuggestions);
        } finally {
            setAiLoading(false);
        }
    }, [user?.id, stats]);


    // Handle AI query
    const handleAIQuery = async () => {
        if (!aiQuery.trim()) return;

        setAiLoading(true);
        try {
            // Process natural language query
            const query = aiQuery.toLowerCase();

            if (query.includes('overdue') || query.includes('pending')) {
                toast.success(`You have ${stats.overdueCount} overdue invoices worth ₹${stats.overdueAmount.toLocaleString()}`);
            } else if (query.includes('total') || query.includes('revenue')) {
                toast.success(`Total invoiced amount: ₹${stats.totalAmount.toLocaleString()}`);
            } else if (query.includes('create') || query.includes('new')) {
                router.push('/erp/sales/invoices/create');
            } else {
                toast.success('I can help you with invoice queries. Try asking about overdue invoices, total revenue, or creating new invoices.');
            }

            setAiQuery('');
        } catch (error) {
            toast.error('Sorry, I couldn\'t process that request');
        } finally {
            setAiLoading(false);
        }
    };

    // Effects
    useEffect(() => {
        if (!authLoading && user?.id) {
            fetchInvoices();
        } else if (!authLoading && !user?.id) {
            setLoading(false);
        }
    }, [authLoading, user?.id, fetchInvoices]);

    useEffect(() => {
        if (invoices.length > 0) {
            fetchAISuggestions();
        }
    }, [invoices, fetchAISuggestions]);

    // Handlers
    const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, invoice: Invoice) => {
        setAnchorEl(event.currentTarget);
        setSelectedInvoice(invoice);
    };

    const handleMenuClose = () => {
        setAnchorEl(null);
        setSelectedInvoice(null);
    };

    // There is no invoice detail page; "View" opens the GST invoice PDF, which is the
    // document itself. Download / Print used to show a success toast and do nothing.
    const invoicePdfUrl = (invoice: Invoice) => `/api/invoices/${encodeURIComponent(invoice.id)}/pdf`;

    const handleViewInvoice = (invoice: Invoice) => {
        window.open(invoicePdfUrl(invoice), '_blank', 'noopener');
        handleMenuClose();
    };

    const handleDownloadPDF = async (invoice: Invoice) => {
        const link = document.createElement('a');
        link.href = invoicePdfUrl(invoice);
        link.download = `Invoice_${invoice.invoice_number}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        handleMenuClose();
    };


    const handleAIAction = (action: string) => {
        switch (action) {
            // These two used to show a success toast and do nothing. No reminder or
            // e-invoice service is connected, so say what is actually possible.
            case 'send_reminders':
                setTabValue(4);
                toast('Showing overdue invoices. Automatic payment reminders are not available yet.');
                break;
            case 'generate_einvoices':
                toast('E-invoice (IRN) generation is not available yet.');
                break;
            case 'create_with_ai':
                router.push('/erp/sales/invoices/create?ai=true');
                break;
        }
    };

    // Filtered invoices
    const filteredInvoices = invoices.filter(invoice => {
        const matchesSearch = searchTerm === '' ||
            invoice.invoice_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (invoice.customer_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (invoice.supplier_name || '').toLowerCase().includes(searchTerm.toLowerCase());

        return matchesSearch;
    });

    // Tab filtered invoices
    const getTabFilteredInvoices = () => {
        switch (tabValue) {
            case 1: return filteredInvoices.filter(inv => inv.status === 'draft');
            case 2: return filteredInvoices.filter(inv => inv.status === 'sent');
            case 3: return filteredInvoices.filter(inv => inv.status === 'paid');
            case 4: return filteredInvoices.filter(inv => isOverdue(inv));
            default: return filteredInvoices;
        }
    };

    // CSV of the invoices in the current tab and search.
    const handleExport = () => {
        const rows = getTabFilteredInvoices();
        if (rows.length === 0) { toast('No invoices to export'); return; }
        const header = ['Invoice number', 'Type', 'Invoice date', 'Due date', 'Party', 'Status',
            'Subtotal', 'Tax', 'Total', 'Paid', 'Credited', 'Balance due', 'Refund due'];
        const body = rows.map((inv) => [
            inv.invoice_number, inv.invoice_type, inv.invoice_date, inv.due_date ?? '',
            inv.customer_name || inv.supplier_name || '', inv.status,
            inv.subtotal, inv.tax_amount, inv.total_amount, inv.paid_amount, inv.credited_amount,
            inv.balance_due, inv.refund_due,
        ]);
        downloadCsv(`invoices_${localDate()}.csv`, [header, ...body]);
    };
    // Loading state
    if (authLoading || loading) {
        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
                <LinearProgress sx={{ width: 300, mb: 2 }} />
                <Typography color="text.secondary" suppressHydrationWarning>
                    Loading...
                </Typography>
            </Box>
        );
    }

    return (
        <PageShell
            title="Invoices"
            subtitle="Manage your sales and purchase invoices with AI-powered insights"
            actions={
                <>
                    <Button
                        variant="outlined"
                        startIcon={<Refresh />}
                        onClick={fetchInvoices}
                        sx={{ borderColor: 'var(--obsidian-border)', color: 'var(--accent-secondary)' }}
                    >
                        Refresh
                    </Button>
                    <Button
                        variant="contained"
                        startIcon={<Add />}
                        onClick={() => router.push('/erp/sales/invoices/create')}
                        className="erp-btn-primary"
                    >
                        Create Invoice
                    </Button>
                </>
            }
        >
            {/* Stats Panels */}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 3 }}>
                <Box className="erp-panel" sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Box>
                            <Typography className="erp-label" sx={{ mb: 1 }}>
                                Total Invoiced
                            </Typography>
                            <Typography className="erp-stat-value">
                                {inr(stats.totalAmount)}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'var(--accent-secondary)' }}>
                                {stats.totalInvoices} invoices{stats.creditedAmount > 0 ? ` · ${inr(stats.creditedAmount)} credited` : ''}
                            </Typography>
                        </Box>
                        <Avatar sx={{ bgcolor: 'var(--obsidian-border)', color: 'var(--accent-secondary)', width: 40, height: 40, borderRadius: '6px' }}>
                            <Receipt fontSize="small" />
                        </Avatar>
                    </Box>
                </Box>

                <Box className="erp-panel" sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Box>
                            <Typography className="erp-label" sx={{ mb: 1 }}>
                                Paid
                            </Typography>
                            <Typography className="erp-stat-value" sx={{ color: 'var(--status-success-text)' }}>
                                {new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(stats.paidAmount)}
                            </Typography>
                            <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                <TrendingUp fontSize="small" sx={{ color: 'var(--status-success-text)', fontSize: 14 }} />
                                <Typography variant="caption" sx={{ color: 'var(--status-success-text)', ml: 0.5 }}>
                                    {stats.collectedPct}% collected
                                </Typography>
                            </Box>
                        </Box>
                        <Avatar sx={{ bgcolor: 'rgba(52, 211, 153, 0.1)', color: 'var(--status-success-text)', width: 40, height: 40, borderRadius: '6px' }}>
                            <CheckCircle fontSize="small" />
                        </Avatar>
                    </Box>
                </Box>

                <Box className="erp-panel" sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Box>
                            <Typography className="erp-label" sx={{ mb: 1 }}>
                                Pending
                            </Typography>
                            <Typography className="erp-stat-value" sx={{ color: 'var(--status-warning-text)' }}>
                                {new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(stats.pendingAmount)}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'var(--accent-secondary)' }}>
                                Awaiting payment
                            </Typography>
                        </Box>
                        <Avatar sx={{ bgcolor: 'rgba(251, 191, 36, 0.1)', color: 'var(--status-warning-text)', width: 40, height: 40, borderRadius: '6px' }}>
                            <Schedule fontSize="small" />
                        </Avatar>
                    </Box>
                </Box>

                <Box className="erp-panel" sx={{ p: 2, borderColor: stats.overdueCount > 0 ? 'rgba(248, 113, 113, 0.5)' : undefined }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Box>
                            <Typography className="erp-label" sx={{ mb: 1, color: stats.overdueCount > 0 ? 'var(--status-error-text)' : undefined }}>
                                Overdue
                            </Typography>
                            <Typography className="erp-stat-value" sx={{ color: 'var(--status-error-text)' }}>
                                {new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(stats.overdueAmount)}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'var(--status-error-text)' }}>
                                {stats.overdueCount} invoices
                            </Typography>
                        </Box>
                        <Avatar sx={{ bgcolor: 'rgba(248, 113, 113, 0.1)', color: 'var(--status-error-text)', width: 40, height: 40, borderRadius: '6px' }}>
                            <Warning fontSize="small" />
                        </Avatar>
                    </Box>
                </Box>
            </Box>

            {/* AI Suggestions Alert */}
            {aiSuggestions.length > 0 && aiSuggestions.some(s => s.type === 'warning') && (
                <Alert
                    severity="warning"
                    sx={{ mb: 3, bgcolor: 'rgba(251, 191, 36, 0.1)', color: '#fbbf24', border: '1px solid rgba(251, 191, 36, 0.2)' }}
                    action={
                        <Button color="inherit" size="small" onClick={() => setAiDrawerOpen(true)}>
                            View All
                        </Button>
                    }
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <AutoAwesome fontSize="small" />
                        <Typography variant="body2">
                            {aiSuggestions.find(s => s.type === 'warning')?.title} - {aiSuggestions.find(s => s.type === 'warning')?.description}
                        </Typography>
                    </Box>
                </Alert>
            )}

            {/* Tabs and Filters Panel */}
            <Box className="erp-panel" sx={{ p: 0 }}>
                <Box sx={{ borderBottom: '1px solid var(--obsidian-border)', overflow: 'auto' }}>
                    <Tabs
                        value={tabValue}
                        onChange={(_, v) => setTabValue(v)}
                        variant="scrollable"
                        scrollButtons="auto"
                        sx={{
                            '& .MuiTabs-indicator': { backgroundColor: 'var(--accent-primary)' },
                            '& .MuiTab-root': {
                                color: 'var(--accent-secondary)',
                                '&.Mui-selected': { color: 'var(--accent-primary)' },
                                fontSize: '0.875rem',
                                minWidth: 90
                            }
                        }}
                    >
                        <Tab label={`All (${invoices.length})`} />
                        <Tab label={`Draft (${invoices.filter(i => i.status === 'draft').length})`} />
                        <Tab label={`Sent (${invoices.filter(i => i.status === 'sent').length})`} />
                        <Tab label={`Paid (${invoices.filter(i => i.status === 'paid').length})`} />
                        <Tab label={`Overdue (${stats.overdueCount})`} />
                    </Tabs>
                </Box>

                <Box sx={{ p: 2 }}>
                    <Grid container spacing={2} alignItems="center">
                        <Grid item xs={12} md={4}>
                            <TextField
                                fullWidth
                                size="small"
                                placeholder="Search invoices..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                InputProps={{
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <Search sx={{ color: 'var(--accent-secondary)', fontSize: 18 }} />
                                        </InputAdornment>
                                    ),
                                }}
                            />
                        </Grid>
                        <Grid item xs={12} md={2}>
                            <FormControl fullWidth size="small">
                                <InputLabel sx={{ color: 'var(--accent-secondary)' }}>Type</InputLabel>
                                <Select
                                    value={typeFilter}
                                    label="Type"
                                    onChange={(e) => setTypeFilter(e.target.value)}
                                >
                                    <MenuItem value="all">All Types</MenuItem>
                                    <MenuItem value="sales">Sales</MenuItem>
                                    <MenuItem value="purchase">Purchase</MenuItem>
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid item xs={12} md={2}>
                            <FormControl fullWidth size="small">
                                <InputLabel sx={{ color: 'var(--accent-secondary)' }}>Status</InputLabel>
                                <Select
                                    value={statusFilter}
                                    label="Status"
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                >
                                    <MenuItem value="all">All Status</MenuItem>
                                    <MenuItem value="draft">Draft</MenuItem>
                                    <MenuItem value="sent">Sent</MenuItem>
                                    <MenuItem value="paid">Paid</MenuItem>
                                    <MenuItem value="partial">Partial</MenuItem>
                                    <MenuItem value="overdue">Overdue</MenuItem>
                                    <MenuItem value="cancelled">Cancelled</MenuItem>
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid item xs={12} md={4}>
                            {/* Additional filters are not implemented: rendered disabled with
                                a reason so it doesn't read as a working feature. */}
                            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                                <Tooltip title="Download the invoices in this tab as CSV">
                                    <Button startIcon={<Download />} size="small" sx={{ color: 'var(--accent-secondary)', borderColor: 'var(--obsidian-border)' }} variant="outlined" onClick={handleExport}>
                                        Export
                                    </Button>
                                </Tooltip>
                                <Tooltip title="Additional filters aren't available yet">
                                    <span>
                                        <Button startIcon={<FilterList />} size="small" sx={{ color: 'var(--accent-secondary)', borderColor: 'var(--obsidian-border)' }} variant="outlined" disabled>
                                            Filters
                                        </Button>
                                    </span>
                                </Tooltip>
                            </Box>
                        </Grid>
                    </Grid>
                </Box>
            </Box>

            {/* Invoices Table Panel */}
            <Box className="erp-panel" sx={{ p: 0, overflow: 'hidden', mt: 3 }}>
                <MobileTableWrapper minWidth={800}>
                    <TableContainer>
                        <Table>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Invoice #</TableCell>
                                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Customer/Supplier</TableCell>
                                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Date</TableCell>
                                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Due Date</TableCell>
                                    <TableCell align="right">Amount</TableCell>
                                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }} align="right">Balance</TableCell>
                                    <TableCell>Status</TableCell>
                                    <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>E-Invoice</TableCell>
                                    <TableCell align="center">Actions</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {getTabFilteredInvoices().map((invoice) => (
                                    <TableRow key={invoice.id} hover>
                                        <TableCell>
                                            <Typography variant="body2" sx={{ fontWeight: 600, color: 'var(--accent-primary)', fontFamily: 'monospace' }}>
                                                {invoice.invoice_number}
                                            </Typography>
                                            <Typography variant="caption" sx={{ color: 'var(--accent-secondary)' }}>
                                                {invoice.invoice_type === 'sales' ? 'Sales' : 'Purchase'}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>
                                            <Typography variant="body2" sx={{ color: 'var(--accent-primary)' }}>
                                                {invoice.customer_name || invoice.supplier_name || '-'}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>
                                            <Typography variant="body2" sx={{ color: 'var(--accent-secondary)' }}>
                                                {new Date(invoice.invoice_date).toLocaleDateString()}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>
                                            {invoice.due_date ? (
                                                <Typography
                                                    variant="body2"
                                                    sx={{
                                                        color: isOverdue(invoice) ? 'var(--status-error-text)' : 'var(--accent-secondary)'
                                                    }}
                                                >
                                                    {new Date(invoice.due_date).toLocaleDateString()}
                                                </Typography>
                                            ) : '-'}
                                        </TableCell>
                                        <TableCell align="right">
                                            <Typography variant="body2" sx={{ fontFamily: 'monospace', color: 'var(--accent-primary)' }}>
                                                {inr(invoice.total_amount)}
                                            </Typography>
                                        </TableCell>
                                        <TableCell align="right">
                                            <Typography
                                                variant="body2"
                                                sx={{
                                                    fontFamily: 'monospace',
                                                    color: invoice.balance_due > 0 ? 'var(--status-error-text)' : 'var(--status-success-text)'
                                                }}
                                            >
                                                ₹{invoice.balance_due.toLocaleString('en-IN')}
                                            </Typography>
                                            {invoice.refund_due > 0 && (
                                                <Typography variant="caption" sx={{ color: 'var(--status-warning-text)' }}>
                                                    Refund due ₹{invoice.refund_due.toLocaleString('en-IN')}
                                                </Typography>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Chip
                                                label={isCreditNote(invoice) ? 'Credit note' : invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}
                                                size="small"
                                                className={`erp-chip ${isCreditNote(invoice) ? '' : invoice.status === 'paid' ? 'erp-chip-success' :
                                                    invoice.status === 'overdue' ? 'erp-chip-error' :
                                                        invoice.status === 'sent' ? 'erp-chip-warning' : ''
                                                    }`}
                                            />
                                        </TableCell>
                                        <TableCell>
                                            {invoice.e_invoice_status ? (
                                                <Chip
                                                    label={invoice.e_invoice_status}
                                                    size="small"
                                                    variant="outlined"
                                                    sx={{
                                                        borderColor: invoice.e_invoice_status === 'generated' ? 'var(--status-success-text)' : 'var(--obsidian-border)',
                                                        color: invoice.e_invoice_status === 'generated' ? 'var(--status-success-text)' : 'var(--accent-secondary)'
                                                    }}
                                                />
                                            ) : (
                                                <Chip label="Pending" size="small" variant="outlined" sx={{ color: 'var(--accent-secondary)', borderColor: 'var(--obsidian-border)' }} />
                                            )}
                                        </TableCell>
                                        <TableCell align="center">
                                            <IconButton size="small" onClick={(e) => handleMenuOpen(e, invoice)} sx={{ color: 'var(--accent-secondary)', '&:hover': { color: 'var(--accent-primary)' } }}>
                                                <MoreVert fontSize="small" />
                                            </IconButton>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {getTabFilteredInvoices().length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={9} align="center" sx={{ py: 8 }}>
                                            <Box sx={{ width: 64, height: 64, borderRadius: '50%', bgcolor: 'var(--obsidian-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                                                <Receipt sx={{ fontSize: 32, color: 'var(--accent-secondary)' }} />
                                            </Box>
                                            <Typography sx={{ color: 'var(--accent-secondary)', mb: 2 }}>
                                                No invoices found
                                            </Typography>
                                            <Button
                                                variant="contained"
                                                startIcon={<Add />}
                                                onClick={() => router.push('/erp/sales/invoices/create')}
                                                className="erp-btn-primary"
                                            >
                                                Create Your First Invoice
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </MobileTableWrapper>
            </Box>

            {/* Action Menu */}
            <Menu
                anchorEl={anchorEl}
                open={Boolean(anchorEl)}
                onClose={handleMenuClose}
                PaperProps={{
                    sx: { bgcolor: 'var(--obsidian-surface)', color: 'var(--accent-primary)', border: '1px solid var(--obsidian-border)' }
                }}
            >
                <MenuItem onClick={() => selectedInvoice && handleViewInvoice(selectedInvoice)} sx={{ '&:hover': { bgcolor: 'var(--obsidian-surface-hover)' } }}>
                    <ListItemIcon><Visibility fontSize="small" sx={{ color: 'var(--accent-secondary)' }} /></ListItemIcon>
                    <ListItemText>View Details</ListItemText>
                </MenuItem>
                <MenuItem onClick={() => { if (selectedInvoice) setBillTarget(selectedInvoice); handleMenuClose(); }} sx={{ '&:hover': { bgcolor: 'var(--obsidian-surface-hover)' } }}>
                    <ListItemIcon><Print fontSize="small" sx={{ color: 'var(--accent-secondary)' }} /></ListItemIcon>
                    <ListItemText>Print, PDF or share</ListItemText>
                </MenuItem>
                {selectedInvoice && (selectedInvoice as any).invoice_type !== 'purchase' && !['draft', 'cancelled'].includes(selectedInvoice.status) && (
                    <MenuItem
                        onClick={() => {
                            setProfitTarget({ id: (selectedInvoice as any).reverses_invoice_id || selectedInvoice.id, invoice_number: selectedInvoice.invoice_number });
                            handleMenuClose();
                        }}
                        sx={{ '&:hover': { bgcolor: 'var(--obsidian-surface-hover)' } }}
                    >
                        <ListItemIcon><TrendingUp fontSize="small" sx={{ color: 'var(--accent-secondary)' }} /></ListItemIcon>
                        <ListItemText>View profit</ListItemText>
                    </MenuItem>
                )}
                <Divider sx={{ borderColor: 'var(--obsidian-border)' }} />
                {selectedInvoice && !selectedInvoice.reverses_invoice_id &&
                    !['draft', 'cancelled'].includes(selectedInvoice.status) && [
                    <Divider key="cn-divider" sx={{ borderColor: 'var(--obsidian-border)' }} />,
                    <MenuItem
                        key="credit-note"
                        onClick={() => {
                            setCreditTarget({ id: selectedInvoice.id, invoice_number: selectedInvoice.invoice_number });
                            handleMenuClose();
                        }}
                        sx={{ '&:hover': { bgcolor: 'var(--obsidian-surface-hover)' } }}
                    >
                        <ListItemIcon><AssignmentReturn fontSize="small" sx={{ color: 'var(--accent-secondary)' }} /></ListItemIcon>
                        <ListItemText>Create credit note</ListItemText>
                    </MenuItem>,
                    <MenuItem
                        key="cancel"
                        onClick={() => {
                            setCancelTarget({ id: selectedInvoice.id, invoice_number: selectedInvoice.invoice_number });
                            handleMenuClose();
                        }}
                        sx={{ color: 'error.main', '&:hover': { bgcolor: 'var(--obsidian-surface-hover)' } }}
                    >
                        <ListItemIcon><Block fontSize="small" color="error" /></ListItemIcon>
                        <ListItemText>Cancel invoice</ListItemText>
                    </MenuItem>,
                ]}
            </Menu>

            <BillActionsDialog
                open={Boolean(billTarget)}
                sellerId={user?.id || ''}
                invoice={billTarget ? {
                    id: billTarget.id,
                    invoice_number: billTarget.invoice_number,
                    total_amount: Math.abs(Number(billTarget.total_amount || 0)),
                    customer_name: billTarget.customer?.business_name ?? billTarget.customer_name ?? null,
                    customer_phone: billTarget.customer?.phone_number ?? billTarget.customer_phone ?? null,
                } : null}
                onClose={() => setBillTarget(null)}
            />
            <InvoiceProfitDialog
                open={Boolean(profitTarget)}
                sellerId={user?.id || ''}
                invoice={profitTarget}
                onClose={() => setProfitTarget(null)}
            />
            <CreditNoteDialog
                open={Boolean(creditTarget)}
                invoice={creditTarget}
                onClose={() => setCreditTarget(null)}
                onCreated={() => fetchInvoices()}
            />
            <CancelInvoiceDialog
                open={Boolean(cancelTarget)}
                invoice={cancelTarget}
                onClose={() => setCancelTarget(null)}
                onCancelled={() => fetchInvoices()}
            />

            {/* AI Drawer */}
            <Drawer
                anchor="right"
                open={aiDrawerOpen}
                onClose={() => setAiDrawerOpen(false)}
                PaperProps={{
                    sx: {
                        width: 400,
                        bgcolor: 'var(--obsidian-surface)',
                        color: 'var(--accent-primary)',
                        borderLeft: '1px solid var(--obsidian-border)'
                    }
                }}
            >
                <Box sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <SmartToy color="primary" />
                            <Typography variant="h6">AI Assistant</Typography>
                        </Box>
                        <IconButton onClick={() => setAiDrawerOpen(false)} sx={{ color: 'var(--accent-secondary)' }}>
                            <Close />
                        </IconButton>
                    </Box>

                    <Divider sx={{ mb: 2, borderColor: 'var(--obsidian-border)' }} />

                    {/* AI Query Input */}
                    <Box sx={{ mb: 3 }}>
                        <TextField
                            fullWidth
                            size="small"
                            placeholder="Ask me anything about invoices..."
                            value={aiQuery}
                            onChange={(e) => setAiQuery(e.target.value)}
                            onKeyPress={(e) => e.key === 'Enter' && handleAIQuery()}
                            InputProps={{
                                endAdornment: (
                                    <InputAdornment position="end">
                                        <IconButton onClick={handleAIQuery} disabled={aiLoading} sx={{ color: 'var(--accent-primary)' }}>
                                            <Send />
                                        </IconButton>
                                    </InputAdornment>
                                ),
                            }}
                        />
                    </Box>

                    {/* AI Suggestions */}
                    <Typography variant="subtitle2" sx={{ color: 'var(--accent-secondary)', mb: 1 }}>
                        Suggestions
                    </Typography>

                    {aiLoading ? (
                        <LinearProgress sx={{ my: 2 }} />
                    ) : (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {aiSuggestions.map((suggestion) => (
                                <Box
                                    key={suggestion.id}
                                    className="erp-panel"
                                    sx={{
                                        p: 2,
                                        cursor: suggestion.action ? 'pointer' : 'default',
                                        '&:hover': suggestion.action ? { borderColor: 'var(--accent-primary)' } : {},
                                        borderLeft: '4px solid',
                                        borderLeftColor: suggestion.type === 'warning' ? 'var(--status-error-text)' :
                                            suggestion.type === 'insight' ? '#3b82f6' : 'var(--accent-primary)',
                                    }}
                                    onClick={() => suggestion.action && handleAIAction(suggestion.action)}
                                >
                                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                                        {suggestion.type === 'warning' ? (
                                            <Warning sx={{ color: 'var(--status-error-text)', fontSize: 20 }} />
                                        ) : suggestion.type === 'insight' ? (
                                            <Lightbulb sx={{ color: '#3b82f6', fontSize: 20 }} />
                                        ) : (
                                            <AutoAwesome sx={{ color: 'var(--accent-primary)', fontSize: 20 }} />
                                        )}
                                        <Box>
                                            <Typography variant="subtitle2" sx={{ color: 'var(--accent-primary)' }}>
                                                {suggestion.title}
                                            </Typography>
                                            <Typography variant="body2" sx={{ color: 'var(--accent-secondary)' }}>
                                                {suggestion.description}
                                            </Typography>
                                        </Box>
                                    </Box>
                                </Box>
                            ))}
                        </Box>
                    )}

                    {/* Quick Stats */}
                    <Divider sx={{ my: 3, borderColor: 'var(--obsidian-border)' }} />
                    <Typography variant="subtitle2" sx={{ color: 'var(--accent-secondary)', mb: 1 }}>
                        Quick Stats
                    </Typography>
                    <Grid container spacing={2}>
                        <Grid item xs={6}>
                            <Box className="erp-panel" sx={{ p: 2 }}>
                                <Typography variant="caption" sx={{ color: 'var(--accent-secondary)' }}>Collection Rate</Typography>
                                <Typography variant="h6" sx={{ color: 'var(--accent-primary)' }}>
                                    {stats.collectedPct}%
                                </Typography>
                            </Box>
                        </Grid>
                        <Grid item xs={6}>
                            <Box className="erp-panel" sx={{ p: 2 }}>
                                <Typography variant="caption" sx={{ color: 'var(--accent-secondary)' }}>Avg. Invoice</Typography>
                                <Typography variant="h6" sx={{ color: 'var(--accent-primary)' }}>
                                    {inr(stats.totalInvoices > 0 ? stats.totalAmount / stats.totalInvoices : 0)}
                                </Typography>
                            </Box>
                        </Grid>
                    </Grid>
                </Box>
            </Drawer>
        </PageShell>
    );
}
