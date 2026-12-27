// @ts-nocheck
'use client'

import React, { useState, useEffect, useRef } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Paper,
  Chip,
  TextField,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Alert,
  Fab,
  Menu,
  ListItemIcon,
  ListItemText,
  Divider,
  Avatar,
  LinearProgress,
  Tooltip
} from '@mui/material'
import {
  Add,
  Search,
  FilterList,
  Delete,
  MoreVert,
  Receipt,
  Person,
  CalendarToday,
  CurrencyRupee,
  CheckCircle,
  Cancel,
  Pending,
  Print,
  Download,
  Payment,
  Warning,
  Schedule,
  AssignmentReturn,
  Block,
  TrendingUp,
} from '@mui/icons-material'
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention'
import { Database, ERPInvoice, ERPCustomer } from '@/types/database'
import { fetchCustomersOnline } from '@/lib/repositories/customers-repository'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { esc } from '@/lib/services/invoice-print'
import RecordPaymentDialog from '@/components/finance/RecordPaymentDialog'
import CreditNoteDialog from '@/components/finance/CreditNoteDialog'
import InvoiceProfitDialog from '@/components/erp/InvoiceProfitDialog'
import BillActionsDialog from '@/components/erp/BillActionsDialog'
import CancelInvoiceDialog from '@/components/finance/CancelInvoiceDialog'
import { applyPaymentStatusFilter, paymentStatusOf } from '@/lib/services/invoice-payment-filter'
import { localDate } from '@/lib/services/print-document'
import { downloadCsv } from '@/lib/utils/csv'
import toast from 'react-hot-toast'

interface InvoiceWithCustomer extends ERPInvoice {
  customer?: ERPCustomer
  payment_status?: 'paid' | 'partial' | 'overdue' | 'pending'
  days_overdue?: number
}

