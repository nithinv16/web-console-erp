'use client';

import React from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  Grid,
  Divider,
  Card,
  CardContent,
} from '@mui/material';
import { useTranslations, useLocale, useFormatter } from '@/hooks/useTranslations';
import LanguageSelector from '@/components/common/LanguageSelector';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getRelativeTime,
  formatList,
  formatPercentage,
  formatFileSize,
  getLocaleDirection,
} from '@/lib/utils/i18n-helpers';
import { Locale } from '@/i18n';

/**
 * Example component demonstrating i18n usage
 * 
 * This component shows various ways to use translations and formatting
 * in the DukaaOn ERP system.
 */
export default function I18nExampleComponent() {
  const locale = useLocale() as Locale;
  const format = useFormatter();
  
  // Multiple translation namespaces
  const tCommon = useTranslations('common');
  const tNav = useTranslations('navigation');
  const tInventory = useTranslations('inventory');
  const tSales = useTranslations('sales');
  const tMessages = useTranslations('messages');

  // Sample data
  const sampleDate = new Date('2024-01-15T14:30:00');
  const samplePrice = 1234.56;
  const samplePercentage = 0.1523;
  const sampleFileSize = 1536000; // bytes
  const sampleItems = ['Product A', 'Product B', 'Product C'];

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          Internationalization Example
        </Typography>
        <LanguageSelector />
      </Box>

      <Grid container spacing={3}>
        {/* Basic Translations */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Basic Translations
              </Typography>
              <Divider sx={{ mb: 2 }} />
              
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Typography>
                  <strong>Common Actions:</strong>
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Button variant="contained" size="small">
                    {tCommon('save')}
                  </Button>
                  <Button variant="outlined" size="small">
                    {tCommon('cancel')}
                  </Button>
                  <Button variant="outlined" size="small" color="error">
                    {tCommon('delete')}
                  </Button>
                  <Button variant="outlined" size="small">
                    {tCommon('edit')}
                  </Button>
                </Box>

                <Typography sx={{ mt: 2 }}>
                  <strong>Navigation:</strong>
                </Typography>
                <Typography variant="body2">
                  • {tNav('dashboard')}<br />
                  • {tNav('inventory')}<br />
                  • {tNav('sales')}<br />
                  • {tNav('finance')}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Module-Specific Translations */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Module-Specific Translations
              </Typography>
              <Divider sx={{ mb: 2 }} />
              
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Typography>
                  <strong>Inventory Module:</strong>
                </Typography>
                <Typography variant="body2">
                  • {tInventory('products')}<br />
                  • {tInventory('warehouse')}<br />
                  • {tInventory('stockLevel')}<br />
                  • {tInventory('reorderPoint')}
                </Typography>

                <Typography sx={{ mt: 2 }}>
                  <strong>Sales Module:</strong>
                </Typography>
                <Typography variant="body2">
                  • {tSales('salesOrder')}<br />
                  • {tSales('customer')}<br />
                  • {tSales('quotation')}<br />
                  • {tSales('pipeline')}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Number Formatting */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Number Formatting
              </Typography>
              <Divider sx={{ mb: 2 }} />
              
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Typography variant="body2">
                  <strong>Currency:</strong> {formatCurrency(samplePrice, locale, 'USD')}
                </Typography>
                <Typography variant="body2">
                  <strong>Percentage:</strong> {formatPercentage(samplePercentage, locale)}
                </Typography>
                <Typography variant="body2">
                  <strong>File Size:</strong> {formatFileSize(sampleFileSize, locale)}
                </Typography>
                <Typography variant="body2">
                  <strong>Plain Number:</strong> {format.number(samplePrice)}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Date Formatting */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Date & Time Formatting
              </Typography>
              <Divider sx={{ mb: 2 }} />
              
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Typography variant="body2">
                  <strong>Date:</strong> {formatDate(sampleDate, locale, { dateStyle: 'long' })}
                </Typography>
                <Typography variant="body2">
                  <strong>Date & Time:</strong> {formatDateTime(sampleDate, locale)}
                </Typography>
                <Typography variant="body2">
                  <strong>Relative Time:</strong> {getRelativeTime(sampleDate, locale)}
                </Typography>
                <Typography variant="body2">
                  <strong>Short Date:</strong> {format.dateTime(sampleDate, { dateStyle: 'short' })}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* List Formatting */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                List Formatting
              </Typography>
              <Divider sx={{ mb: 2 }} />
              
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Typography variant="body2">
                  <strong>Conjunction (and):</strong><br />
                  {formatList(sampleItems, locale, 'conjunction')}
                </Typography>
                <Typography variant="body2" sx={{ mt: 1 }}>
                  <strong>Disjunction (or):</strong><br />
                  {formatList(sampleItems, locale, 'disjunction')}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Locale Information */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Locale Information
              </Typography>
              <Divider sx={{ mb: 2 }} />
              
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Typography variant="body2">
                  <strong>Current Locale:</strong> {locale}
                </Typography>
                <Typography variant="body2">
                  <strong>Text Direction:</strong> {getLocaleDirection(locale)}
                </Typography>
                <Typography variant="body2">
                  <strong>Is RTL:</strong> {getLocaleDirection(locale) === 'rtl' ? 'Yes' : 'No'}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Messages */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                System Messages
              </Typography>
              <Divider sx={{ mb: 2 }} />
              
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Typography variant="body2" color="success.main">
                  ✓ {tMessages('saveSuccess')}
                </Typography>
                <Typography variant="body2" color="error.main">
                  ✗ {tMessages('operationFailed')}
                </Typography>
                <Typography variant="body2" color="warning.main">
                  ⚠ {tMessages('unsavedChanges')}
                </Typography>
                <Typography variant="body2" color="info.main">
                  ℹ {tMessages('dataLoaded')}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Usage Instructions */}
      <Paper sx={{ p: 3, mt: 3, bgcolor: 'grey.50' }}>
        <Typography variant="h6" gutterBottom>
          How to Use Translations
        </Typography>
        <Typography variant="body2" component="div">
          <pre style={{ overflow: 'auto', padding: '16px', background: '#fff', borderRadius: '4px' }}>
{`// Import the hook
import { useTranslations } from '@/hooks/useTranslations';

// Use in component
const t = useTranslations('common');

// Use translation
<button>{t('save')}</button>

// Multiple namespaces
const tCommon = useTranslations('common');
const tInventory = useTranslations('inventory');`}
          </pre>
        </Typography>
      </Paper>
    </Box>
  );
}
