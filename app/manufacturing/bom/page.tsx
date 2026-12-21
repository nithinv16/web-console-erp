'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Button,
  Card,
  CardContent,
  Typography,
  TextField,
  Grid,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  Menu,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Tabs,
  Tab,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Alert,
  Autocomplete,
} from '@mui/material'
import {
  Add as AddIcon,
  MoreVert as MoreVertIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  ContentCopy as CopyIcon,
  Visibility as ViewIcon,
  ExpandMore as ExpandMoreIcon,
  AccountTree as TreeIcon,
  Calculate as CalculateIcon,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import {
  BOMService,
  BOMWithDetails,
  BOMItem,
  MultiLevelBOM,
} from '@/lib/services/bom'
import { ProductService } from '@/lib/services/product'
import BOMForm from '@/components/manufacturing/BOMForm'
import toast from 'react-hot-toast'

interface Product {
  id: string
  sku: string
  name: string
}

interface TabPanelProps {
  children?: React.ReactNode
  index: number
  value: number
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`bom-tabpanel-${index}`}
      aria-labelledby={`bom-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  )
}

export default function BOMPage() {
  const { user } = useAuth()
  const supabase = createClient()
  const bomService = new BOMService(supabase)
  const productService = new ProductService(supabase)

  const [loading, setLoading] = useState(false)
  const [products, setProducts] = useState<Product[]>([])
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [bomDetails, setBomDetails] = useState<BOMWithDetails | null>(null)
  const [multiLevelBOM, setMultiLevelBOM] = useState<MultiLevelBOM | null>(null)
  const [flattenedBOM, setFlattenedBOM] = useState<any[]>([])
  
  const [formOpen, setFormOpen] = useState(false)
  const [formMode, setFormMode] = useState<'create' | 'edit' | 'copy'>('create')
  const [selectedBOMItems, setSelectedBOMItems] = useState<BOMItem[]>([])
  
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null)
  const [selectedItem, setSelectedItem] = useState<BOMItem | null>(null)
  
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [itemToDelete, setItemToDelete] = useState<BOMItem | null>(null)
  
  const [tabValue, setTabValue] = useState(0)
  const [searchTerm, setSearchTerm] = useState('')

  const companyId = (user as any)?.user_metadata?.company_id || (user as any)?.company_id

  useEffect(() => {
    if (companyId) {
      loadProducts()
    }
  }, [companyId])

  useEffect(() => {
    if (selectedProduct && companyId) {
      loadBOMDetails()
    } else {
      setBomDetails(null)
      setMultiLevelBOM(null)
      setFlattenedBOM([])
    }
  }, [selectedProduct, companyId])

  const loadProducts = async () => {
    try {
      setLoading(true)
      const { products: data } = await productService.getProducts(
        { company_id: companyId!, status: 'active' },
        { limit: 1000 }
      )
      setProducts(
        data.map((p) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
        }))
      )
    } catch (error) {
      console.error('Failed to load products:', error)
      toast.error('Failed to load products')
    } finally {
      setLoading(false)
    }
  }

  const loadBOMDetails = async () => {
    if (!selectedProduct || !companyId) return

    try {
      setLoading(true)
      const details = await bomService.getBOMByProduct(companyId, selectedProduct.id)
      setBomDetails(details)

      if (details) {
        // Load multi-level BOM
        const multiLevel = await bomService.getMultiLevelBOM(
          companyId,
          selectedProduct.id,
          1
        )
        setMultiLevelBOM(multiLevel)

        // Load flattened BOM
        const flattened = await bomService.getFlattenedBOM(
          companyId,
          selectedProduct.id,
          1
        )
        setFlattenedBOM(flattened)
      } else {
        setMultiLevelBOM(null)
        setFlattenedBOM([])
      }
    } catch (error: any) {
      console.error('Failed to load BOM:', error)
      if (error.message?.includes('Circular dependency')) {
        toast.error('Circular dependency detected in BOM structure')
      } else {
        toast.error('Failed to load BOM details')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleCreateBOM = () => {
    if (!selectedProduct) {
      toast.error('Please select a product first')
      return
    }
    setFormMode('create')
    setSelectedBOMItems([])
    setFormOpen(true)
  }

  const handleEditBOM = () => {
    if (!bomDetails) return
    setFormMode('edit')
    setSelectedBOMItems(bomDetails.items)
    setFormOpen(true)
  }

  const handleCopyBOM = () => {
    if (!bomDetails) return
    setFormMode('copy')
    setSelectedBOMItems(bomDetails.items)
    setFormOpen(true)
  }

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, item: BOMItem) => {
    setAnchorEl(event.currentTarget)
    setSelectedItem(item)
  }

  const handleMenuClose = () => {
    setAnchorEl(null)
    setSelectedItem(null)
  }

  const handleDeleteClick = (item: BOMItem) => {
    setItemToDelete(item)
    setDeleteDialogOpen(true)
    // Close the menu but keep the selection the dialog works on.
    setAnchorEl(null)
  }

  const handleDeleteConfirm = async () => {
    if (!itemToDelete || !companyId) return

    try {
      await bomService.deleteBOMItem(itemToDelete.id, companyId)
      toast.success('BOM item deleted successfully')
      loadBOMDetails()
    } catch (error) {
      console.error('Failed to delete BOM item:', error)
      toast.error('Failed to delete BOM item')
    } finally {
      setDeleteDialogOpen(false)
      setItemToDelete(null)
    }
  }

  const renderMultiLevelBOM = (node: MultiLevelBOM, level: number = 0) => {
    const indent = level * 40

    return (
      <React.Fragment key={`${node.product_id}-${level}`}>
        <TableRow>
          <TableCell sx={{ pl: `${indent + 16}px` }}>
            {level > 0 && '└─ '}
            {node.product_name}
          </TableCell>
          <TableCell align="center">{level}</TableCell>
          <TableCell align="right">{node.quantity_required.toFixed(3)}</TableCell>
          <TableCell align="right">
            {node.unit_cost ? `₹${node.unit_cost.toFixed(2)}` : '-'}
          </TableCell>
          <TableCell align="right">₹{node.total_cost.toFixed(2)}</TableCell>
        </TableRow>
        {node.children.map((child) => renderMultiLevelBOM(child, level + 1))}
      </React.Fragment>
    )
  }

  const filteredProducts = products.filter(
    (product) =>
      product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.sku.toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Bill of Materials (BOM)</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleCreateBOM}
          disabled={!selectedProduct}
        >
          Create BOM
        </Button>
      </Box>

      {/* Product Selection */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={8}>
              <Autocomplete
                options={filteredProducts}
                getOptionLabel={(option) => `${option.sku} - ${option.name}`}
                value={selectedProduct}
                onChange={(_, value) => setSelectedProduct(value)}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Select Product"
                    placeholder="Search by SKU or name..."
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                )}
                loading={loading}
              />
            </Grid>
            <Grid item xs={12} md={4}>
              {bomDetails && (
                <Box display="flex" gap={1}>
                  <Button
                    variant="outlined"
                    startIcon={<EditIcon />}
                    onClick={handleEditBOM}
                    fullWidth
                  >
                    Edit
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<CopyIcon />}
                    onClick={handleCopyBOM}
                    fullWidth
                  >
                    Copy
                  </Button>
                </Box>
              )}
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* BOM Details */}
      {selectedProduct && (
        <>
          {bomDetails ? (
            <Card>
              <CardContent>
                {/* Product Info */}
                <Box mb={3}>
                  <Typography variant="h6" gutterBottom>
                    {bomDetails.product.sku} - {bomDetails.product.name}
                  </Typography>
                  <Grid container spacing={2}>
                    <Grid item xs={12} md={3}>
                      <Paper sx={{ p: 2 }}>
                        <Typography variant="body2" color="text.secondary">
                          Material Cost
                        </Typography>
                        <Typography variant="h6">
                          ₹{bomDetails.total_material_cost.toFixed(2)}
                        </Typography>
                      </Paper>
                    </Grid>
                    <Grid item xs={12} md={3}>
                      <Paper sx={{ p: 2 }}>
                        <Typography variant="body2" color="text.secondary">
                          Cost with Waste
                        </Typography>
                        <Typography variant="h6">
                          ₹{bomDetails.total_cost_with_waste.toFixed(2)}
                        </Typography>
                      </Paper>
                    </Grid>
                    <Grid item xs={12} md={3}>
                      <Paper sx={{ p: 2 }}>
                        <Typography variant="body2" color="text.secondary">
                          Selling Price
                        </Typography>
                        <Typography variant="h6">
                          ₹{bomDetails.product.selling_price.toFixed(2)}
                        </Typography>
                      </Paper>
                    </Grid>
                    <Grid item xs={12} md={3}>
                      <Paper sx={{ p: 2, bgcolor: 'success.light' }}>
                        <Typography variant="body2" color="success.contrastText">
                          Margin
                        </Typography>
                        <Typography variant="h6" color="success.contrastText">
                          {(
                            ((bomDetails.product.selling_price -
                              bomDetails.total_cost_with_waste) /
                              bomDetails.product.selling_price) *
                            100
                          ).toFixed(1)}
                          %
                        </Typography>
                      </Paper>
                    </Grid>
                  </Grid>
                </Box>

                {/* Tabs */}
                <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)}>
                  <Tab label="Components" icon={<ViewIcon />} iconPosition="start" />
                  <Tab
                    label="Multi-Level BOM"
                    icon={<TreeIcon />}
                    iconPosition="start"
                  />
                  <Tab
                    label="Flattened BOM"
                    icon={<CalculateIcon />}
                    iconPosition="start"
                  />
                  <Tab label="Versions" />
                </Tabs>

                {/* Components Tab */}
                <TabPanel value={tabValue} index={0}>
                  <TableContainer>
                    <Table>
                      <TableHead>
                        <TableRow>
                          <TableCell>Component</TableCell>
                          <TableCell>SKU</TableCell>
                          <TableCell align="right">Quantity</TableCell>
                          <TableCell align="right">Unit Cost</TableCell>
                          <TableCell align="right">Waste %</TableCell>
                          <TableCell align="center">Optional</TableCell>
                          <TableCell>Notes</TableCell>
                          <TableCell align="center">Actions</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {bomDetails.items.map((item) => (
                          <TableRow key={item.id}>
                            <TableCell>{item.component?.name}</TableCell>
                            <TableCell>{item.component?.sku}</TableCell>
                            <TableCell align="right">
                              {item.quantity_required.toFixed(3)}{' '}
                              {item.component?.unit_of_measure}
                            </TableCell>
                            <TableCell align="right">
                              ₹
                              {(
                                item.unit_cost || item.component?.cost_price || 0
                              ).toFixed(2)}
                            </TableCell>
                            <TableCell align="right">
                              {item.waste_percentage.toFixed(1)}%
                            </TableCell>
                            <TableCell align="center">
                              {item.is_optional && (
                                <Chip label="Optional" size="small" />
                              )}
                            </TableCell>
                            <TableCell>{item.notes}</TableCell>
                            <TableCell align="center">
                              <IconButton
                                size="small"
                                onClick={(e) => handleMenuOpen(e, item)}
                              >
                                <MoreVertIcon />
                              </IconButton>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </TabPanel>

                {/* Multi-Level BOM Tab */}
                <TabPanel value={tabValue} index={1}>
                  {multiLevelBOM ? (
                    <TableContainer>
                      <Table>
                        <TableHead>
                          <TableRow>
                            <TableCell>Product</TableCell>
                            <TableCell align="center">Level</TableCell>
                            <TableCell align="right">Quantity</TableCell>
                            <TableCell align="right">Unit Cost</TableCell>
                            <TableCell align="right">Total Cost</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {renderMultiLevelBOM(multiLevelBOM)}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  ) : (
                    <Alert severity="info">
                      No multi-level BOM structure available
                    </Alert>
                  )}
                </TabPanel>

                {/* Flattened BOM Tab */}
                <TabPanel value={tabValue} index={2}>
                  {flattenedBOM.length > 0 ? (
                    <>
                      <Alert severity="info" sx={{ mb: 2 }}>
                        This shows all raw materials required, aggregated across all
                        levels
                      </Alert>
                      <TableContainer>
                        <Table>
                          <TableHead>
                            <TableRow>
                              <TableCell>Material</TableCell>
                              <TableCell align="right">Total Quantity</TableCell>
                              <TableCell align="right">Unit Cost</TableCell>
                              <TableCell align="right">Total Cost</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {flattenedBOM.map((item, index) => (
                              <TableRow key={index}>
                                <TableCell>{item.product_name}</TableCell>
                                <TableCell align="right">
                                  {item.total_quantity.toFixed(3)}
                                </TableCell>
                                <TableCell align="right">
                                  ₹{item.unit_cost.toFixed(2)}
                                </TableCell>
                                <TableCell align="right">
                                  ₹{item.total_cost.toFixed(2)}
                                </TableCell>
                              </TableRow>
                            ))}
                            <TableRow>
                              <TableCell colSpan={3} align="right">
                                <strong>Total:</strong>
                              </TableCell>
                              <TableCell align="right">
                                <strong>
                                  ₹
                                  {flattenedBOM
                                    .reduce((sum, item) => sum + item.total_cost, 0)
                                    .toFixed(2)}
                                </strong>
                              </TableCell>
                            </TableRow>
                          </TableBody>
                        </Table>
                      </TableContainer>
                    </>
                  ) : (
                    <Alert severity="info">No flattened BOM available</Alert>
                  )}
                </TabPanel>

                {/* Versions Tab */}
                <TabPanel value={tabValue} index={3}>
                  {bomDetails.versions.map((version) => (
                    <Accordion key={version.version}>
                      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                        <Box
                          display="flex"
                          justifyContent="space-between"
                          width="100%"
                          alignItems="center"
                        >
                          <Typography>
                            Version {version.version} - Effective:{' '}
                            {new Date(version.effective_date).toLocaleDateString()}
                          </Typography>
                          <Box display="flex" gap={1} mr={2}>
                            {version.is_active && (
                              <Chip label="Active" color="success" size="small" />
                            )}
                            <Chip
                              label={`₹${version.total_cost.toFixed(2)}`}
                              size="small"
                            />
                          </Box>
                        </Box>
                      </AccordionSummary>
                      <AccordionDetails>
                        <TableContainer>
                          <Table size="small">
                            <TableHead>
                              <TableRow>
                                <TableCell>Component</TableCell>
                                <TableCell align="right">Quantity</TableCell>
                                <TableCell align="right">Unit Cost</TableCell>
                                <TableCell align="right">Waste %</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {version.items.map((item) => (
                                <TableRow key={item.id}>
                                  <TableCell>{item.component?.name}</TableCell>
                                  <TableCell align="right">
                                    {item.quantity_required.toFixed(3)}
                                  </TableCell>
                                  <TableCell align="right">
                                    ₹
                                    {(
                                      item.unit_cost || item.component?.cost_price || 0
                                    ).toFixed(2)}
                                  </TableCell>
                                  <TableCell align="right">
                                    {item.waste_percentage.toFixed(1)}%
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      </AccordionDetails>
                    </Accordion>
                  ))}
                </TabPanel>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent>
                <Box textAlign="center" py={4}>
                  <Typography variant="h6" color="text.secondary" gutterBottom>
                    No BOM defined for this product
                  </Typography>
                  <Button
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={handleCreateBOM}
                    sx={{ mt: 2 }}
                  >
                    Create BOM
                  </Button>
                </Box>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* BOM Form Dialog */}
      <BOMForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        companyId={companyId!}
        productId={selectedProduct?.id}
        mode={formMode}
        existingBOM={selectedBOMItems}
        onSuccess={() => {
          setFormOpen(false)
          loadBOMDetails()
        }}
      />

      {/* Context Menu */}
      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleMenuClose}>
        <MenuItem onClick={() => handleDeleteClick(selectedItem!)}>
          <DeleteIcon fontSize="small" sx={{ mr: 1 }} />
          Delete
        </MenuItem>
      </Menu>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete this BOM item? This action cannot be
            undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleDeleteConfirm} color="error" variant="contained">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
