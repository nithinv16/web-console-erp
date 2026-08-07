/**
 * Locale Formatting Example Component
 * 
 * Demonstrates all locale-specific formatting capabilities
 */

'use client';

import React from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Divider,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
} from '@mui/material';
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';

export default function LocaleFormattingExample() {
  const formatting = useLocaleFormatting();

  // Sample data
  const sampleNumber = 1234567.89;
  const sampleCurrency = 1234.56;
  const sampleDate = new Date('2024-03-15T14:30:00');
  const samplePercentage = 45.67;
  const sampleAddress = {
    street: '123 Main Street',
    city: 'Mumbai',
    state: 'Maharashtra',
    postal_code: '400001',
    country: 'India',
  };
  const samplePhone = '9876543210';
  const sampleList = ['Apples', 'Oranges', 'Bananas'];

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        Locale-Specific Formatting Examples
      </Typography>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        Current Locale: <Chip label={formatting.locale} size="small" color="primary" />
      </Typography>

      <Grid container spacing={3} sx={{ mt: 2 }}>
        {/* Number Formatting */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Number Formatting
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Format</TableCell>
                      <TableCell>Result</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell>Standard</TableCell>
                      <TableCell>{formatting.formatNumber(sampleNumber)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Integer</TableCell>
                      <TableCell>{formatting.formatInteger(sampleNumber)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Decimal (2 places)</TableCell>
                      <TableCell>{formatting.formatDecimal(sampleNumber, 2)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Compact</TableCell>
                      <TableCell>{formatting.formatCompactNumber(sampleNumber)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Scientific</TableCell>
                      <TableCell>
                        {formatting.formatNumber(sampleNumber, { notation: 'scientific' })}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* Currency Formatting */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Currency Formatting
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Format</TableCell>
                      <TableCell>Result</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell>Default Currency</TableCell>
                      <TableCell>{formatting.formatCurrency(sampleCurrency)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>With Code</TableCell>
                      <TableCell>{formatting.formatCurrencyWithCode(sampleCurrency)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>With Name</TableCell>
                      <TableCell>{formatting.formatCurrencyWithName(sampleCurrency)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>USD</TableCell>
                      <TableCell>
                        {formatting.formatCurrency(sampleCurrency, { currency: 'USD' })}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>EUR</TableCell>
                      <TableCell>
                        {formatting.formatCurrency(sampleCurrency, { currency: 'EUR' })}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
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
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Format</TableCell>
                      <TableCell>Result</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell>Short Date</TableCell>
                      <TableCell>{formatting.formatShortDate(sampleDate)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Medium Date</TableCell>
                      <TableCell>{formatting.formatMediumDate(sampleDate)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Long Date</TableCell>
                      <TableCell>{formatting.formatLongDate(sampleDate)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Full Date</TableCell>
                      <TableCell>{formatting.formatFullDate(sampleDate)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Time</TableCell>
                      <TableCell>{formatting.formatTime(sampleDate)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Date & Time</TableCell>
                      <TableCell>{formatting.formatDateTime(sampleDate)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Relative Time</TableCell>
                      <TableCell>{formatting.formatRelativeTime(sampleDate)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* Percentage Formatting */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Percentage Formatting
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Format</TableCell>
                      <TableCell>Result</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell>Standard</TableCell>
                      <TableCell>{formatting.formatPercentage(samplePercentage)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>No Decimals</TableCell>
                      <TableCell>
                        {formatting.formatPercentage(samplePercentage, {
                          maximumFractionDigits: 0,
                        })}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>With Sign</TableCell>
                      <TableCell>
                        {formatting.formatPercentage(samplePercentage, {
                          signDisplay: 'always',
                        })}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* Address Formatting */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Address Formatting
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Format</TableCell>
                      <TableCell>Result</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell>Single Line</TableCell>
                      <TableCell>{formatting.formatAddress(sampleAddress)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Without Country</TableCell>
                      <TableCell>
                        {formatting.formatAddress(sampleAddress, { includeCountry: false })}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Multiline</TableCell>
                      <TableCell>
                        <Box component="pre" sx={{ m: 0, whiteSpace: 'pre-wrap' }}>
                          {formatting.formatAddress(sampleAddress, { multiline: true })}
                        </Box>
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Postal Code</TableCell>
                      <TableCell>
                        {formatting.formatPostalCode(sampleAddress.postal_code || '')}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* Phone Number Formatting */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Phone Number Formatting
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Input</TableCell>
                      <TableCell>Formatted</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell>{samplePhone}</TableCell>
                      <TableCell>{formatting.formatPhoneNumber(samplePhone)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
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
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Type</TableCell>
                      <TableCell>Result</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell>Conjunction (and)</TableCell>
                      <TableCell>
                        {formatting.formatList(sampleList, { type: 'conjunction' })}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Disjunction (or)</TableCell>
                      <TableCell>
                        {formatting.formatList(sampleList, { type: 'disjunction' })}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* Unit Formatting */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Unit Formatting
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Unit</TableCell>
                      <TableCell>Result</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell>Kilograms</TableCell>
                      <TableCell>{formatting.formatUnit(25, 'kg')}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Liters</TableCell>
                      <TableCell>{formatting.formatUnit(10.5, 'l')}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Meters</TableCell>
                      <TableCell>{formatting.formatUnit(100, 'm')}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Pieces</TableCell>
                      <TableCell>{formatting.formatUnit(50, 'pcs')}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* Locale Settings */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Locale Settings
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Setting</TableCell>
                      <TableCell>Value</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow>
                      <TableCell>Decimal Separator</TableCell>
                      <TableCell>{formatting.getDecimalSeparator()}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Thousands Separator</TableCell>
                      <TableCell>{formatting.getThousandsSeparator()}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Date Format Pattern</TableCell>
                      <TableCell>{formatting.getDateFormatPattern()}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>24-Hour Format</TableCell>
                      <TableCell>{formatting.uses24HourFormat() ? 'Yes' : 'No'}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>First Day of Week</TableCell>
                      <TableCell>
                        {formatting.getFirstDayOfWeek() === 0 ? 'Sunday' : 'Monday'}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Default Currency</TableCell>
                      <TableCell>{formatting.getLocaleCurrency()}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
