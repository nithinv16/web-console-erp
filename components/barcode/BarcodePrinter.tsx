'use client';

import React, { useRef, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
  TextField,
  Stack,
  IconButton,
  Paper,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Divider
} from '@mui/material';
import {
  Print,
  Download,
  Close,
  QrCode2,
  QrCodeScanner as BarcodeIcon
} from '@mui/icons-material';
import { formatBarcode } from '@/utils/barcode';

interface BarcodePrinterProps {
  open: boolean;
  onClose: () => void;
  product?: {
    id: string;
    sku: string;
    name: string;
    barcode?: string;
    brand?: string;
    mrp?: number;
    batch_number?: string;
    expiry_date?: string;
  };
  type?: 'barcode' | 'qrcode' | 'both';
}

export default function BarcodePrinter({
  open,
  onClose,
  product,
  type = 'barcode'
}: BarcodePrinterProps) {
  const [labelType, setLabelType] = useState<'barcode' | 'qrcode' | 'both'>(type);
  const [labelSize, setLabelSize] = useState<'small' | 'medium' | 'large'>('medium');
  const [quantity, setQuantity] = useState(1);
  const [includeProductName, setIncludeProductName] = useState(true);
  const [includePrice, setIncludePrice] = useState(true);
  const [includeBatch, setIncludeBatch] = useState(true);
  const [includeExpiry, setIncludeExpiry] = useState(true);
  
  const barcodeCanvasRef = useRef<HTMLCanvasElement>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && product?.barcode) {
      generateBarcode();
      if (labelType === 'qrcode' || labelType === 'both') {
        generateQRCode();
      }
    }
  }, [open, product, labelType]);

  const generateBarcode = () => {
    if (!product?.barcode || !barcodeCanvasRef.current) return;

    const canvas = barcodeCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size
    canvas.width = 300;
    canvas.height = 100;

    // Clear canvas
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw barcode bars (simplified representation)
    ctx.fillStyle = 'black';
    const barcode = product.barcode;
    const barWidth = canvas.width / (barcode.length * 2);
    
    for (let i = 0; i < barcode.length; i++) {
      const digit = parseInt(barcode[i]);
      const x = i * barWidth * 2;
      
      // Alternate between thick and thin bars based on digit
      if (digit % 2 === 0) {
        ctx.fillRect(x, 10, barWidth * 1.5, 60);
      } else {
        ctx.fillRect(x, 10, barWidth * 0.8, 60);
      }
    }

    // Draw barcode text
    ctx.fillStyle = 'black';
    ctx.font = '14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(formatBarcode(barcode), canvas.width / 2, 90);
  };

  const generateQRCode = () => {
    if (!product || !qrCanvasRef.current) return;

    const canvas = qrCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size
    canvas.width = 200;
    canvas.height = 200;

    // Clear canvas
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Generate QR code data
    const qrData = JSON.stringify({
      type: 'product',
      id: product.id,
      sku: product.sku,
      name: product.name,
      barcode: product.barcode,
      brand: product.brand,
      mrp: product.mrp,
      batch: product.batch_number,
      expiry: product.expiry_date
    });

    // Draw simplified QR code pattern (in production, use a proper QR library)
    ctx.fillStyle = 'black';
    const moduleSize = 8;
    const modules = 25;
    
    // Draw random pattern for demonstration
    for (let row = 0; row < modules; row++) {
      for (let col = 0; col < modules; col++) {
        // Create a deterministic pattern based on QR data
        const hash = (row * modules + col + qrData.length) % 3;
        if (hash === 0) {
          ctx.fillRect(col * moduleSize, row * moduleSize, moduleSize, moduleSize);
        }
      }
    }

    // Draw finder patterns (corners)
    const drawFinderPattern = (x: number, y: number) => {
      ctx.fillStyle = 'black';
      ctx.fillRect(x, y, moduleSize * 7, moduleSize * 7);
      ctx.fillStyle = 'white';
      ctx.fillRect(x + moduleSize, y + moduleSize, moduleSize * 5, moduleSize * 5);
      ctx.fillStyle = 'black';
      ctx.fillRect(x + moduleSize * 2, y + moduleSize * 2, moduleSize * 3, moduleSize * 3);
    };

    drawFinderPattern(0, 0);
    drawFinderPattern(canvas.width - moduleSize * 7, 0);
    drawFinderPattern(0, canvas.height - moduleSize * 7);
  };

  const handlePrint = () => {
    if (!printRef.current) return;

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    // Safe to document.write: printRef holds markup React already rendered, so product
    // names and other dynamic text were escaped by React. Do not interpolate raw values
    // into this template directly; render them through the React tree instead.
    const labels = Array(quantity).fill(null).map((_, index) => 
      printRef.current?.innerHTML
    ).join('<div style="page-break-after: always;"></div>');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Print Labels</title>
          <style>
            @media print {
              body { margin: 0; padding: 20px; }
              @page { size: auto; margin: 0; }
            }
            body { font-family: Arial, sans-serif; }
            .label { 
              border: 1px solid #ccc; 
              padding: 10px; 
              margin: 10px;
              display: inline-block;
            }
          </style>
        </head>
        <body>
          ${labels}
        </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();
    
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };

  const handleDownload = () => {
    if (!barcodeCanvasRef.current && !qrCanvasRef.current) return;

    const canvas = labelType === 'qrcode' ? qrCanvasRef.current : barcodeCanvasRef.current;
    if (!canvas) return;

    const link = document.createElement('a');
    link.download = `${product?.sku || 'label'}_${labelType}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const getLabelWidth = () => {
    switch (labelSize) {
      case 'small': return 200;
      case 'medium': return 300;
      case 'large': return 400;
      default: return 300;
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
    >
      <DialogTitle>
        <Box display="flex" alignItems="center" justifyContent="space-between">
          <Typography variant="h6">Print Labels</Typography>
          <IconButton onClick={onClose} size="small">
            <Close />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent>
        <Grid container spacing={3}>
          {/* Configuration */}
          <Grid item xs={12} md={6}>
            <Stack spacing={2}>
              <Typography variant="subtitle2" color="text.secondary">
                Label Configuration
              </Typography>

              <FormControl fullWidth size="small">
                <InputLabel>Label Type</InputLabel>
                <Select
                  value={labelType}
                  label="Label Type"
                  onChange={(e) => setLabelType(e.target.value as any)}
                >
                  <MenuItem value="barcode">
                    <Box display="flex" alignItems="center" gap={1}>
                      <BarcodeIcon fontSize="small" />
                      Barcode Only
                    </Box>
                  </MenuItem>
                  <MenuItem value="qrcode">
                    <Box display="flex" alignItems="center" gap={1}>
                      <QrCode2 fontSize="small" />
                      QR Code Only
                    </Box>
                  </MenuItem>
                  <MenuItem value="both">
                    <Box display="flex" alignItems="center" gap={1}>
                      <BarcodeIcon fontSize="small" />
                      <QrCode2 fontSize="small" />
                      Both
                    </Box>
                  </MenuItem>
                </Select>
              </FormControl>

              <FormControl fullWidth size="small">
                <InputLabel>Label Size</InputLabel>
                <Select
                  value={labelSize}
                  label="Label Size"
                  onChange={(e) => setLabelSize(e.target.value as any)}
                >
                  <MenuItem value="small">Small (2&quot; x 1&quot;)</MenuItem>
                  <MenuItem value="medium">Medium (3&quot; x 2&quot;)</MenuItem>
                  <MenuItem value="large">Large (4&quot; x 3&quot;)</MenuItem>
                </Select>
              </FormControl>

              <TextField
                fullWidth
                size="small"
                type="number"
                label="Quantity"
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                inputProps={{ min: 1, max: 100 }}
              />

              <Divider />

              <Typography variant="caption" color="text.secondary">
                Include on Label
              </Typography>

              <Stack spacing={1}>
                <Box display="flex" alignItems="center" justifyContent="space-between">
                  <Typography variant="body2">Product Name</Typography>
                  <Button
                    size="small"
                    variant={includeProductName ? 'contained' : 'outlined'}
                    onClick={() => setIncludeProductName(!includeProductName)}
                  >
                    {includeProductName ? 'Yes' : 'No'}
                  </Button>
                </Box>

                <Box display="flex" alignItems="center" justifyContent="space-between">
                  <Typography variant="body2">Price (MRP)</Typography>
                  <Button
                    size="small"
                    variant={includePrice ? 'contained' : 'outlined'}
                    onClick={() => setIncludePrice(!includePrice)}
                  >
                    {includePrice ? 'Yes' : 'No'}
                  </Button>
                </Box>

                {product?.batch_number && (
                  <Box display="flex" alignItems="center" justifyContent="space-between">
                    <Typography variant="body2">Batch Number</Typography>
                    <Button
                      size="small"
                      variant={includeBatch ? 'contained' : 'outlined'}
                      onClick={() => setIncludeBatch(!includeBatch)}
                    >
                      {includeBatch ? 'Yes' : 'No'}
                    </Button>
                  </Box>
                )}

                {product?.expiry_date && (
                  <Box display="flex" alignItems="center" justifyContent="space-between">
                    <Typography variant="body2">Expiry Date</Typography>
                    <Button
                      size="small"
                      variant={includeExpiry ? 'contained' : 'outlined'}
                      onClick={() => setIncludeExpiry(!includeExpiry)}
                    >
                      {includeExpiry ? 'Yes' : 'No'}
                    </Button>
                  </Box>
                )}
              </Stack>
            </Stack>
          </Grid>

          {/* Preview */}
          <Grid item xs={12} md={6}>
            <Stack spacing={2}>
              <Typography variant="subtitle2" color="text.secondary">
                Label Preview
              </Typography>

              <Paper
                ref={printRef}
                elevation={2}
                sx={{
                  p: 2,
                  width: getLabelWidth(),
                  bgcolor: 'white',
                  border: '1px dashed',
                  borderColor: 'divider'
                }}
              >
                <Stack spacing={1} alignItems="center">
                  {includeProductName && product?.name && (
                    <Typography variant="body2" fontWeight="bold" align="center">
                      {product.name}
                    </Typography>
                  )}

                  {product?.brand && (
                    <Typography variant="caption" color="text.secondary">
                      {product.brand}
                    </Typography>
                  )}

                  {(labelType === 'barcode' || labelType === 'both') && (
                    <canvas
                      ref={barcodeCanvasRef}
                      style={{ maxWidth: '100%', height: 'auto' }}
                    />
                  )}

                  {(labelType === 'qrcode' || labelType === 'both') && (
                    <canvas
                      ref={qrCanvasRef}
                      style={{ maxWidth: '60%', height: 'auto' }}
                    />
                  )}

                  {includePrice && product?.mrp && (
                    <Typography variant="body2" fontWeight="bold">
                      MRP: ₹{product.mrp.toFixed(2)}
                    </Typography>
                  )}

                  {includeBatch && product?.batch_number && (
                    <Typography variant="caption">
                      Batch: {product.batch_number}
                    </Typography>
                  )}

                  {includeExpiry && product?.expiry_date && (
                    <Typography variant="caption">
                      Exp: {new Date(product.expiry_date).toLocaleDateString()}
                    </Typography>
                  )}

                  <Typography variant="caption" color="text.secondary">
                    SKU: {product?.sku}
                  </Typography>
                </Stack>
              </Paper>

              <Typography variant="caption" color="text.secondary" align="center">
                {quantity} label{quantity > 1 ? 's' : ''} will be printed
              </Typography>
            </Stack>
          </Grid>
        </Grid>

        {/* Hidden canvases for generation */}
        <Box sx={{ display: 'none' }}>
          <canvas ref={barcodeCanvasRef} />
          <canvas ref={qrCanvasRef} />
        </Box>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          startIcon={<Download />}
          onClick={handleDownload}
          variant="outlined"
        >
          Download
        </Button>
        <Button
          startIcon={<Print />}
          onClick={handlePrint}
          variant="contained"
        >
          Print
        </Button>
      </DialogActions>
    </Dialog>
  );
}