interface InvoiceFilters {
  search: string
  status: string
  paymentStatus: string
  customer: string
  dateFrom: string
  dateTo: string
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceWithCustomer[]>([])
  const [customers, setCustomers] = useState<ERPCustomer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [totalCount, setTotalCount] = useState(0)
  const [filters, setFilters] = useState<InvoiceFilters>({
    search: '',
    status: '',
    paymentStatus: '',
    customer: '',
    dateFrom: '',
    dateTo: ''
  })
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceWithCustomer | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [actionMenuAnchor, setActionMenuAnchor] = useState<null | HTMLElement>(null)
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null)
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false)
  const [selectedTemplate, setSelectedTemplate] = useState('modern')
  const [creditNoteOpen, setCreditNoteOpen] = useState(false)
  const [profitOpen, setProfitOpen] = useState(false)
  const [billOpen, setBillOpen] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  
  const supabase = createClientComponentClient<Database>()
  const router = useRouter()
  const { user, sellerDetails } = useAuth()

  // Deep link from other screens (e.g. "Invoiced: INV/2627/000123" on a sales order):
  // /erp/accounting/invoices?search=<invoice number>. Read once after mount so the server
  // render and the first client render agree.
  useEffect(() => {
    const search = new URLSearchParams(window.location.search).get('search')
    if (search) setFilters(prev => ({ ...prev, search: search.slice(0, 100) }))
  }, [])

  useEffect(() => {
    fetchInvoices()
    fetchCustomers()
  }, [page, rowsPerPage, filters])

  /**
   * Every list filter, applied in the query. Payment status is part of it so matching
   * invoices are counted and paged on the server instead of being filtered out of one
   * fetched page.
   */
  const applyListFilters = (q: any, today: string) => {
    if (filters.search) q = q.or(`invoice_number.ilike.%${sanitizePostgRestFilterValue(filters.search)}%`)
    if (filters.status) q = q.eq('status', filters.status)
    if (filters.customer) q = q.eq('customer_id', filters.customer)
    if (filters.dateFrom) q = q.gte('invoice_date', filters.dateFrom)
    if (filters.dateTo) q = q.lte('invoice_date', filters.dateTo)
    return applyPaymentStatusFilter(q, filters.paymentStatus, today)
  }

  // CSV of every invoice matching the current filters (not just the visible page).
  const [exporting, setExporting] = useState(false)
  const handleExport = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { toast.error('You must be signed in'); return }
      const today = localDate()
      const rows: any[] = []
      const pageSize = 1000
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await applyListFilters(
          supabase.from('invoices').select('*, customer:customers(business_name, phone_number, gst_number)').eq('seller_id', user.id),
          today
        ).order('created_at', { ascending: false }).range(from, from + pageSize - 1)
        if (error) throw error
        rows.push(...(data || []))
        if (!data || data.length < pageSize) break
      }
      if (rows.length === 0) { toast('No invoices match the current filters'); return }
      const header = ['Invoice number', 'Invoice date', 'Due date', 'Customer', 'Customer phone', 'Customer GSTIN',
        'Status', 'Payment status', 'Taxable amount', 'CGST', 'SGST', 'IGST', 'Total', 'Paid', 'Credited', 'Balance']
      const body = rows.map((inv) => [
        inv.invoice_number, inv.invoice_date, inv.due_date ?? '',
        inv.customer?.business_name ?? 'Walk-in', inv.customer?.phone_number ?? '', inv.customer?.gst_number ?? '',
        inv.status, inv.reverses_invoice_id ? 'credit note' : paymentStatusOf(inv, today),
        Number(inv.taxable_amount || 0), Number(inv.cgst_amount || 0), Number(inv.sgst_amount || 0), Number(inv.igst_amount || 0),
        Number(inv.total_amount || 0), Number(inv.paid_amount || 0), Number(inv.credited_amount || 0),
        inv.reverses_invoice_id ? 0 : Math.max(0, Number(inv.balance_amount || 0)),
      ])
      downloadCsv(`invoices_${today}.csv`, [header, ...body])
    } catch (err: any) {
      console.error('Invoice export failed:', err)
      toast.error(err?.message || 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  // Each fetch gets a number; only the latest may write the list. Without this the
  // unfiltered first load could land after a ?search= load and overwrite it.
  const fetchSeq = useRef(0)
  const fetchInvoices = async () => {
    const seq = ++fetchSeq.current
    try {
      setLoading(true)

      // The tenant is the seller (seller_id = auth.uid()), not a company. Invoices and
      // customers are keyed on seller_id; there is no companies table or company_id
      // column in the deployed schema.
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        setError('You must be signed in to view invoices.')
        return
      }

      const today = localDate()
      const query = applyListFilters(
        supabase.from('invoices').select(`
          *,
          customer:customers(*)
        `).eq('seller_id', user.id),
        today
      )
      // Same filters for the count, including payment status, so the pager is right.
      const countQuery = applyListFilters(
        supabase.from('invoices').select('*', { count: 'exact', head: true }).eq('seller_id', user.id),
        today
      )

      const { count } = await countQuery
      if (seq !== fetchSeq.current) return
      setTotalCount(count || 0)
      
      // Get paginated results
      const { data, error } = await query
        .range(page * rowsPerPage, (page + 1) * rowsPerPage - 1)
        .order('created_at', { ascending: false })
      
      if (error) throw error
      
      // Label each row with the same rules the query filter used.
      const enhancedInvoices = (data || []).map(invoice => {
        const paymentStatus = paymentStatusOf(invoice, today)
        if (!paymentStatus) return { ...invoice, payment_status: undefined, days_overdue: 0 }
        const dueDate = new Date(invoice.due_date || invoice.invoice_date)
        const daysOverdue = Math.max(0, Math.floor((Date.now() - dueDate.getTime()) / (1000 * 60 * 60 * 24)))
        return {
          ...invoice,
          payment_status: paymentStatus,
          // Only an issued invoice with money still owed can be overdue.
          days_overdue: paymentStatus === 'paid' || ['draft', 'cancelled', 'paid'].includes(invoice.status) ? 0 : daysOverdue
        }
      })
      const filteredInvoices = enhancedInvoices

      if (seq !== fetchSeq.current) return
      setInvoices(filteredInvoices)
      
    } catch (err) {
      console.error('Error fetching invoices:', err)
      setError('Failed to load invoices')
    } finally {
      if (seq === fetchSeq.current) setLoading(false)
    }
  }
  
  // Reuses the offline-aware repository helper, which queries `customers` by seller_id
  // and orders by business_name. The previous version filtered by company_id and
  // ordered by `name` — neither column exists on the deployed customers table, so
  // PostgREST returned an empty `{}` error and the list was always empty.
  const fetchCustomers = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const rows = await fetchCustomersOnline(user.id)
      setCustomers(rows as unknown as ERPCustomer[])
    } catch (err) {
      console.error('Error fetching customers:', err)
    }
  }
  
  const handleDeleteInvoice = async () => {
    if (!selectedInvoice) return
    
    try {
      const { error } = await supabase
        .from('invoices')
        .delete()
        .eq('id', selectedInvoice.id)
      
      if (error) throw error
      
      setDeleteDialogOpen(false)
      setSelectedInvoice(null)
      fetchInvoices()
      
    } catch (err) {
      console.error('Error deleting invoice:', err)
      setError('Failed to delete invoice')
    }
  }
  
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft': return 'default'
      case 'sent': return 'info'
      case 'paid': return 'success'
      case 'cancelled': return 'error'
      default: return 'default'
    }
  }
  
  const getPaymentStatusColor = (status: string) => {
    switch (status) {
      case 'paid': return 'success'
      case 'partial': return 'warning'
      case 'overdue': return 'error'
      case 'pending': return 'default'
      default: return 'default'
    }
  }
  
  const getPaymentStatusIcon = (status: string) => {
    switch (status) {
      case 'paid': return <CheckCircle />
      case 'partial': return <Schedule />
      case 'overdue': return <Warning />
      case 'pending': return <Pending />
      default: return <Pending />
    }
  }
  
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR'
    }).format(amount)
  }
  
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }
  
  const handleFilterChange = (key: keyof InvoiceFilters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }))
    setPage(0)
  }
  
  const clearFilters = () => {
    setFilters({
      search: '',
      status: '',
      paymentStatus: '',
      customer: '',
      dateFrom: '',
      dateTo: ''
    })
    setPage(0)
  }

  const handlePrintInvoice = async (template = 'modern') => {
    if (!selectedInvoice) {
      console.error('No invoice selected for printing')
      return
    }
    
    
    try {
      // Fetch complete invoice data with items and company
      const { data: invoiceData, error } = await supabase
        .from('invoices')
        .select(`
          *,
          customer:customers(*),
          invoice_items(*)
        `)
        .eq('id', selectedInvoice.id)
        .single()
      
      if (error) {
        console.error('Database error:', error)
        throw error
      }
      
      
      // Create a new window for printing
      const printWindow = window.open('', '_blank')
      if (!printWindow) {
        console.error('Failed to open print window - popup blocked?')
        alert('Please allow popups for this site to enable printing')
        return
      }
      
      
      // Generate print HTML with selected template
      const printHTML = generateInvoicePrintHTML(invoiceData, false, template)
      
      
      printWindow.document.write(printHTML)
      printWindow.document.close()
      
      // Wait for content to load then print
      setTimeout(() => {
        printWindow.print()
        // Don't close immediately to allow user to see the content
        setTimeout(() => printWindow.close(), 1000)
      }, 500)
      
    } catch (err) {
      console.error('Error printing invoice:', err)
      setError('Failed to print invoice: ' + (err as Error).message)
    }
  }

  const handleDownloadPDF = async (template = 'modern') => {
    if (!selectedInvoice) {
      console.error('No invoice selected for PDF generation')
      return
    }
    
    
    try {
      // Fetch complete invoice data with items and company
      const { data: invoiceData, error } = await supabase
        .from('invoices')
        .select(`
          *,
          customer:customers(*),
          invoice_items(*)
        `)
        .eq('id', selectedInvoice.id)
        .single()
      
      if (error) {
        console.error('Database error:', error)
        throw error
      }
      
      
      // Generate PDF using browser's print to PDF functionality
      const printWindow = window.open('', '_blank')
      if (!printWindow) {
        console.error('Failed to open PDF window - popup blocked?')
        alert('Please allow popups for this site to enable PDF generation')
        return
      }
      
      
      const printHTML = generateInvoicePrintHTML(invoiceData, true, template)
      
      
      printWindow.document.write(printHTML)
      printWindow.document.close()
      
      // Add instructions for PDF generation
      setTimeout(() => {
        // Add a message to the PDF window
        const messageDiv = printWindow.document.createElement('div')
        messageDiv.innerHTML = `
          <div style="position: fixed; top: 10px; right: 10px; background: #2196f3; color: white; padding: 10px 15px; border-radius: 5px; z-index: 9999; font-family: Arial; font-size: 14px; box-shadow: 0 2px 10px rgba(0,0,0,0.2);">
            💡 Press Ctrl+P and select "Save as PDF" to download
          </div>
        `
        printWindow.document.body.appendChild(messageDiv)
        
        // Auto-trigger print dialog after a short delay
        setTimeout(() => {
          printWindow.print()
        }, 1000)
      }, 500)
      
    } catch (err) {
      console.error('Error generating PDF:', err)
      setError('Failed to generate PDF: ' + (err as Error).message)
    }
  }

  const handleTemplateSelection = (action: 'print' | 'pdf') => {
    setTemplateDialogOpen(true)
    // Store the action for later use
    setSelectedInvoice({...selectedInvoice, pendingAction: action} as any)
  }

  const executeTemplateAction = () => {
    if (!selectedInvoice) return
    
    if ((selectedInvoice as any).pendingAction === 'print') {
      handlePrintInvoice(selectedTemplate)
    } else if ((selectedInvoice as any).pendingAction === 'pdf') {
      handleDownloadPDF(selectedTemplate)
    }
    
    setTemplateDialogOpen(false)
    setActionMenuAnchor(null)
  }

  const generateInvoicePrintHTML = (invoice: any, isPDF = false, template = 'modern') => {
    const items = invoice.invoice_items || [];
    // Normalize the joined customer to the fields these templates reference. The
    // deployed customers table uses business_name / phone_number (not name / phone), so
    // alias them here rather than rewriting all three template blocks. address is jsonb
    // and has no flat city/postal_code, so those simply render empty.
    const rawCustomer = invoice.customer || {};
    const customer: any = {
      ...rawCustomer,
      name: rawCustomer.business_name ?? rawCustomer.name ?? '',
      phone: rawCustomer.phone_number ?? rawCustomer.phone ?? '',
      email: rawCustomer.email ?? '',
      address:
        typeof rawCustomer.address === 'string'
          ? rawCustomer.address
          : rawCustomer.location_address ?? '',
    };
    // There is no companies table: the seller's business details live in seller_details
    // and are loaded by AuthContext.
    const company: any = {
      name: sellerDetails?.business_name ?? '',
      gst_number: sellerDetails?.gst_number ?? '',
      address: sellerDetails?.location_address ?? '',
      phone: (user as any)?.phone_number ?? '',
      email: '',
    };
    let companyAddress = {};
    try {
      companyAddress = company.address ? (typeof company.address === 'string' ? JSON.parse(company.address) : company.address) : {};
    } catch (error) {
      companyAddress = {};
    }
    if (sellerDetails?.address && typeof sellerDetails.address === 'object') {
      const a: any = sellerDetails.address;
      companyAddress = { ...a, postal_code: a.postal_code ?? a.pincode };
    }
    
    const getTemplateStyles = () => {
      switch (template) {
        case 'classic':
          return `
            body {
              font-family: 'Times New Roman', serif;
              margin: 0;
              padding: 30px;
              color: #000;
              line-height: 1.6;
            }
            .invoice-header {
              text-align: center;
              margin-bottom: 40px;
              border-bottom: 3px double #000;
              padding-bottom: 20px;
            }
            .invoice-title {
              font-size: 36px;
              font-weight: bold;
              margin-bottom: 10px;
              text-decoration: underline;
            }
            .company-info {
              margin-bottom: 20px;
            }
            .invoice-details {
              display: flex;
              justify-content: space-between;
              margin: 30px 0;
            }
            .section-title {
              font-size: 18px;
              font-weight: bold;
              margin-bottom: 15px;
              text-decoration: underline;
            }
            .customer-info {
              border: 2px solid #000;
              padding: 20px;
              margin: 20px 0;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 20px 0;
              border: 2px solid #000;
            }
            th, td {
              padding: 12px;
              text-align: left;
              border: 1px solid #000;
            }
            th {
              background-color: #f0f0f0;
              font-weight: bold;
            }
            .total-section {
              margin-top: 30px;
              border-top: 2px solid #000;
              padding-top: 20px;
            }
            .grand-total {
              font-size: 20px;
              font-weight: bold;
              border: 2px solid #000;
              padding: 15px;
              background-color: #f9f9f9;
            }
          `
        case 'minimal':
          return `
            body {
              font-family: 'Helvetica Neue', Arial, sans-serif;
              margin: 0;
              padding: 40px;
              color: #333;
              line-height: 1.5;
            }
            .invoice-header {
              margin-bottom: 50px;
            }
            .invoice-title {
              font-size: 24px;
              font-weight: 300;
              margin-bottom: 30px;
              color: #666;
            }
            .invoice-details {
              display: flex;
              justify-content: space-between;
              margin: 40px 0;
            }
            .section-title {
              font-size: 14px;
              font-weight: 600;
              margin-bottom: 10px;
              color: #666;
              text-transform: uppercase;
              letter-spacing: 1px;
            }
            .customer-info {
              padding: 0;
              margin: 20px 0;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 30px 0;
            }
            th, td {
              padding: 15px 0;
              text-align: left;
              border-bottom: 1px solid #eee;
            }
            th {
              font-weight: 600;
              color: #666;
              font-size: 12px;
              text-transform: uppercase;
              letter-spacing: 1px;
            }
            .total-section {
              margin-top: 40px;
              padding-top: 20px;
            }
            .grand-total {
              font-size: 18px;
              font-weight: 600;
              padding-top: 15px;
              border-top: 2px solid #333;
            }
          `
        default: // modern
          return `
            body {
              font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
              margin: 0;
              padding: 20px;
              color: #333;
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              min-height: 100vh;
            }
            .invoice-container {
              background: white;
              border-radius: 15px;
              box-shadow: 0 20px 40px rgba(0,0,0,0.1);
              padding: 40px;
              max-width: 800px;
              margin: 0 auto;
            }
            .invoice-header {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              margin-bottom: 40px;
              padding-bottom: 30px;
              border-bottom: 3px solid #667eea;
              position: relative;
            }
            .invoice-header::after {
              content: '';
              position: absolute;
              bottom: -3px;
              left: 0;
              width: 100px;
              height: 3px;
              background: #764ba2;
            }
            .invoice-title {
              font-size: 32px;
              font-weight: 700;
              background: linear-gradient(135deg, #667eea, #764ba2);
              -webkit-background-clip: text;
              -webkit-text-fill-color: transparent;
              margin-bottom: 15px;
            }
            .company-info {
              flex: 1;
            }
            .invoice-info {
              text-align: right;
              flex: 1;
              background: linear-gradient(135deg, #f8f9ff, #e8ecff);
              padding: 20px;
              border-radius: 10px;
              border-left: 4px solid #667eea;
            }
            .section {
              margin-bottom: 30px;
            }
            .section-title {
              font-size: 18px;
              font-weight: 600;
              margin-bottom: 15px;
              color: #667eea;
              position: relative;
              padding-left: 20px;
            }
            .section-title::before {
              content: '';
              position: absolute;
              left: 0;
              top: 50%;
              transform: translateY(-50%);
              width: 4px;
              height: 20px;
              background: linear-gradient(135deg, #667eea, #764ba2);
              border-radius: 2px;
            }
            .customer-info {
              background: linear-gradient(135deg, #f8f9ff, #e8ecff);
              padding: 25px;
              border-radius: 12px;
              border: 1px solid #e0e7ff;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 20px;
              border-radius: 10px;
              overflow: hidden;
              box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            }
            th, td {
              padding: 15px;
              text-align: left;
            }
            th {
              background: linear-gradient(135deg, #667eea, #764ba2);
              color: white;
              font-weight: 600;
              font-size: 14px;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            tr:nth-child(even) {
              background-color: #f8f9ff;
            }
            tr:hover {
              background-color: #e8ecff;
            }
            .amount {
              text-align: right;
              font-weight: 600;
            }
            .total-section {
              margin-top: 30px;
              background: linear-gradient(135deg, #f8f9ff, #e8ecff);
              padding: 25px;
              border-radius: 12px;
              border: 1px solid #e0e7ff;
            }
            .total-row {
              display: flex;
              justify-content: space-between;
              margin: 8px 0;
              padding: 8px 0;
            }
            .total-label {
              font-weight: 600;
            }
            .grand-total {
              font-size: 20px;
              font-weight: 700;
              border-top: 2px solid #667eea;
              padding-top: 15px;
              margin-top: 15px;
              color: #667eea;
            }
            .footer {
              margin-top: 50px;
              text-align: center;
              padding: 25px;
              background: linear-gradient(135deg, #667eea, #764ba2);
              color: white;
              border-radius: 12px;
              font-size: 14px;
            }
            @media print {
              body { 
                margin: 0; 
                background: white !important;
                -webkit-print-color-adjust: exact;
              }
              .invoice-container {
                box-shadow: none;
                border-radius: 0;
              }
              .no-print { display: none; }
            }
          `
      }
    }
    
    const renderContent = () => {
      if (template === 'classic') {
        return `
          <div class="invoice-header">
            <div class="invoice-title">INVOICE</div>
            <div class="company-info">
              <div><strong>${esc(company.name || 'Company Name')}</strong></div>
              <div>${esc((companyAddress as any)?.street || company.address || 'Company Address')}</div>
              <div>${esc((companyAddress as any)?.city || 'City')}, ${esc((companyAddress as any)?.state || 'State')} ${esc((companyAddress as any)?.postal_code || 'Postal Code')}</div>
              <div>Phone: ${esc(company.phone || 'N/A')}</div>
              <div>Email: ${esc(company.email || 'N/A')}</div>
              <div>GST: ${esc(company.gst_number || company.tax_id || 'N/A')}</div>
            </div>
          </div>
          
          <div class="invoice-details">
            <div>
              <div><strong>Invoice Number:</strong> ${esc(invoice.invoice_number)}</div>
              <div><strong>Invoice Date:</strong> ${esc(formatDate(invoice.invoice_date))}</div>
              ${invoice.due_date ? `<div><strong>Due Date:</strong> ${esc(formatDate(invoice.due_date))}</div>` : ''}
            </div>
            <div>
              <div><strong>Status:</strong> ${esc(invoice.status.toUpperCase())}</div>
            </div>
          </div>
          
          <div class="section">
            <div class="section-title">BILL TO:</div>
            <div class="customer-info">
              <div><strong>${esc(customer.name || 'N/A')}</strong></div>
              ${customer.email ? `<div>Email: ${esc(customer.email)}</div>` : ''}
              ${customer.phone ? `<div>Phone: ${esc(customer.phone)}</div>` : ''}
              ${customer.address ? `<div>${esc(customer.address)}</div>` : ''}
              ${customer.city ? `<div>${esc(customer.city)}, ${esc(customer.state || '')} ${esc(customer.postal_code || '')}</div>` : ''}
            </div>
          </div>
        `
      } else if (template === 'minimal') {
        return `
          <div class="invoice-header">
            <div class="invoice-details">
              <div>
                <div class="invoice-title">Invoice</div>
                <div>${esc(company.name || 'Company Name')}</div>
                <div>${esc(company.email || 'company@email.com')}</div>
              </div>
              <div>
                <div>${esc(invoice.invoice_number)}</div>
                <div>${esc(formatDate(invoice.invoice_date))}</div>
                ${invoice.due_date ? `<div>Due: ${esc(formatDate(invoice.due_date))}</div>` : ''}
              </div>
            </div>
          </div>
          
          <div class="section">
            <div class="section-title">Bill To</div>
            <div class="customer-info">
              <div><strong>${esc(customer.name || 'N/A')}</strong></div>
              ${customer.email ? `<div>${esc(customer.email)}</div>` : ''}
              ${customer.phone ? `<div>${esc(customer.phone)}</div>` : ''}
              ${customer.address ? `<div>${esc(customer.address)}</div>` : ''}
              ${customer.city ? `<div>${esc(customer.city)}, ${esc(customer.state || '')} ${esc(customer.postal_code || '')}</div>` : ''}
            </div>
          </div>
        `
      } else {
        return `
          <div class="invoice-header">
            <div class="company-info">
              <div class="invoice-title">INVOICE</div>
              <div><strong>${esc(company.name || 'Company Name')}</strong></div>
              <div>${esc(company.tagline || company.description || 'Your Business Partner')}</div>
              <div>📍 ${esc((companyAddress as any)?.street || company.address || 'Company Address')}, ${esc((companyAddress as any)?.city || 'City')}, ${esc((companyAddress as any)?.state || 'State')} ${esc((companyAddress as any)?.postal_code || 'Postal Code')}</div>
              <div>📞 ${esc(company.phone || 'N/A')} | ✉️ ${esc(company.email || 'company@email.com')}</div>
              <div>🏢 GST: ${esc(company.gst_number || company.tax_id || 'N/A')}</div>
            </div>
            <div class="invoice-info">
              <div><strong>Invoice #:</strong> ${esc(invoice.invoice_number)}</div>
              <div><strong>Date:</strong> ${esc(formatDate(invoice.invoice_date))}</div>
              ${invoice.due_date ? `<div><strong>Due Date:</strong> ${esc(formatDate(invoice.due_date))}</div>` : ''}
              <div><strong>Status:</strong> <span style="padding: 4px 12px; border-radius: 20px; background: ${esc(invoice.status === 'paid' ? '#4caf50' : invoice.status === 'sent' ? '#2196f3' : '#ff9800')}; color: white; font-size: 12px;">${esc(invoice.status.toUpperCase())}</span></div>
            </div>
          </div>
          
          <div class="section">
            <div class="section-title">Bill To</div>
            <div class="customer-info">
              <div><strong>👤 ${esc(customer.name || 'N/A')}</strong></div>
              ${customer.email ? `<div>✉️ ${esc(customer.email)}</div>` : ''}
              ${customer.phone ? `<div>📞 ${esc(customer.phone)}</div>` : ''}
              ${customer.address ? `<div>📍 ${esc(customer.address)}</div>` : ''}
              ${customer.city ? `<div>🏙️ ${esc(customer.city)}, ${esc(customer.state || '')} ${esc(customer.postal_code || '')}</div>` : ''}
            </div>
          </div>
        `
      }
    }
    
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Invoice ${esc(invoice.invoice_number)}</title>
        <meta charset="UTF-8">
        <style>
          ${getTemplateStyles()}
        </style>
      </head>
      <body>
        ${template === 'modern' ? '<div class="invoice-container">' : ''}
        ${renderContent()}
        
        <div class="section">
          <div class="section-title">${esc(template === 'minimal' ? 'Items' : 'Invoice Items')}</div>
          <table>
            <thead>
              <tr>
                <th>Description</th>
                <th>Qty</th>
                <th>Unit Price</th>
                <th>Tax Rate</th>
                <th>Tax Amount</th>
                <th class="amount">Total</th>
              </tr>
            </thead>
            <tbody>
              ${items.map((item: any) => `
                <tr>
                  <td>${esc(item.description || 'N/A')}</td>
                  <td>${esc(item.quantity || 0)}</td>
                  <td class="amount">${esc(formatCurrency(item.unit_price || 0))}</td>
                  <td class="amount">${esc(item.tax_rate || 0)}%</td>
                  <td class="amount">${esc(formatCurrency(item.tax_amount || 0))}</td>
                  <td class="amount"><strong>${esc(formatCurrency(item.total_amount || 0))}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        
        <div class="total-section">
          <div class="total-row">
            <span class="total-label">Subtotal:</span>
            <span>${esc(formatCurrency(invoice.subtotal || 0))}</span>
          </div>
          <div class="total-row">
            <span class="total-label">Tax Amount:</span>
            <span>${esc(formatCurrency(invoice.tax_amount || 0))}</span>
          </div>
          <div class="total-row grand-total">
            <span class="total-label">Total Amount:</span>
            <span>${esc(formatCurrency(invoice.total_amount || 0))}</span>
          </div>
          ${invoice.paid_amount > 0 ? `
            <div class="total-row">
              <span class="total-label">Paid Amount:</span>
              <span style="color: #4caf50;">${esc(formatCurrency(invoice.paid_amount))}</span>
            </div>
            <div class="total-row">
              <span class="total-label">Balance Due:</span>
              <span style="color: ${esc((invoice.total_amount || 0) - (invoice.paid_amount || 0) > 0 ? '#f44336' : '#4caf50')};">${esc(formatCurrency((invoice.total_amount || 0) - (invoice.paid_amount || 0)))}</span>
            </div>
          ` : ''}
        </div>
        
        ${invoice.notes ? `
          <div class="section">
            <div class="section-title">Notes</div>
            <div style="padding: 15px; background: #f9f9f9; border-radius: 8px; border-left: 4px solid #667eea;">${esc(invoice.notes)}</div>
          </div>
        ` : ''}
        
        <div class="footer">
          <p><strong>Thank you for your business!</strong></p>
          <p>For any queries, contact us at contact@dukaaon.in</p>
          ${isPDF ? '<p style="margin-top: 15px; font-size: 12px; opacity: 0.8;">📄 This invoice was generated electronically and is valid without signature.</p>' : ''}
        </div>
        ${template === 'modern' ? '</div>' : ''}
      </body>
      </html>
    `
  }

  if (loading && invoices.length === 0) {
    return (
      <Box>
        <Typography variant="h4" gutterBottom>Invoices</Typography>
        <LinearProgress />
        <Typography sx={{ mt: 2 }}>Loading invoices...</Typography>
      </Box>
    )
  }

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h4" gutterBottom>
            Invoices
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage customer invoices and track payments
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<Download />}
            onClick={handleExport}
            disabled={exporting}
          >
            Export
          </Button>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => router.push('/erp/accounting/invoices/new')}
          >
            New Invoice
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={2}>
              <TextField
                fullWidth
                placeholder="Search invoices..."
                value={filters.search}
                onChange={(e) => handleFilterChange('search', e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search />
                    </InputAdornment>
                  )
                }}
              />
            </Grid>
            <Grid item xs={12} md={1.5}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={filters.status}
                  onChange={(e) => handleFilterChange('status', e.target.value)}
                  label="Status"
                >
                  <MenuItem value="">All Status</MenuItem>
                  <MenuItem value="draft">Draft</MenuItem>
                  <MenuItem value="sent">Sent</MenuItem>
                  <MenuItem value="paid">Paid</MenuItem>
                  <MenuItem value="cancelled">Cancelled</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={1.5}>
              <FormControl fullWidth>
                <InputLabel>Payment</InputLabel>
                <Select
                  value={filters.paymentStatus}
                  onChange={(e) => handleFilterChange('paymentStatus', e.target.value)}
                  label="Payment"
                >
                  <MenuItem value="">All Payments</MenuItem>
                  <MenuItem value="paid">Paid</MenuItem>
                  <MenuItem value="partial">Partial</MenuItem>
                  <MenuItem value="overdue">Overdue</MenuItem>
                  <MenuItem value="pending">Pending</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={2}>
              <FormControl fullWidth>
                <InputLabel>Customer</InputLabel>
                <Select
                  value={filters.customer}
                  onChange={(e) => handleFilterChange('customer', e.target.value)}
                  label="Customer"
                >
                  <MenuItem value="">All Customers</MenuItem>
                  {customers.map((customer) => (
                    <MenuItem key={customer.id} value={customer.id}>
                      {(customer as any).business_name ?? (customer as any).name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={1.5}>
              <TextField
                fullWidth
                label="From Date"
                type="date"
                value={filters.dateFrom}
                onChange={(e) => handleFilterChange('dateFrom', e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} md={1.5}>
              <TextField
                fullWidth
                label="To Date"
                type="date"
                value={filters.dateTo}
                onChange={(e) => handleFilterChange('dateTo', e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} md={1}>
              <Button
                variant="outlined"
                startIcon={<FilterList />}
                onClick={clearFilters}
                fullWidth
              >
                Clear
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Invoices Table */}
      <Card>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Invoice #</TableCell>
                <TableCell>Customer</TableCell>
                <TableCell>Date</TableCell>
                <TableCell>Due Date</TableCell>
                <TableCell>Amount</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Payment</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {invoices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} align="center" sx={{ py: 8 }}>
                    <Box sx={{ textAlign: 'center' }}>
                      <Typography variant="h6" color="text.secondary" gutterBottom>
                        No invoices found
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                        {loading ? 'Loading invoices...' : 'Get started by creating your first invoice or adding sample data for testing.'}
                      </Typography>
                      {!loading && (
                        <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', flexWrap: 'wrap' }}>
                          <Button
                            variant="contained"
                            startIcon={<Add />}
                            onClick={() => router.push('/erp/accounting/invoices/new')}
                          >
                            Create Invoice
                          </Button>
                          <Button
                            variant="outlined"
                            onClick={() => {
                              // Show instructions for adding sample data
                              alert('To add sample data:\n\n1. Go to Supabase Dashboard > SQL Editor\n2. Copy content from insert-sample-data.sql\n3. Run the script\n\nOr check SETUP_SAMPLE_DATA.md for detailed instructions.')
                            }}
                          >
                            Add Sample Data
                          </Button>
                        </Box>
                      )}
                    </Box>
                  </TableCell>
                </TableRow>
              ) : (
                invoices.map((invoice) => (
                  <TableRow key={invoice.id} hover>
                  <TableCell>
                    <Box>
                      <Typography variant="subtitle2">
                        {invoice.invoice_number}
                      </Typography>
                      {invoice.reverses_invoice_id && (
                        <Typography variant="caption" color="text.secondary">
                          Credit note
                        </Typography>
                      )}

                    </Box>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ mr: 2, bgcolor: 'primary.light' }}>
                        <Person />
                      </Avatar>
                      <Box>
                        <Typography variant="subtitle2">
                          {(invoice.customer as any)?.business_name || (invoice.customer as any)?.name || (invoice as any).buyer_name || (invoice.customer_id ? 'Unknown customer' : 'Walk-in customer')}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {invoice.customer?.email}
                        </Typography>
                      </Box>
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <CalendarToday sx={{ mr: 1, fontSize: 16, color: 'text.secondary' }} />
                      <Typography variant="body2">
                        {formatDate(invoice.invoice_date)}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell>
                    {invoice.due_date ? (
                      <Box>
                        <Typography variant="body2">
                          {formatDate(invoice.due_date)}
                        </Typography>
                        {(invoice.days_overdue ?? 0) > 0 && (
                          <Typography variant="caption" color="error">
                            {invoice.days_overdue} days overdue
                          </Typography>
                        )}
                      </Box>
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        No due date
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Box>
                      <Typography variant="subtitle2">
                        {formatCurrency(invoice.total_amount || 0)}
                      </Typography>
                      {Number(invoice.paid_amount || 0) > 0 && (
                        <Typography variant="body2" color="text.secondary">
                          Paid: {formatCurrency(invoice.paid_amount)}
                        </Typography>
                      )}
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={invoice.status}
                      size="small"
                      color={getStatusColor(invoice.status) as any}
                      sx={{ textTransform: 'capitalize' }}
                    />
                  </TableCell>
                  <TableCell>
                    {invoice.reverses_invoice_id ? (
                      <Chip label="Credit note" size="small" variant="outlined" />
                    ) : (
                    <Chip
                      label={invoice.payment_status}
                      size="small"
                      color={getPaymentStatusColor(invoice.payment_status || 'pending') as any}
                      icon={getPaymentStatusIcon(invoice.payment_status || 'pending')}
                      sx={{ textTransform: 'capitalize' }}
                    />
                    )}
                  </TableCell>
                  <TableCell align="right">
                    <IconButton
                      onClick={(e) => {
                        setActionMenuAnchor(e.currentTarget)
                        setSelectedInvoiceId(invoice.id)
                        setSelectedInvoice(invoice)
                      }}
                    >
                      <MoreVert />
                    </IconButton>
                  </TableCell>
                </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        
        <TablePagination
          component="div"
          count={totalCount}
          page={page}
          onPageChange={(_, newPage) => setPage(newPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10))
            setPage(0)
          }}
          rowsPerPageOptions={[5, 10, 25, 50]}
        />
      </Card>

      {/* Action Menu */}
      <Menu
        anchorEl={actionMenuAnchor}
        open={Boolean(actionMenuAnchor)}
        onClose={() => setActionMenuAnchor(null)}
      >
        {/* "View Details" and "Edit Invoice" linked to pages that do not exist (404).
            An issued GST invoice is corrected with a credit note, not edited. */}
        {/* One renderer for print, PDF and share: the bill as issued, with its design. */}
        <MenuItem
          onClick={() => {
            setBillOpen(true)
            setActionMenuAnchor(null)
          }}
        >
          <ListItemIcon><Print /></ListItemIcon>
          <ListItemText>Print, PDF or share</ListItemText>
        </MenuItem>
        {selectedInvoice && (selectedInvoice as any).invoice_type !== 'purchase' && !['draft', 'cancelled'].includes(selectedInvoice.status) && (
          <MenuItem
            onClick={() => {
              setProfitOpen(true)
              setActionMenuAnchor(null)
            }}
          >
            <ListItemIcon><TrendingUp /></ListItemIcon>
            <ListItemText>View profit</ListItemText>
          </MenuItem>
        )}
        {/* "Email Customer" was a TODO that did nothing; removed until it is wired. */}
        {selectedInvoice && !selectedInvoice.reverses_invoice_id &&
          !['draft', 'cancelled', 'paid'].includes(selectedInvoice.status) && (
          <MenuItem
            onClick={() => {
              setPaymentOpen(true)
              setActionMenuAnchor(null)
            }}
          >
            <ListItemIcon><Payment /></ListItemIcon>
            <ListItemText>Record Payment</ListItemText>
          </MenuItem>
        )}
        {selectedInvoice && !selectedInvoice.reverses_invoice_id &&
          !['draft', 'cancelled'].includes(selectedInvoice.status) && (
          <MenuItem
            onClick={() => {
              setCreditNoteOpen(true)
              setActionMenuAnchor(null)
            }}
          >
            <ListItemIcon><AssignmentReturn /></ListItemIcon>
            <ListItemText>Create credit note</ListItemText>
          </MenuItem>
        )}
        <Divider />
        {/* erp_cancel_invoice refuses invoices with payments or credit notes. */}
        {selectedInvoice && !selectedInvoice.reverses_invoice_id &&
          !['draft', 'cancelled'].includes(selectedInvoice.status) &&
          !(Number(selectedInvoice.paid_amount || 0) > 0) &&
          !(Number(selectedInvoice.credited_amount || 0) > 0) && (
          <MenuItem
            onClick={() => {
              setCancelOpen(true)
              setActionMenuAnchor(null)
            }}
            sx={{ color: 'error.main' }}
          >
            <ListItemIcon><Block color="error" /></ListItemIcon>
            <ListItemText>Cancel invoice</ListItemText>
          </MenuItem>
        )}
        {/* Only drafts can be deleted (enforced by a DB trigger); issued invoices are cancelled. */}
        <MenuItem
          disabled={selectedInvoice?.status !== 'draft'}
          onClick={() => {
            setDeleteDialogOpen(true)
            setActionMenuAnchor(null)
          }}
          sx={{ color: 'error.main' }}
        >
          <ListItemIcon><Delete color="error" /></ListItemIcon>
          <ListItemText>Delete draft</ListItemText>
        </MenuItem>
      </Menu>

      <RecordPaymentDialog
        open={paymentOpen}
        invoice={
          selectedInvoice
            ? {
                id: selectedInvoice.id,
                invoice_number: selectedInvoice.invoice_number,
                balance: Math.max(
                  0,
                  Number((selectedInvoice as any).balance_amount ??
                    (Number(selectedInvoice.total_amount || 0) - Number(selectedInvoice.paid_amount || 0) - Number((selectedInvoice as any).credited_amount || 0)))
                ),
              }
            : null
        }
        onClose={() => setPaymentOpen(false)}
        onRecorded={() => fetchInvoices()}
      />
      <BillActionsDialog
        open={billOpen}
        sellerId={user?.id || ''}
        invoice={selectedInvoice ? {
          id: selectedInvoice.id,
          invoice_number: selectedInvoice.invoice_number,
          total_amount: Math.abs(Number(selectedInvoice.total_amount || 0)),
          customer_name: (selectedInvoice.customer as any)?.business_name ?? null,
          customer_phone: (selectedInvoice.customer as any)?.phone_number ?? null,
          seller_name: sellerDetails?.business_name ?? null,
        } : null}
        onClose={() => setBillOpen(false)}
      />
      <InvoiceProfitDialog
        open={profitOpen}
        sellerId={user?.id || ''}
        invoice={selectedInvoice ? { id: (selectedInvoice as any).reverses_invoice_id || selectedInvoice.id, invoice_number: selectedInvoice.invoice_number } : null}
        onClose={() => setProfitOpen(false)}
      />
      <CreditNoteDialog
        open={creditNoteOpen}
        invoice={selectedInvoice ? { id: selectedInvoice.id, invoice_number: selectedInvoice.invoice_number } : null}
        onClose={() => setCreditNoteOpen(false)}
        onCreated={() => fetchInvoices()}
      />

      <CancelInvoiceDialog
        open={cancelOpen}
        invoice={selectedInvoice ? { id: selectedInvoice.id, invoice_number: selectedInvoice.invoice_number } : null}
        onClose={() => setCancelOpen(false)}
        onCancelled={() => fetchInvoices()}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Delete Invoice</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete invoice &quot;{selectedInvoice?.invoice_number}&quot;? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleDeleteInvoice} color="error" variant="contained">
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Template Selection Dialog */}
      <Dialog open={templateDialogOpen} onClose={() => setTemplateDialogOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle>Select Invoice Template</DialogTitle>
        <DialogContent>
          <Grid container spacing={3} sx={{ mt: 1 }}>
            <Grid item xs={12} md={4}>
              <Card 
                sx={{ 
                  cursor: 'pointer', 
                  border: selectedTemplate === 'modern' ? 3 : 1,
                  borderColor: selectedTemplate === 'modern' ? 'primary.main' : 'divider',
                  transition: 'all 0.3s ease',
                  '&:hover': {
                    transform: 'translateY(-4px)',
                    boxShadow: 3
                  }
                }}
                onClick={() => setSelectedTemplate('modern')}
              >
                <Box sx={{ p: 2, bgcolor: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white', minHeight: 120 }}>
                  <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 1 }}>🏢 INVOICE</Typography>
                  <Typography variant="body2" sx={{ opacity: 0.9 }}>Dukaaon Business Solutions</Typography>
                  <Typography variant="caption" sx={{ opacity: 0.8 }}>Invoice #INV-001</Typography>
                  <Box sx={{ mt: 2, p: 1, bgcolor: 'rgba(255,255,255,0.1)', borderRadius: 1 }}>
                    <Typography variant="caption">💰 Total: ₹1,000.00</Typography>
                  </Box>
                </Box>
                <CardContent>
                  <Typography variant="h6" gutterBottom color="primary">Modern Template</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Gradient design with card-style layout, emoji icons, and modern typography
                  </Typography>
                  <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
                    <Chip label="Gradient" size="small" color="primary" variant="outlined" />
                    <Chip label="Modern" size="small" color="secondary" variant="outlined" />
                  </Box>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={4}>
              <Card 
                sx={{ 
                  cursor: 'pointer', 
                  border: selectedTemplate === 'classic' ? 3 : 1,
                  borderColor: selectedTemplate === 'classic' ? 'primary.main' : 'divider',
                  transition: 'all 0.3s ease',
                  '&:hover': {
                    transform: 'translateY(-4px)',
                    boxShadow: 3
                  }
                }}
                onClick={() => setSelectedTemplate('classic')}
              >
                <Box sx={{ p: 2, bgcolor: '#f8f9fa', border: '3px double #333', minHeight: 120 }}>
                  <Typography variant="h5" sx={{ fontFamily: 'serif', textAlign: 'center', fontWeight: 'bold', mb: 1 }}>INVOICE</Typography>
                  <Typography variant="body2" sx={{ textAlign: 'center', fontFamily: 'serif' }}>DUKAAON BUSINESS SOLUTIONS</Typography>
                  <Typography variant="caption" sx={{ display: 'block', textAlign: 'center', mt: 1 }}>Invoice #INV-001</Typography>
                  <Box sx={{ mt: 2, textAlign: 'center', p: 1, border: '1px solid #333' }}>
                    <Typography variant="caption" sx={{ fontFamily: 'serif' }}>Total: ₹1,000.00</Typography>
                  </Box>
                </Box>
                <CardContent>
                  <Typography variant="h6" gutterBottom color="primary">Classic Template</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Traditional business layout with serif fonts and formal double borders
                  </Typography>
                  <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
                    <Chip label="Traditional" size="small" color="primary" variant="outlined" />
                    <Chip label="Formal" size="small" color="secondary" variant="outlined" />
                  </Box>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={4}>
              <Card 
                sx={{ 
                  cursor: 'pointer', 
                  border: selectedTemplate === 'minimal' ? 3 : 1,
                  borderColor: selectedTemplate === 'minimal' ? 'primary.main' : 'divider',
                  transition: 'all 0.3s ease',
                  '&:hover': {
                    transform: 'translateY(-4px)',
                    boxShadow: 3
                  }
                }}
                onClick={() => setSelectedTemplate('minimal')}
              >
                <Box sx={{ p: 3, bgcolor: '#ffffff', minHeight: 120, borderBottom: '1px solid #e0e0e0' }}>
                  <Typography variant="h6" sx={{ fontWeight: 300, mb: 2, color: '#333' }}>Invoice</Typography>
                  <Typography variant="body2" sx={{ color: '#666', mb: 1 }}>Dukaaon Business Solutions</Typography>
                  <Typography variant="caption" sx={{ color: '#999' }}>INV-001</Typography>
                  <Box sx={{ mt: 3, pt: 1, borderTop: '1px solid #f0f0f0' }}>
                    <Typography variant="body2" sx={{ color: '#333', fontWeight: 500 }}>₹1,000.00</Typography>
                  </Box>
                </Box>
                <CardContent>
                  <Typography variant="h6" gutterBottom color="primary">Minimal Template</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Clean typography with ample whitespace and subtle color schemes
                  </Typography>
                  <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
                    <Chip label="Clean" size="small" color="primary" variant="outlined" />
                    <Chip label="Simple" size="small" color="secondary" variant="outlined" />
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTemplateDialogOpen(false)}>Cancel</Button>
          <Button 
            onClick={executeTemplateAction} 
            variant="contained"
            disabled={!selectedTemplate}
            startIcon={selectedInvoice && (selectedInvoice as any).pendingAction === 'print' ? <Print /> : <Download />}
          >
            {selectedInvoice && (selectedInvoice as any).pendingAction === 'print' ? 'Print Invoice' : 'Download PDF'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Floating Action Button */}
      <Fab
        color="primary"
        sx={{ position: 'fixed', bottom: 16, right: 16 }}
        onClick={() => router.push('/erp/accounting/invoices/new')}
      >
        <Add />
      </Fab>
    </Box>
  )
}