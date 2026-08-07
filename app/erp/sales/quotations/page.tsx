// @ts-nocheck
'use client'

import React, { useState, useEffect } from 'react'
import {
    Box,
    Typography,
    Button,
    Card,
    CardContent,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Paper,
    Chip,
    IconButton,
    TextField,
    InputAdornment,
    Grid,
    Alert,
    Avatar,
    LinearProgress
} from '@mui/material'
import {
    Add,
    Search,
    Edit,
    Delete,
    Visibility,
    Description,
    Send,
    CheckCircle,
    AccessTime
} from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'

interface Quotation {
    id: string
    quotation_number: string
    customer_name: string
    customer_email: string
    status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired'
    items_count: number
    total_value: number
    created_date: string
    valid_until: string
}

const getStatusColor = (status: string) => {
    switch (status) {
        case 'draft': return 'default'
        case 'sent': return 'info'
        case 'accepted': return 'success'
        case 'rejected': return 'error'
        case 'expired': return 'warning'
        default: return 'default'
    }
}

export default function QuotationsPage() {
    const [quotations, setQuotations] = useState<Quotation[]>([])
    const [searchTerm, setSearchTerm] = useState('')
    const [loading, setLoading] = useState(true)
    const router = useRouter()
    const { user } = useAuth()
    const supabase = createClient()

    useEffect(() => {
        if (user?.id) {
            fetchQuotations()
        } else {
            setLoading(false)
        }
    }, [user?.id])

    const fetchQuotations = async () => {
        if (!user?.id) return

        try {
            setLoading(true)

            const { data, error } = await supabase
                .from('erp_quotations')
                .select('*')
                .eq('company_id', user.id)
                .order('created_at', { ascending: false })

            if (error) {
                console.warn('Error fetching quotations:', error.message)
                setQuotations([])
                return
            }

            const mappedQuotations: Quotation[] = (data || []).map((q: any) => ({
                id: q.id,
                quotation_number: q.quotation_number || `QT-${q.id.substring(0, 6).toUpperCase()}`,
                customer_name: q.customer_name || 'Unknown Customer',
                customer_email: q.customer_email || '',
                status: q.status || 'draft',
                items_count: q.items_count || 0,
                total_value: q.total_value || 0,
                created_date: q.created_at ? new Date(q.created_at).toLocaleDateString() : '',
                valid_until: q.valid_until ? new Date(q.valid_until).toLocaleDateString() : ''
            }))

            setQuotations(mappedQuotations)
        } catch (err) {
            console.warn('Error in fetchQuotations:', err)
            setQuotations([])
        } finally {
            setLoading(false)
        }
    }

    const filteredQuotations = quotations.filter(quotation =>
        quotation.quotation_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
        quotation.customer_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        quotation.customer_email.toLowerCase().includes(searchTerm.toLowerCase())
    )

    const handleCreateQuotation = () => {
        router.push('/erp/sales/quotations/new')
    }

    // Stats
    const totalQuotations = quotations.length
    const sentQuotations = quotations.filter(q => q.status === 'sent').length
    const acceptedQuotations = quotations.filter(q => q.status === 'accepted').length
    const totalValue = quotations.reduce((sum, q) => sum + q.total_value, 0)

    if (loading) {
        return (
            <Box sx={{ p: 3 }}>
                <Typography variant="h4" gutterBottom>Quotations</Typography>
                <LinearProgress />
                <Typography sx={{ mt: 2 }}>Loading quotations...</Typography>
            </Box>
        )
    }

    return (
        <Box sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Typography variant="h4" component="h1">
                    Sales Quotations
                </Typography>
                <Button
                    variant="contained"
                    startIcon={<Add />}
                    onClick={handleCreateQuotation}
                >
                    Create Quotation
                </Button>
            </Box>

            {/* Summary Cards */}
            <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid item xs={12} md={3}>
                    <Card>
                        <CardContent sx={{ textAlign: 'center' }}>
                            <Avatar sx={{ bgcolor: 'primary.main', mx: 'auto', mb: 1 }}>
                                <Description />
                            </Avatar>
                            <Typography variant="h4">{totalQuotations}</Typography>
                            <Typography variant="body2" color="textSecondary">
                                Total Quotations
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={12} md={3}>
                    <Card>
                        <CardContent sx={{ textAlign: 'center' }}>
                            <Avatar sx={{ bgcolor: 'info.main', mx: 'auto', mb: 1 }}>
                                <Send />
                            </Avatar>
                            <Typography variant="h4">{sentQuotations}</Typography>
                            <Typography variant="body2" color="textSecondary">
                                Sent to Customers
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={12} md={3}>
                    <Card>
                        <CardContent sx={{ textAlign: 'center' }}>
                            <Avatar sx={{ bgcolor: 'success.main', mx: 'auto', mb: 1 }}>
                                <CheckCircle />
                            </Avatar>
                            <Typography variant="h4">{acceptedQuotations}</Typography>
                            <Typography variant="body2" color="textSecondary">
                                Accepted
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={12} md={3}>
                    <Card>
                        <CardContent sx={{ textAlign: 'center' }}>
                            <Avatar sx={{ bgcolor: 'warning.main', mx: 'auto', mb: 1 }}>
                                <AccessTime />
                            </Avatar>
                            <Typography variant="h4">₹{totalValue > 0 ? (totalValue / 100000).toFixed(1) + 'L' : '0'}</Typography>
                            <Typography variant="body2" color="textSecondary">
                                Total Value
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>

            {/* Search */}
            <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid item xs={12} md={6}>
                    <TextField
                        fullWidth
                        placeholder="Search quotations..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <Search />
                                </InputAdornment>
                            ),
                        }}
                    />
                </Grid>
            </Grid>

            <Card>
                <CardContent>
                    <TableContainer component={Paper}>
                        <Table>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Quotation #</TableCell>
                                    <TableCell>Customer</TableCell>
                                    <TableCell>Items</TableCell>
                                    <TableCell>Value</TableCell>
                                    <TableCell>Valid Until</TableCell>
                                    <TableCell>Status</TableCell>
                                    <TableCell>Actions</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {filteredQuotations.map((quotation) => (
                                    <TableRow key={quotation.id}>
                                        <TableCell>
                                            <Typography variant="subtitle2" fontWeight="bold">
                                                {quotation.quotation_number}
                                            </Typography>
                                            <Typography variant="caption" color="textSecondary">
                                                {quotation.created_date}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>
                                            <Typography variant="body2">{quotation.customer_name}</Typography>
                                            <Typography variant="caption" color="textSecondary">
                                                {quotation.customer_email}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>{quotation.items_count}</TableCell>
                                        <TableCell>₹{quotation.total_value.toLocaleString()}</TableCell>
                                        <TableCell>{quotation.valid_until || '-'}</TableCell>
                                        <TableCell>
                                            <Chip
                                                label={quotation.status.toUpperCase()}
                                                color={getStatusColor(quotation.status) as any}
                                                size="small"
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <IconButton size="small" title="View">
                                                <Visibility />
                                            </IconButton>
                                            <IconButton size="small" title="Edit">
                                                <Edit />
                                            </IconButton>
                                            <IconButton size="small" title="Delete">
                                                <Delete />
                                            </IconButton>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>

                    {filteredQuotations.length === 0 && (
                        <Alert severity="info" sx={{ mt: 2 }}>
                            No quotations found. Create your first sales quotation to get started.
                        </Alert>
                    )}
                </CardContent>
            </Card>
        </Box>
    )
}
