// @ts-nocheck
'use client';

/**
 * Simplified POS Interface for Kirana Stores
 * Large buttons, minimal fields, optimized for quick billing
 * Requirements: 8.1
 */

import { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  TextField,
  Typography,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert
} from '@mui/material';
import {
  Add as AddIcon,
  Remove as RemoveIcon,
  Delete as DeleteIcon,
  ShoppingCart as CartIcon,
  Payment as PaymentIcon,
  Receipt as ReceiptIcon
} from '@mui/icons-material';
import { posInterfaceService, POSCart, POSPayment } from '@/lib/services/pos-interface';

export default function POSPage() {
  const [cart, setCart] = useState<POSCart>(posInterfaceService.createEmptyCart());
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI' | 'CARD'>('CASH');
  const [billResult, setBillResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  // Search products
  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      const results = await posInterfaceService.searchProducts(searchQuery);
      setSearchResults(results);
    } catch (err) {
      setError('Failed to search products');
    }
  };

  // Add product to cart
  const handleAddToCart = async (productId: string) => {
    try {
      const updatedCart = await posInterfaceService.addToCart(cart, productId, 1);
      setCart(updatedCart);
      setSearchQuery('');
      setSearchResults([]);
      setError(null);
    } catch (err) {
      setError('Failed to add product to cart');
    }
  };

  // Update quantity
  const handleUpdateQuantity = (itemId: string, change: number) => {
    const item = cart.items.find(i => i.id === itemId);
    if (item) {
      const newQuantity = item.quantity + change;
      if (newQuantity > 0) {
        const updatedCart = posInterfaceService.updateQuantity(cart, itemId, newQuantity);
        setCart(updatedCart);
      }
    }
  };

  // Remove item
  const handleRemoveItem = (itemId: string) => {
    const updatedCart = posInterfaceService.removeFromCart(cart, itemId);
    setCart(updatedCart);
  };

  // Open payment dialog
  const handleCheckout = () => {
    setPaymentAmount(cart.grandTotal.toFixed(2));
    setPaymentDialogOpen(true);
  };

  // Process payment
  const handleProcessPayment = async () => {
    try {
      const payment: POSPayment = {
        method: paymentMethod,
        amount: parseFloat(paymentAmount)
      };

      const result = await posInterfaceService.processBill(cart, null, payment);
      setBillResult(result);
      setCart(posInterfaceService.createEmptyCart());
      setPaymentDialogOpen(false);
      setError(null);
    } catch (err) {
      setError('Failed to process payment');
    }
  };

  // Clear cart
  const handleClearCart = () => {
    setCart(posInterfaceService.createEmptyCart());
  };

  return (
    <Box sx={{ p: 3, maxWidth: 1400, mx: 'auto' }}>
      <Typography variant="h4" gutterBottom sx={{ fontWeight: 'bold', mb: 3 }}>
        🛒 Quick Billing POS
      </Typography>

      {error && (
        <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {billResult && (
        <Alert severity="success" onClose={() => setBillResult(null)} sx={{ mb: 2 }}>
          Bill #{billResult.invoiceNumber} created successfully! 
          {billResult.changeAmount > 0 && ` Change: ₹${billResult.changeAmount.toFixed(2)}`}
        </Alert>
      )}

      <Grid container spacing={3}>
        {/* Left Panel - Product Search */}
        <Grid item xs={12} md={5}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Add Products
              </Typography>

              <TextField
                fullWidth
                label="Search by name or scan barcode"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                sx={{ mb: 2 }}
                autoFocus
              />

              <Button
                fullWidth
                variant="contained"
                size="large"
                onClick={handleSearch}
                sx={{ mb: 2, height: 56 }}
              >
                Search Products
              </Button>

              {/* Search Results */}
              {searchResults.length > 0 && (
                <Box sx={{ mt: 2 }}>
                  <Typography variant="subtitle2" gutterBottom>
                    Search Results:
                  </Typography>
                  {searchResults.map((product) => (
                    <Card
                      key={product.id}
                      sx={{ mb: 1, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                      onClick={() => handleAddToCart(product.id)}
                    >
                      <CardContent sx={{ py: 1 }}>
                        <Typography variant="body1" fontWeight="bold">
                          {product.name}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          ₹{product.selling_price} | Stock: {product.quantity_on_hand}
                        </Typography>
                      </CardContent>
                    </Card>
                  ))}
                </Box>
              )}

              {/* Quick Add Buttons */}
              <Box sx={{ mt: 3 }}>
                <Typography variant="subtitle2" gutterBottom>
                  Quick Actions:
                </Typography>
                <Grid container spacing={1}>
                  <Grid item xs={6}>
                    <Button
                      fullWidth
                      variant="outlined"
                      size="large"
                      sx={{ height: 80 }}
                    >
                      Recent Items
                    </Button>
                  </Grid>
                  <Grid item xs={6}>
                    <Button
                      fullWidth
                      variant="outlined"
                      size="large"
                      sx={{ height: 80 }}
                    >
                      Favorites
                    </Button>
                  </Grid>
                </Grid>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Right Panel - Cart */}
        <Grid item xs={12} md={7}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6">
                  <CartIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
                  Cart ({cart.items.length} items)
                </Typography>
                <Button
                  variant="outlined"
                  color="error"
                  onClick={handleClearCart}
                  disabled={cart.items.length === 0}
                >
                  Clear Cart
                </Button>
              </Box>

              {/* Cart Items */}
              {cart.items.length === 0 ? (
                <Box sx={{ textAlign: 'center', py: 8 }}>
                  <Typography variant="h6" color="text.secondary">
                    Cart is empty
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Search and add products to start billing
                  </Typography>
                </Box>
              ) : (
                <>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Product</TableCell>
                        <TableCell align="center">Qty</TableCell>
                        <TableCell align="right">Rate</TableCell>
                        <TableCell align="right">Amount</TableCell>
                        <TableCell align="center">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {cart.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell>
                            <Typography variant="body2" fontWeight="bold">
                              {item.productName}
                            </Typography>
                            {item.discount > 0 && (
                              <Typography variant="caption" color="success.main">
                                {item.discount}% off
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell align="center">
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <IconButton
                                size="small"
                                onClick={() => handleUpdateQuantity(item.id, -1)}
                              >
                                <RemoveIcon />
                              </IconButton>
                              <Typography sx={{ mx: 1, minWidth: 30, textAlign: 'center' }}>
                                {item.quantity}
                              </Typography>
                              <IconButton
                                size="small"
                                onClick={() => handleUpdateQuantity(item.id, 1)}
                              >
                                <AddIcon />
                              </IconButton>
                            </Box>
                          </TableCell>
                          <TableCell align="right">₹{item.rate.toFixed(2)}</TableCell>
                          <TableCell align="right">₹{item.amount.toFixed(2)}</TableCell>
                          <TableCell align="center">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => handleRemoveItem(item.id)}
                            >
                              <DeleteIcon />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>

                  {/* Cart Summary */}
                  <Box sx={{ mt: 3, p: 2, bgcolor: 'grey.50', borderRadius: 1 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                      <Typography>Subtotal:</Typography>
                      <Typography>₹{cart.subtotal.toFixed(2)}</Typography>
                    </Box>
                    {cart.totalDiscount > 0 && (
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                        <Typography color="success.main">Discount:</Typography>
                        <Typography color="success.main">-₹{cart.totalDiscount.toFixed(2)}</Typography>
                      </Box>
                    )}
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                      <Typography>Tax:</Typography>
                      <Typography>₹{cart.totalTax.toFixed(2)}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', pt: 1, borderTop: 2 }}>
                      <Typography variant="h6" fontWeight="bold">Total:</Typography>
                      <Typography variant="h6" fontWeight="bold">₹{cart.grandTotal.toFixed(2)}</Typography>
                    </Box>
                  </Box>

                  {/* Checkout Button */}
                  <Button
                    fullWidth
                    variant="contained"
                    size="large"
                    color="success"
                    onClick={handleCheckout}
                    sx={{ mt: 2, height: 60, fontSize: '1.2rem' }}
                    startIcon={<PaymentIcon />}
                  >
                    Proceed to Payment
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Payment Dialog */}
      <Dialog open={paymentDialogOpen} onClose={() => setPaymentDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          <PaymentIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
          Process Payment
        </DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <Typography variant="h4" align="center" gutterBottom>
              ₹{cart.grandTotal.toFixed(2)}
            </Typography>

            <Typography variant="subtitle1" gutterBottom sx={{ mt: 3 }}>
              Payment Method:
            </Typography>
            <Grid container spacing={1} sx={{ mb: 3 }}>
              <Grid item xs={4}>
                <Button
                  fullWidth
                  variant={paymentMethod === 'CASH' ? 'contained' : 'outlined'}
                  onClick={() => setPaymentMethod('CASH')}
                  sx={{ height: 60 }}
                >
                  Cash
                </Button>
              </Grid>
              <Grid item xs={4}>
                <Button
                  fullWidth
                  variant={paymentMethod === 'UPI' ? 'contained' : 'outlined'}
                  onClick={() => setPaymentMethod('UPI')}
                  sx={{ height: 60 }}
                >
                  UPI
                </Button>
              </Grid>
              <Grid item xs={4}>
                <Button
                  fullWidth
                  variant={paymentMethod === 'CARD' ? 'contained' : 'outlined'}
                  onClick={() => setPaymentMethod('CARD')}
                  sx={{ height: 60 }}
                >
                  Card
                </Button>
              </Grid>
            </Grid>

            <TextField
              fullWidth
              label="Amount Received"
              type="number"
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(e.target.value)}
              sx={{ mb: 2 }}
            />

            {parseFloat(paymentAmount) > cart.grandTotal && (
              <Alert severity="info">
                Change to return: ₹{(parseFloat(paymentAmount) - cart.grandTotal).toFixed(2)}
              </Alert>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPaymentDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleProcessPayment}
            disabled={parseFloat(paymentAmount) < cart.grandTotal}
          >
            Complete Payment
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
