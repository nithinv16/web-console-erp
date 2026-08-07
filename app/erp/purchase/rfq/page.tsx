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
    RequestQuote,
    Send,
    CheckCircle,
    Cancel
} from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import MobileTableWrapper from '@/components/common/MobileResponsive'

interface RFQ {
    id: string
    rfq_number: string
    title: string
    supplier_name: string
    status: 'draft' | 'sent' | 'received' | 'closed' | 'cancelled'
    items_count: number
    total_value: number
    created_date: string
    deadline: string
    responses: number
}

const getStatusColor = (status: string) => {
    switch (status) {
        case 'draft': return 'default'
        case 'sent': return 'info'
        case 'received': return 'success'
        case 'closed': return 'primary'
        case 'cancelled': return 'error'
        default: return 'default'
    }
}

export default function RFQPage() {
    const [rfqs, setRfqs] = useState<RFQ[]>([])
    const [searchTerm, setSearchTerm] = useState('')
    const [loading, setLoading] = useState(true)
    const router = useRouter()
    const { user } = useAuth()
    const supabase = createClient()

    useEffect(() => {
        if (user?.id) {
            fetchRFQs()
        } else {
            setLoading(false)
        }
    }, [user?.id])

    const fetchRFQs = async () => {
        if (!user?.id) return

        try {
            setLoading(true)

            const { data, error } = await supabase
                .from('erp_rfqs')
                .select('*')
                .eq('company_id', user.id)
                .order('created_at', { ascending: false })

            if (error) {
                console.warn('Error fetching RFQs:', error.message)
                setRfqs([])
                return
            }

            const mappedRfqs: RFQ[] = (data || []).map((r: any) => ({
                id: r.id,
                rfq_number: r.rfq_number || `RFQ-${r.id.substring(0, 6).toUpperCase()}`,
                title: r.title || 'Untitled RFQ',
                supplier_name: r.supplier_name || '',
                status: r.status || 'draft',
                items_count: r.items_count || 0,
                total_value: r.total_value || 0,
                created_date: r.created_at ? new Date(r.created_at).toLocaleDateString() : '',
                deadline: r.deadline ? new Date(r.deadline).toLocaleDateString() : '',
                responses: r.responses || 0
            }))

            setRfqs(mappedRfqs)
        } catch (err) {
            console.warn('Error in fetchRFQs:', err)
            setRfqs([])
        } finally {
            setLoading(false)
        }
    }

    const filteredRfqs = rfqs.filter(rfq =>
        rfq.rfq_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
        rfq.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        rfq.supplier_name.toLowerCase().includes(searchTerm.toLowerCase())
    )

    const handleCreateRFQ = () => {
        router.push('/erp/purchase/rfq/new')
    }

    // Stats
    const totalRfqs = rfqs.length
    const sentRfqs = rfqs.filter(r => r.status === 'sent').length
    const receivedRfqs = rfqs.filter(r => r.status === 'received').length

    if (loading) {
        return (
            <Box sx={{ p: 3 }}>
                <Typography variant="h4" gutterBottom>Request for Quotation</Typography>
                <LinearProgress />
                <Typography sx={{ mt: 2 }}>Loading RFQs...</Typography>
            </Box>
        )
    }

    return (
        <Box sx={{ p: { xs: 1.5, sm: 2, md: 3 } }}>
            <Box sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                justifyContent: 'space-between',
                alignItems: { xs: 'stretch', sm: 'center' },
                gap: 2,
                mb: 3
            }}>
                <Typography variant="h4" sx={{ fontSize: { xs: '1.25rem', md: '2.125rem' } }} component="h1">
                    Request for Quotation (RFQ)
                </Typography>
                <Button
                    variant="contained"
                    startIcon={<Add />}
                    onClick={handleCreateRFQ}
                    sx={{ width: { xs: '100%', sm: 'auto' } }}
                >
                    Create RFQ
                </Button>
            </Box>

            {/* Summary Cards */}
            <Grid container spacing={{ xs: 1.5, sm: 2, md: 3 }} sx={{ mb: 3 }}>
                <Grid item xs={4} md={4}>
                    <Card>
                        <CardContent sx={{ textAlign: 'center' }}>
                            <Avatar sx={{ bgcolor: 'primary.main', mx: 'auto', mb: 1 }}>
                                <RequestQuote />
                            </Avatar>
                            <Typography variant="h4">{totalRfqs}</Typography>
                            <Typography variant="body2" color="textSecondary">
                                Total RFQs
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={12} md={4}>
                    <Card>
                        <CardContent sx={{ textAlign: 'center' }}>
                            <Avatar sx={{ bgcolor: 'info.main', mx: 'auto', mb: 1 }}>
                                <Send />
                            </Avatar>
                            <Typography variant="h4">{sentRfqs}</Typography>
                            <Typography variant="body2" color="textSecondary">
                                Sent to Suppliers
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={12} md={4}>
                    <Card>
                        <CardContent sx={{ textAlign: 'center' }}>
                            <Avatar sx={{ bgcolor: 'success.main', mx: 'auto', mb: 1 }}>
                                <CheckCircle />
                            </Avatar>
                            <Typography variant="h4">{receivedRfqs}</Typography>
                            <Typography variant="body2" color="textSecondary">
                                Responses Received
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
                        placeholder="Search RFQs..."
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
                    <MobileTableWrapper minWidth={700}>
                        <TableContainer component={Paper}>
                            <Table>
                                <TableHead>
                                    <TableRow>
                                        <TableCell>RFQ Number</TableCell>
                                        <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Title</TableCell>
                                        <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Supplier</TableCell>
                                        <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>Items</TableCell>
                                        <TableCell>Value</TableCell>
                                        <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Deadline</TableCell>
                                        <TableCell>Status</TableCell>
                                        <TableCell>Actions</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {filteredRfqs.map((rfq) => (
                                        <TableRow key={rfq.id}>
                                            <TableCell>
                                                <Typography variant="subtitle2" fontWeight="bold">
                                                    {rfq.rfq_number}
                                                </Typography>
                                                <Typography variant="caption" color="textSecondary">
                                                    {rfq.created_date}
                                                </Typography>
                                            </TableCell>
                                            <TableCell>{rfq.title}</TableCell>
                                            <TableCell>{rfq.supplier_name || '-'}</TableCell>
                                            <TableCell>{rfq.items_count}</TableCell>
                                            <TableCell>₹{rfq.total_value.toLocaleString()}</TableCell>
                                            <TableCell>{rfq.deadline || '-'}</TableCell>
                                            <TableCell>
                                                <Chip
                                                    label={rfq.status.toUpperCase()}
                                                    color={getStatusColor(rfq.status) as any}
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
                    </MobileTableWrapper>

                    {filteredRfqs.length === 0 && (
                        <Alert severity="info" sx={{ mt: 2 }}>
                            No RFQs found. Create your first Request for Quotation to get started.
                        </Alert>
                    )}
                </CardContent>
            </Card>
        </Box>
    )
}
