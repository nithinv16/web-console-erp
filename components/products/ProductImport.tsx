'use client'

import { useState } from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  Alert,
  LinearProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
} from '@mui/material'
import {
  CloudUpload as UploadIcon,
  Download as DownloadIcon,
  CheckCircle as SuccessIcon,
  Error as ErrorIcon,
} from '@mui/icons-material'
import toast from 'react-hot-toast'
import { buildCsv, parseCsv } from '@/lib/utils/csv'

interface ProductImportProps {
  open: boolean
  onClose: () => void
  onImport: (products: any[]) => Promise<{ success: any[]; errors: Array<{ row: number; error: string }> }>
  companyId: string
}

interface ImportResult {
  success: any[]
  errors: Array<{ row: number; error: string }>
}

const CSV_TEMPLATE_HEADERS = [
  'sku',
  'name',
  'description',
  'category_id',
  'brand',
  'unit_of_measure',
  'cost_price',
  'selling_price',
  'mrp',
  'tax_rate',
  'hsn_code',
  'barcode',
  'min_stock_level',
  'max_stock_level',
  'reorder_point',
  'lead_time_days',
  'tracking_method',
  'status',
  'weight',
]

export default function ProductImport({
  open,
  onClose,
  onImport,
  companyId,
}: ProductImportProps) {
  const [loading, setLoading] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const [progress, setProgress] = useState(0)

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0]
    if (selectedFile) {
      if (!selectedFile.name.endsWith('.csv')) {
        toast.error('Please select a CSV file')
        return
      }
      setFile(selectedFile)
      setImportResult(null)
    }
  }

  const downloadTemplate = () => {
    // buildCsv quotes every cell and neutralises spreadsheet formulas.
    const csvContent = buildCsv([
      CSV_TEMPLATE_HEADERS,
      ['PROD001', 'Sample Product', 'Sample description', '', 'Sample Brand', 'PCS', 100, 150, 180, 18, '1234', 'BAR001', 10, 100, 20, 7, 'none', 'active', 0.5],
    ])

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'product_import_template.csv'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(url)
    toast.success('Template downloaded')
  }

  const parseCSV = (text: string): any[] => {
    // Quote-aware: the downloaded template (buildCsv) quotes every cell.
    const records = parseCsv(text)
    if (records.length < 2) {
      throw new Error('CSV file is empty or invalid')
    }

    const headers = records[0]
    const products: any[] = []

    for (let i = 1; i < records.length; i++) {
      const values = records[i]
      const product: any = {}

      headers.forEach((header, index) => {
        const value = values[index]
        
        // Convert numeric fields
        if (['cost_price', 'selling_price', 'mrp', 'tax_rate', 'min_stock_level', 'max_stock_level', 'reorder_point', 'lead_time_days', 'weight'].includes(header)) {
          product[header] = value ? parseFloat(value) : 0
        } else {
          product[header] = value || undefined
        }
      })

      // Set defaults
      product.tracking_method = product.tracking_method || 'none'
      product.status = product.status || 'active'
      product.unit_of_measure = product.unit_of_measure || 'PCS'
      product.images = []
      product.attributes = {}

      products.push(product)
    }

    return products
  }

  const handleImport = async () => {
    if (!file) {
      toast.error('Please select a file')
      return
    }

    try {
      setLoading(true)
      setProgress(0)

      // Read file
      const text = await file.text()
      const products = parseCSV(text)

      if (products.length === 0) {
        toast.error('No products found in file')
        return
      }

      setProgress(30)

      // Validate required fields
      const validationErrors: Array<{ row: number; error: string }> = []
      products.forEach((product, index) => {
        if (!product.sku) {
          validationErrors.push({ row: index + 2, error: 'SKU is required' })
        }
        if (!product.name) {
          validationErrors.push({ row: index + 2, error: 'Name is required' })
        }
        if (product.cost_price > product.selling_price) {
          validationErrors.push({ row: index + 2, error: 'Cost price cannot be greater than selling price' })
        }
      })

      if (validationErrors.length > 0) {
        setImportResult({ success: [], errors: validationErrors })
        setLoading(false)
        return
      }

      setProgress(50)

      // Import products
      const result = await onImport(products)
      setImportResult(result)
      setProgress(100)

      if (result.errors.length === 0) {
        toast.success(`Successfully imported ${result.success.length} products`)
      } else {
        toast.error(
          `Imported ${result.success.length} products with ${result.errors.length} errors`
        )
      }
    } catch (error) {
      console.error('Import error:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to import products')
    } finally {
      setLoading(false)
    }
  }

  const handleClose = () => {
    setFile(null)
    setImportResult(null)
    setProgress(0)
    onClose()
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle>Import Products</DialogTitle>
      <DialogContent dividers>
        <Box sx={{ mb: 3 }}>
          <Alert severity="info" sx={{ mb: 2 }}>
            Upload a CSV file to bulk import products. Download the template to see the required format.
          </Alert>

          <Button
            variant="outlined"
            startIcon={<DownloadIcon />}
            onClick={downloadTemplate}
            sx={{ mb: 2 }}
          >
            Download Template
          </Button>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <input
              accept=".csv"
              style={{ display: 'none' }}
              id="csv-file-upload"
              type="file"
              onChange={handleFileChange}
            />
            <label htmlFor="csv-file-upload">
              <Button
                variant="contained"
                component="span"
                startIcon={<UploadIcon />}
                disabled={loading}
              >
                Select CSV File
              </Button>
            </label>
            {file && (
              <Typography variant="body2" color="text.secondary">
                {file.name}
              </Typography>
            )}
          </Box>
        </Box>

        {loading && (
          <Box sx={{ mb: 3 }}>
            <Typography variant="body2" gutterBottom>
              Importing products...
            </Typography>
            <LinearProgress variant="determinate" value={progress} />
          </Box>
        )}

        {importResult && (
          <Box>
            <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
              <Chip
                icon={<SuccessIcon />}
                label={`${importResult.success.length} Successful`}
                color="success"
                variant="outlined"
              />
              <Chip
                icon={<ErrorIcon />}
                label={`${importResult.errors.length} Errors`}
                color="error"
                variant="outlined"
              />
            </Box>

            {importResult.errors.length > 0 && (
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  Import Errors:
                </Typography>
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Row</TableCell>
                        <TableCell>Error</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {importResult.errors.map((error, index) => (
                        <TableRow key={index}>
                          <TableCell>{error.row}</TableCell>
                          <TableCell>{error.error}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            )}

            {importResult.success.length > 0 && (
              <Box sx={{ mt: 2 }}>
                <Alert severity="success">
                  Successfully imported {importResult.success.length} products
                </Alert>
              </Box>
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose} disabled={loading}>
          {importResult ? 'Close' : 'Cancel'}
        </Button>
        {!importResult && (
          <Button
            onClick={handleImport}
            variant="contained"
            disabled={!file || loading}
          >
            Import
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
