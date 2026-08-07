// @ts-nocheck
'use client';

import React, { useState } from 'react';
import {
    Box,
    Card,
    CardContent,
    CardMedia,
    CardActions,
    Typography,
    Button,
    Grid,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Chip,
    IconButton,
    TextField,
    FormControl,
    InputLabel,
    Select,
    MenuItem,
    Tabs,
    Tab,
    Divider,
    Paper,
    LinearProgress,
    Alert,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    FormControlLabel,
    Switch,
} from '@mui/material';
import {
    ArrowBack,
    Visibility,
    Edit,
    Star,
    StarBorder,
    Download,
    ContentCopy,
    Check,
    Palette,
    TextFields,
    GridOn,
    Settings,
    Receipt,
    LocalShipping,
    AccountBalance,
    QrCode,
} from '@mui/icons-material';
import { useRouter } from 'next/navigation';
import { MainLayout } from '@/components/layout';
import {
    INVOICE_TEMPLATES,
    InvoiceTemplateConfig,
    InvoiceTemplateType,
    getTemplatesByType,
    DEFAULT_TEMPLATE_SETTINGS
} from '@/lib/services/erp/invoice-templates';
import { toast } from 'react-hot-toast';

// Template type labels
const TYPE_LABELS: Record<InvoiceTemplateType, string> = {
    tax_invoice: 'Tax Invoice',
    proforma_invoice: 'Proforma',
    export_invoice: 'Export',
    retail_invoice: 'Retail/POS',
    credit_note: 'Credit Note',
    debit_note: 'Debit Note',
    delivery_challan: 'Challan',
    receipt: 'Receipt',
};

// Mock invoice data for preview
const PREVIEW_DATA = {
    company: {
        name: 'ABC Trading Company',
        address: '123 Business Street, Mumbai, Maharashtra - 400001',
        phone: '+91 98765 43210',
        email: 'sales@abctrading.com',
        gst: '27AABCU9603R1ZM',
        logo: null,
    },
    customer: {
        name: 'XYZ Retail Shop',
        address: '456 Market Road, Pune, Maharashtra - 411001',
        phone: '+91 87654 32109',
        gst: '27AABCX9603R1ZM',
    },
    invoice: {
        number: 'INV2501001',
        date: '2025-01-10',
        dueDate: '2025-02-09',
        items: [
            { description: 'Product A - Premium Quality', hsn: '8471', qty: 10, unit: 'Nos', rate: 1500, tax: 18, amount: 17700 },
            { description: 'Product B - Standard', hsn: '8472', qty: 25, unit: 'Nos', rate: 800, tax: 18, amount: 23600 },
            { description: 'Product C - Economy', hsn: '8473', qty: 50, unit: 'Nos', rate: 350, tax: 12, amount: 19600 },
        ],
        subtotal: 45250,
        cgst: 4072.50,
        sgst: 4072.50,
        total: 53395,
    },
};

