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
    Tune,
    TrendingUp,
    TrendingDown,
    CheckCircle
} from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'

interface StockAdjustment {
    id: string
    adjustment_number: string
    product_name: string
    product_code: string
    adjustment_type: 'increase' | 'decrease' | 'damage' | 'expired' | 'correction'
    quantity: number
    previous_stock: number
    new_stock: number
    reason: string
    status: 'pending' | 'approved' | 'rejected'
    created_by: string
    created_date: string
    approved_by?: string
    approved_date?: string
}

const getAdjustmentTypeColor = (type: string) => {
    switch (type) {
        case 'increase': return 'success'
        case 'decrease': return 'error'
        case 'damage': return 'warning'
        case 'expired': return 'error'
        case 'correction': return 'info'
        default: return 'default'
    }
}

const getStatusColor = (status: string) => {
    switch (status) {
        case 'pending': return 'warning'
        case 'approved': return 'success'
        case 'rejected': return 'error'
        default: return 'default'
    }
}

export default function AdjustmentsPage() {
    const [adjustments, setAdjustments] = useState<StockAdjustment[]>([])
    const [searchTerm, setSearchTerm] = useState('')
    const [loading, setLoading] = useState(true)
    const router = useRouter()
    const { user } = useAuth()
    const supabase = createClient()

    useEffect(() => {
        if (user?.id) {
            fetchAdjustments()
        } else {
            setLoading(false)
        }
    }, [user?.id])

    const fetchAdjustments = async () => {
        if (!user?.id) return

        try {
            setLoading(true)

            const { data, error } = await supabase
                .from('erp_stock_adjustments')
                .select('*')
                .eq('company_id', user.id)
                .order('created_at', { ascending: false })

            if (error) {
                console.warn('Error fetching adjustments:', error.message)
                setAdjustments([])
                return
            }

            const mappedAdjustments: StockAdjustment[] = (data || []).map((a: any) => ({
                id: a.id,
                adjustment_number: a.adjustment_number || `ADJ-${a.id.substring(0, 6).toUpperCase()}`,
                product_name: a.product_name || 'Unknown Product',
                product_code: a.product_code || a.sku || '',
                adjustment_type: a.adjustment_type || 'correction',
                quantity: a.quantity || 0,
                previous_stock: a.previous_stock || 0,
                new_stock: a.new_stock || 0,
                reason: a.reason || '',
                status: a.status || 'pending',
                created_by: a.created_by || 'System',
                created_date: a.created_at ? new Date(a.created_at).toLocaleDateString() : '',
                approved_by: a.approved_by,
                approved_date: a.approved_date ? new Date(a.approved_date).toLocaleDateString() : ''
            }))

            setAdjustments(mappedAdjustments)
        } catch (err) {
            console.warn('Error in fetchAdjustments:', err)
            setAdjustments([])
        } finally {
            setLoading(false)
        }
    }

    const filteredAdjustments = adjustments.filter(adjustment =>
        adjustment.adjustment_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
        adjustment.product_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        adjustment.product_code.toLowerCase().includes(searchTerm.toLowerCase())
    )

    const handleCreateAdjustment = () => {
        router.push('/erp/inventory/adjustments/new')
    }

    // Stats
    const totalAdjustments = adjustments.length
    const pendingAdjustments = adjustments.filter(a => a.status === 'pending').length
    const totalIncrease = adjustments.filter(a => a.adjustment_type === 'increase').reduce((sum, a) => sum + a.quantity, 0)
    const totalDecrease = adjustments.filter(a => a.adjustment_type === 'decrease' || a.adjustment_type === 'damage' || a.adjustment_type === 'expired').reduce((sum, a) => sum + a.quantity, 0)

    if (loading) {
        return (
            <Box sx={{ p: 3 }}>
                <Typography variant="h4" gutterBottom>Stock Adjustments</Typography>
                <LinearProgress />
                <Typography sx={{ mt: 2 }}>Loading adjustments...</Typography>
            </Box>
        )
    }

    return (
        <Box sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Typography variant="h4" component="h1">
                    Stock Adjustments
                </Typography>
                <Button
                    variant="contained"
                    startIcon={<Add />}
                    onClick={handleCreateAdjustment}
                >
                    New Adjustment
                </Button>
            </Box>

            {/* Summary Cards */}
            <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid item xs={12} md={3}>
                    <Card>
                        <CardContent sx={{ textAlign: 'center' }}>
                            <Avatar sx={{ bgcolor: 'primary.main', mx: 'auto', mb: 1 }}>
                                <Tune />
                            </Avatar>
                            <Typography variant="h4">{totalAdjustments}</Typography>
                            <Typography variant="body2" color="textSecondary">
                                Total Adjustments
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={12} md={3}>
                    <Card>
                        <CardContent sx={{ textAlign: 'center' }}>
                            <Avatar sx={{ bgcolor: 'warning.main', mx: 'auto', mb: 1 }}>
                                <CheckCircle />
                            </Avatar>
                            <Typography variant="h4">{pendingAdjustments}</Typography>
                            <Typography variant="body2" color="textSecondary">
                                Pending Approval
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={12} md={3}>
                    <Card>
                        <CardContent sx={{ textAlign: 'center' }}>
                            <Avatar sx={{ bgcolor: 'success.main', mx: 'auto', mb: 1 }}>
                                <TrendingUp />
                            </Avatar>
                            <Typography variant="h4">{totalIncrease}</Typography>
                            <Typography variant="body2" color="textSecondary">
                                Stock Increased
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={12} md={3}>
                    <Card>
                        <CardContent sx={{ textAlign: 'center' }}>
                            <Avatar sx={{ bgcolor: 'error.main', mx: 'auto', mb: 1 }}>
                                <TrendingDown />
                            </Avatar>
                            <Typography variant="h4">{totalDecrease}</Typography>
                            <Typography variant="body2" color="textSecondary">
                                Stock Decreased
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
                        placeholder="Search adjustments..."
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
                                    <TableCell>Adjustment #</TableCell>
                                    <TableCell>Product</TableCell>
                                    <TableCell>Type</TableCell>
                                    <TableCell>Quantity</TableCell>
                                    <TableCell>Stock Change</TableCell>
                                    <TableCell>Reason</TableCell>
                                    <TableCell>Status</TableCell>
                                    <TableCell>Actions</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {filteredAdjustments.map((adjustment) => (
                                    <TableRow key={adjustment.id}>
                                        <TableCell>
                                            <Typography variant="subtitle2" fontWeight="bold">
                                                {adjustment.adjustment_number}
                                            </Typography>
                                            <Typography variant="caption" color="textSecondary">
                                                {adjustment.created_date}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>
                                            <Typography variant="body2">{adjustment.product_name}</Typography>
                                            <Typography variant="caption" color="textSecondary">
                                                {adjustment.product_code}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>
                                            <Chip
                                                label={adjustment.adjustment_type.toUpperCase()}
                                                color={getAdjustmentTypeColor(adjustment.adjustment_type) as any}
                                                size="small"
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <Typography
                                                variant="body2"
                                                fontWeight="bold"
                                                color={adjustment.adjustment_type === 'increase' ? 'success.main' : 'error.main'}
                                            >
                                                {adjustment.adjustment_type === 'increase' ? '+' : '-'}{Math.abs(adjustment.quantity)}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>
                                            <Typography variant="caption">
                                                {adjustment.previous_stock} → {adjustment.new_stock}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>
                                            <Typography variant="body2" sx={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {adjustment.reason || '-'}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>
                                            <Chip
                                                label={adjustment.status.toUpperCase()}
                                                color={getStatusColor(adjustment.status) as any}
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

                    {filteredAdjustments.length === 0 && (
                        <Alert severity="info" sx={{ mt: 2 }}>
                            No stock adjustments found. Adjustments will appear here when you correct stock discrepancies.
                        </Alert>
                    )}
                </CardContent>
            </Card>
        </Box>
    )
}