export default function InvoiceTemplatesPage() {
    const router = useRouter();
    const [selectedType, setSelectedType] = useState<InvoiceTemplateType | 'all'>('all');
    const [selectedTemplate, setSelectedTemplate] = useState<InvoiceTemplateConfig | null>(null);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [editOpen, setEditOpen] = useState(false);
    const [tabValue, setTabValue] = useState(0);

    // Editable settings for the selected template
    const [editSettings, setEditSettings] = useState(DEFAULT_TEMPLATE_SETTINGS);

    // Get filtered templates
    const filteredTemplates = selectedType === 'all'
        ? INVOICE_TEMPLATES
        : getTemplatesByType(selectedType);

    // Handle template selection for preview
    const handlePreview = (template: InvoiceTemplateConfig) => {
        setSelectedTemplate(template);
        setPreviewOpen(true);
    };

    // Handle template edit
    const handleEdit = (template: InvoiceTemplateConfig) => {
        setSelectedTemplate(template);
        setEditSettings(template.settings);
        setEditOpen(true);
    };

    // Handle set as default
    const handleSetDefault = (template: InvoiceTemplateConfig) => {
        toast.success(`${template.name} set as default template`);
    };

    // Handle duplicate template
    const handleDuplicate = (template: InvoiceTemplateConfig) => {
        toast.success(`Template duplicated as "${template.name} (Copy)"`);
    };

    // Save edited template
    const handleSaveEdit = () => {
        toast.success('Template settings saved successfully');
        setEditOpen(false);
    };

    // Get template preview color based on primary color
    const getPreviewGradient = (color: string) => {
        return `linear-gradient(135deg, ${color}22 0%, ${color}11 100%)`;
    };

    return (
        <MainLayout>
            <Box sx={{ p: 3 }}>
                {/* Header */}
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <IconButton onClick={() => router.back()}>
                            <ArrowBack />
                        </IconButton>
                        <Box>
                            <Typography variant="h5">Invoice Templates</Typography>
                            <Typography variant="body2" color="text.secondary">
                                Choose and customize invoice templates for your business
                            </Typography>
                        </Box>
                    </Box>
                    <Button variant="contained" startIcon={<Receipt />}>
                        Create Custom Template
                    </Button>
                </Box>

                {/* Filter Tabs */}
                <Paper sx={{ mb: 3 }}>
                    <Tabs
                        value={selectedType}
                        onChange={(_, v) => setSelectedType(v)}
                        variant="scrollable"
                        scrollButtons="auto"
                    >
                        <Tab label="All Templates" value="all" />
                        <Tab label="Tax Invoice" value="tax_invoice" />
                        <Tab label="Proforma" value="proforma_invoice" />
                        <Tab label="Export" value="export_invoice" />
                        <Tab label="Retail/POS" value="retail_invoice" />
                        <Tab label="Credit Note" value="credit_note" />
                        <Tab label="Delivery Challan" value="delivery_challan" />
                    </Tabs>
                </Paper>

                {/* Template Grid */}
                <Grid container spacing={3}>
                    {filteredTemplates.map((template) => (
                        <Grid item xs={12} sm={6} md={4} lg={3} key={template.id}>
                            <Card
                                sx={{
                                    height: '100%',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    transition: 'transform 0.2s, box-shadow 0.2s',
                                    '&:hover': {
                                        transform: 'translateY(-4px)',
                                        boxShadow: 4,
                                    },
                                }}
                            >
                                {/* Template Preview */}
                                <Box
                                    sx={{
                                        height: 180,
                                        background: getPreviewGradient(template.settings.primaryColor),
                                        p: 2,
                                        position: 'relative',
                                        borderBottom: 1,
                                        borderColor: 'divider',
                                    }}
                                >
                                    {/* Mini Invoice Preview */}
                                    <Box sx={{
                                        bgcolor: 'white',
                                        borderRadius: 1,
                                        p: 1.5,
                                        height: '100%',
                                        boxShadow: 1,
                                        fontSize: '8px',
                                        overflow: 'hidden',
                                    }}>
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                                            <Box sx={{ width: 40, height: 20, bgcolor: template.settings.primaryColor, borderRadius: 0.5 }} />
                                            <Typography variant="caption" sx={{ fontSize: '7px', color: template.settings.primaryColor }}>
                                                {TYPE_LABELS[template.type]}
                                            </Typography>
                                        </Box>
                                        <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
                                            <Box sx={{ flex: 1, height: 6, bgcolor: 'grey.200', borderRadius: 0.5 }} />
                                            <Box sx={{ flex: 1, height: 6, bgcolor: 'grey.200', borderRadius: 0.5 }} />
                                        </Box>
                                        <Box sx={{ height: 4, bgcolor: template.settings.primaryColor, borderRadius: 0.5, mb: 0.5, opacity: 0.3 }} />
                                        <Box sx={{ display: 'flex', gap: 0.5 }}>
                                            {[1, 2, 3].map(i => (
                                                <Box key={i} sx={{ flex: 1, height: 3, bgcolor: 'grey.200', borderRadius: 0.25 }} />
                                            ))}
                                        </Box>
                                        <Divider sx={{ my: 0.5 }} />
                                        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                                            <Box sx={{ width: 30, height: 6, bgcolor: template.settings.primaryColor, borderRadius: 0.5 }} />
                                        </Box>
                                    </Box>

                                    {/* Default Badge */}
                                    {template.isDefault && (
                                        <Chip
                                            icon={<Star sx={{ fontSize: 14 }} />}
                                            label="Default"
                                            size="small"
                                            color="warning"
                                            sx={{
                                                position: 'absolute',
                                                top: 8,
                                                right: 8,
                                                height: 24,
                                                '& .MuiChip-label': { px: 1, fontSize: '11px' },
                                            }}
                                        />
                                    )}
                                </Box>

                                <CardContent sx={{ flex: 1 }}>
                                    <Typography variant="subtitle1" gutterBottom>
                                        {template.name}
                                    </Typography>
                                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                        {template.description}
                                    </Typography>
                                    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                                        <Chip
                                            label={TYPE_LABELS[template.type]}
                                            size="small"
                                            variant="outlined"
                                        />
                                        <Chip
                                            label={template.settings.paperSize}
                                            size="small"
                                            variant="outlined"
                                        />
                                        {template.settings.showQRCode && (
                                            <Chip
                                                icon={<QrCode sx={{ fontSize: 12 }} />}
                                                label="QR"
                                                size="small"
                                                variant="outlined"
                                            />
                                        )}
                                    </Box>
                                </CardContent>

                                <CardActions sx={{ justifyContent: 'space-between', px: 2, pb: 2 }}>
                                    <Button
                                        size="small"
                                        startIcon={<Visibility />}
                                        onClick={() => handlePreview(template)}
                                    >
                                        Preview
                                    </Button>
                                    <Box>
                                        <IconButton size="small" onClick={() => handleEdit(template)}>
                                            <Edit fontSize="small" />
                                        </IconButton>
                                        <IconButton size="small" onClick={() => handleDuplicate(template)}>
                                            <ContentCopy fontSize="small" />
                                        </IconButton>
                                        <IconButton size="small" onClick={() => handleSetDefault(template)}>
                                            {template.isDefault ? <Star color="warning" fontSize="small" /> : <StarBorder fontSize="small" />}
                                        </IconButton>
                                    </Box>
                                </CardActions>
                            </Card>
                        </Grid>
                    ))}
                </Grid>

                {/* Empty State */}
                {filteredTemplates.length === 0 && (
                    <Box sx={{ textAlign: 'center', py: 6 }}>
                        <Receipt sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
                        <Typography variant="h6" color="text.secondary">
                            No templates found
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            Try selecting a different category or create a custom template.
                        </Typography>
                    </Box>
                )}

                {/* Preview Dialog */}
                <Dialog
                    open={previewOpen}
                    onClose={() => setPreviewOpen(false)}
                    maxWidth="md"
                    fullWidth
                >
                    {selectedTemplate && (
                        <>
                            <DialogTitle>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <Typography variant="h6">{selectedTemplate.name}</Typography>
                                    <Chip label={TYPE_LABELS[selectedTemplate.type]} size="small" />
                                </Box>
                            </DialogTitle>
                            <DialogContent dividers>
                                {/* Preview Invoice */}
                                <Paper
                                    sx={{
                                        p: 4,
                                        maxWidth: 600,
                                        mx: 'auto',
                                        border: 1,
                                        borderColor: 'divider',
                                    }}
                                >
                                    {/* Header */}
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3 }}>
                                        <Box>
                                            <Box
                                                sx={{
                                                    width: 80,
                                                    height: 40,
                                                    bgcolor: selectedTemplate.settings.primaryColor,
                                                    borderRadius: 1,
                                                    mb: 1,
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    color: 'white',
                                                    fontSize: '10px',
                                                }}
                                            >
                                                LOGO
                                            </Box>
                                            <Typography variant="h6" sx={{ color: selectedTemplate.settings.primaryColor }}>
                                                {PREVIEW_DATA.company.name}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary" display="block">
                                                {PREVIEW_DATA.company.address}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                GSTIN: {PREVIEW_DATA.company.gst}
                                            </Typography>
                                        </Box>
                                        <Box sx={{ textAlign: 'right' }}>
                                            <Typography
                                                variant="h5"
                                                sx={{
                                                    color: selectedTemplate.settings.primaryColor,
                                                    fontWeight: 'bold',
                                                }}
                                            >
                                                {TYPE_LABELS[selectedTemplate.type].toUpperCase()}
                                            </Typography>
                                            <Typography variant="body2">
                                                Invoice #: {PREVIEW_DATA.invoice.number}
                                            </Typography>
                                            <Typography variant="body2">
                                                Date: {PREVIEW_DATA.invoice.date}
                                            </Typography>
                                            <Typography variant="body2">
                                                Due Date: {PREVIEW_DATA.invoice.dueDate}
                                            </Typography>
                                        </Box>
                                    </Box>

                                    {/* Customer Details */}
                                    <Box sx={{ display: 'flex', gap: 4, mb: 3 }}>
                                        <Box>
                                            <Typography variant="subtitle2" color="text.secondary">Bill To:</Typography>
                                            <Typography variant="body2" fontWeight="medium">
                                                {PREVIEW_DATA.customer.name}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary" display="block">
                                                {PREVIEW_DATA.customer.address}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                GSTIN: {PREVIEW_DATA.customer.gst}
                                            </Typography>
                                        </Box>
                                    </Box>

                                    {/* Items Table */}
                                    <TableContainer sx={{ mb: 3 }}>
                                        <Table size="small">
                                            <TableHead>
                                                <TableRow sx={{ bgcolor: `${selectedTemplate.settings.primaryColor}15` }}>
                                                    <TableCell>Description</TableCell>
                                                    <TableCell align="center">HSN</TableCell>
                                                    <TableCell align="right">Qty</TableCell>
                                                    <TableCell align="right">Rate</TableCell>
                                                    <TableCell align="right">Amount</TableCell>
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                {PREVIEW_DATA.invoice.items.map((item, index) => (
                                                    <TableRow key={index}>
                                                        <TableCell>{item.description}</TableCell>
                                                        <TableCell align="center">{item.hsn}</TableCell>
                                                        <TableCell align="right">{item.qty} {item.unit}</TableCell>
                                                        <TableCell align="right">₹{item.rate.toLocaleString()}</TableCell>
                                                        <TableCell align="right">₹{item.amount.toLocaleString()}</TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </TableContainer>

                                    {/* Totals */}
                                    <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                                        <Box sx={{ width: 250 }}>
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                                                <Typography variant="body2">Subtotal:</Typography>
                                                <Typography variant="body2">₹{PREVIEW_DATA.invoice.subtotal.toLocaleString()}</Typography>
                                            </Box>
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                                                <Typography variant="body2">CGST (9%):</Typography>
                                                <Typography variant="body2">₹{PREVIEW_DATA.invoice.cgst.toLocaleString()}</Typography>
                                            </Box>
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                                                <Typography variant="body2">SGST (9%):</Typography>
                                                <Typography variant="body2">₹{PREVIEW_DATA.invoice.sgst.toLocaleString()}</Typography>
                                            </Box>
                                            <Divider />
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1 }}>
                                                <Typography variant="subtitle1" fontWeight="bold">Grand Total:</Typography>
                                                <Typography variant="subtitle1" fontWeight="bold" color="primary">
                                                    ₹{PREVIEW_DATA.invoice.total.toLocaleString()}
                                                </Typography>
                                            </Box>
                                        </Box>
                                    </Box>

                                    {/* Footer */}
                                    {selectedTemplate.settings.showBankDetails && (
                                        <Box sx={{ mt: 3, pt: 2, borderTop: 1, borderColor: 'divider' }}>
                                            <Typography variant="subtitle2" gutterBottom>Bank Details:</Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                Bank: HDFC Bank | A/C: 1234567890 | IFSC: HDFC0001234
                                            </Typography>
                                        </Box>
                                    )}

                                    {selectedTemplate.settings.showQRCode && (
                                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
                                            <Box
                                                sx={{
                                                    width: 60,
                                                    height: 60,
                                                    bgcolor: 'grey.200',
                                                    borderRadius: 1,
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                }}
                                            >
                                                <QrCode />
                                            </Box>
                                        </Box>
                                    )}
                                </Paper>
                            </DialogContent>
                            <DialogActions>
                                <Button onClick={() => setPreviewOpen(false)}>Close</Button>
                                <Button
                                    variant="outlined"
                                    startIcon={<Edit />}
                                    onClick={() => {
                                        setPreviewOpen(false);
                                        handleEdit(selectedTemplate);
                                    }}
                                >
                                    Customize
                                </Button>
                                <Button
                                    variant="contained"
                                    startIcon={<Check />}
                                    onClick={() => {
                                        handleSetDefault(selectedTemplate);
                                        setPreviewOpen(false);
                                    }}
                                >
                                    Use This Template
                                </Button>
                            </DialogActions>
                        </>
                    )}
                </Dialog>

                {/* Edit Dialog */}
                <Dialog
                    open={editOpen}
                    onClose={() => setEditOpen(false)}
                    maxWidth="md"
                    fullWidth
                >
                    {selectedTemplate && (
                        <>
                            <DialogTitle>
                                Customize Template: {selectedTemplate.name}
                            </DialogTitle>
                            <DialogContent dividers>
                                <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)} sx={{ mb: 2 }}>
                                    <Tab icon={<Palette />} label="Colors" />
                                    <Tab icon={<TextFields />} label="Typography" />
                                    <Tab icon={<GridOn />} label="Layout" />
                                    <Tab icon={<Settings />} label="Options" />
                                </Tabs>

                                {/* Colors Tab */}
                                {tabValue === 0 && (
                                    <Grid container spacing={3}>
                                        <Grid item xs={12} sm={6}>
                                            <Typography variant="subtitle2" gutterBottom>Primary Color</Typography>
                                            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                                {['#1a365d', '#2d3748', '#1e3a5f', '#b45309', '#c53030', '#2f855a', '#1a1a2e'].map(color => (
                                                    <Box
                                                        key={color}
                                                        sx={{
                                                            width: 40,
                                                            height: 40,
                                                            bgcolor: color,
                                                            borderRadius: 1,
                                                            cursor: 'pointer',
                                                            border: editSettings.primaryColor === color ? 3 : 0,
                                                            borderColor: 'primary.main',
                                                        }}
                                                        onClick={() => setEditSettings(prev => ({ ...prev, primaryColor: color }))}
                                                    />
                                                ))}
                                            </Box>
                                        </Grid>
                                        <Grid item xs={12} sm={6}>
                                            <Typography variant="subtitle2" gutterBottom>Custom Color</Typography>
                                            <TextField
                                                type="color"
                                                value={editSettings.primaryColor}
                                                onChange={(e) => setEditSettings(prev => ({ ...prev, primaryColor: e.target.value }))}
                                                fullWidth
                                                size="small"
                                            />
                                        </Grid>
                                    </Grid>
                                )}

                                {/* Typography Tab */}
                                {tabValue === 1 && (
                                    <Grid container spacing={3}>
                                        <Grid item xs={12} sm={6}>
                                            <FormControl fullWidth>
                                                <InputLabel>Font Family</InputLabel>
                                                <Select
                                                    value={editSettings.fontFamily}
                                                    label="Font Family"
                                                    onChange={(e) => setEditSettings(prev => ({ ...prev, fontFamily: e.target.value }))}
                                                >
                                                    <MenuItem value="Inter">Inter</MenuItem>
                                                    <MenuItem value="Roboto">Roboto</MenuItem>
                                                    <MenuItem value="Open Sans">Open Sans</MenuItem>
                                                    <MenuItem value="Courier">Courier (Monospace)</MenuItem>
                                                    <MenuItem value="Noto Sans Devanagari">Noto Sans Devanagari (Hindi)</MenuItem>
                                                </Select>
                                            </FormControl>
                                        </Grid>
                                        <Grid item xs={12} sm={6}>
                                            <FormControl fullWidth>
                                                <InputLabel>Font Size</InputLabel>
                                                <Select
                                                    value={editSettings.fontSize}
                                                    label="Font Size"
                                                    onChange={(e) => setEditSettings(prev => ({ ...prev, fontSize: e.target.value as any }))}
                                                >
                                                    <MenuItem value="small">Small</MenuItem>
                                                    <MenuItem value="medium">Medium</MenuItem>
                                                    <MenuItem value="large">Large</MenuItem>
                                                </Select>
                                            </FormControl>
                                        </Grid>
                                    </Grid>
                                )}

                                {/* Layout Tab */}
                                {tabValue === 2 && (
                                    <Grid container spacing={3}>
                                        <Grid item xs={12} sm={6}>
                                            <FormControl fullWidth>
                                                <InputLabel>Paper Size</InputLabel>
                                                <Select
                                                    value={editSettings.paperSize}
                                                    label="Paper Size"
                                                    onChange={(e) => setEditSettings(prev => ({ ...prev, paperSize: e.target.value as any }))}
                                                >
                                                    <MenuItem value="A4">A4</MenuItem>
                                                    <MenuItem value="A5">A5</MenuItem>
                                                    <MenuItem value="Letter">Letter</MenuItem>
                                                    <MenuItem value="Thermal">Thermal (POS)</MenuItem>
                                                </Select>
                                            </FormControl>
                                        </Grid>
                                        <Grid item xs={12} sm={6}>
                                            <FormControl fullWidth>
                                                <InputLabel>Orientation</InputLabel>
                                                <Select
                                                    value={editSettings.orientation}
                                                    label="Orientation"
                                                    onChange={(e) => setEditSettings(prev => ({ ...prev, orientation: e.target.value as any }))}
                                                >
                                                    <MenuItem value="portrait">Portrait</MenuItem>
                                                    <MenuItem value="landscape">Landscape</MenuItem>
                                                </Select>
                                            </FormControl>
                                        </Grid>
                                        <Grid item xs={12} sm={6}>
                                            <FormControl fullWidth>
                                                <InputLabel>Logo Position</InputLabel>
                                                <Select
                                                    value={editSettings.logoPosition}
                                                    label="Logo Position"
                                                    onChange={(e) => setEditSettings(prev => ({ ...prev, logoPosition: e.target.value as any }))}
                                                >
                                                    <MenuItem value="left">Left</MenuItem>
                                                    <MenuItem value="center">Center</MenuItem>
                                                    <MenuItem value="right">Right</MenuItem>
                                                </Select>
                                            </FormControl>
                                        </Grid>
                                    </Grid>
                                )}

                                {/* Options Tab */}
                                {tabValue === 3 && (
                                    <Grid container spacing={2}>
                                        <Grid item xs={12} sm={6}>
                                            <FormControlLabel
                                                control={
                                                    <Switch
                                                        checked={editSettings.showLogo}
                                                        onChange={(e) => setEditSettings(prev => ({ ...prev, showLogo: e.target.checked }))}
                                                    />
                                                }
                                                label="Show Company Logo"
                                            />
                                        </Grid>
                                        <Grid item xs={12} sm={6}>
                                            <FormControlLabel
                                                control={
                                                    <Switch
                                                        checked={editSettings.showQRCode}
                                                        onChange={(e) => setEditSettings(prev => ({ ...prev, showQRCode: e.target.checked }))}
                                                    />
                                                }
                                                label="Show QR Code"
                                            />
                                        </Grid>
                                        <Grid item xs={12} sm={6}>
                                            <FormControlLabel
                                                control={
                                                    <Switch
                                                        checked={editSettings.showBankDetails}
                                                        onChange={(e) => setEditSettings(prev => ({ ...prev, showBankDetails: e.target.checked }))}
                                                    />
                                                }
                                                label="Show Bank Details"
                                            />
                                        </Grid>
                                        <Grid item xs={12} sm={6}>
                                            <FormControlLabel
                                                control={
                                                    <Switch
                                                        checked={editSettings.showTermsAndConditions}
                                                        onChange={(e) => setEditSettings(prev => ({ ...prev, showTermsAndConditions: e.target.checked }))}
                                                    />
                                                }
                                                label="Show Terms & Conditions"
                                            />
                                        </Grid>
                                        <Grid item xs={12} sm={6}>
                                            <FormControlLabel
                                                control={
                                                    <Switch
                                                        checked={editSettings.showSignature}
                                                        onChange={(e) => setEditSettings(prev => ({ ...prev, showSignature: e.target.checked }))}
                                                    />
                                                }
                                                label="Show Signature Area"
                                            />
                                        </Grid>
                                        <Grid item xs={12} sm={6}>
                                            <FormControlLabel
                                                control={
                                                    <Switch
                                                        checked={editSettings.showWatermark}
                                                        onChange={(e) => setEditSettings(prev => ({ ...prev, showWatermark: e.target.checked }))}
                                                    />
                                                }
                                                label="Show Watermark"
                                            />
                                        </Grid>
                                    </Grid>
                                )}
                            </DialogContent>
                            <DialogActions>
                                <Button onClick={() => setEditOpen(false)}>Cancel</Button>
                                <Button variant="contained" onClick={handleSaveEdit}>
                                    Save Changes
                                </Button>
                            </DialogActions>
                        </>
                    )}
                </Dialog>
            </Box>
        </MainLayout>
    );
}
