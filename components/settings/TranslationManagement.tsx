'use client';

import React, { useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Button,
  IconButton,
  Tabs,
  Tab,
  Alert,
  Chip,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import SaveIcon from '@mui/icons-material/Save';
import CancelIcon from '@mui/icons-material/Cancel';
import DownloadIcon from '@mui/icons-material/Download';
import UploadIcon from '@mui/icons-material/Upload';
import { locales, localeLabels, type Locale } from '@/i18n';

interface TranslationKey {
  key: string;
  namespace: string;
  translations: Record<Locale, string>;
}

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`translation-tabpanel-${index}`}
      aria-labelledby={`translation-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

export default function TranslationManagement() {
  const [selectedTab, setSelectedTab] = useState(0);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<Record<Locale, string>>({} as Record<Locale, string>);

  // Sample translation keys - in production, this would be loaded from the translation files
  const namespaces = ['common', 'navigation', 'auth', 'inventory', 'sales', 'purchase', 'finance'];
  
  const sampleTranslations: TranslationKey[] = [
    {
      key: 'save',
      namespace: 'common',
      translations: {
        en: 'Save',
        hi: 'सहेजें',
        es: 'Guardar',
        fr: 'Enregistrer',
        ar: 'حفظ',
        zh: '保存',
      },
    },
    {
      key: 'cancel',
      namespace: 'common',
      translations: {
        en: 'Cancel',
        hi: 'रद्द करें',
        es: 'Cancelar',
        fr: 'Annuler',
        ar: 'إلغاء',
        zh: '取消',
      },
    },
  ];

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setSelectedTab(newValue);
    setEditingKey(null);
  };

  const handleEdit = (key: string, translations: Record<Locale, string>) => {
    setEditingKey(key);
    setEditValues(translations);
  };

  const handleSave = (key: string) => {
    // In production, this would save to the translation files
    console.log('Saving translations for key:', key, editValues);
    setEditingKey(null);
  };

  const handleCancel = () => {
    setEditingKey(null);
    setEditValues({} as Record<Locale, string>);
  };

  const handleExport = () => {
    // Export translations as JSON
    const dataStr = JSON.stringify(sampleTranslations, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
    const exportFileDefaultName = `translations-${namespaces[selectedTab]}.json`;

    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  };

  const handleImport = () => {
    // In production, this would open a file picker and import translations
    alert('Import functionality would be implemented here');
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h5" component="h1">
          Translation Management
        </Typography>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Button
            variant="outlined"
            startIcon={<DownloadIcon />}
            onClick={handleExport}
          >
            Export
          </Button>
          <Button
            variant="outlined"
            startIcon={<UploadIcon />}
            onClick={handleImport}
          >
            Import
          </Button>
        </Box>
      </Box>

      <Alert severity="info" sx={{ mb: 3 }}>
        Manage translations for all supported languages. Changes will be reflected across the application.
      </Alert>

      <Paper>
        <Tabs
          value={selectedTab}
          onChange={handleTabChange}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          {namespaces.map((namespace, index) => (
            <Tab key={namespace} label={namespace} id={`translation-tab-${index}`} />
          ))}
        </Tabs>

        {namespaces.map((namespace, index) => (
          <TabPanel key={namespace} value={selectedTab} index={index}>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Key</TableCell>
                    {locales.map((locale) => (
                      <TableCell key={locale}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          {localeLabels[locale]}
                          <Chip label={locale.toUpperCase()} size="small" />
                        </Box>
                      </TableCell>
                    ))}
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sampleTranslations
                    .filter((t) => t.namespace === namespace)
                    .map((translation) => (
                      <TableRow key={translation.key}>
                        <TableCell>
                          <Typography variant="body2" fontFamily="monospace">
                            {translation.key}
                          </Typography>
                        </TableCell>
                        {locales.map((locale) => (
                          <TableCell key={locale}>
                            {editingKey === translation.key ? (
                              <TextField
                                fullWidth
                                size="small"
                                value={editValues[locale] || ''}
                                onChange={(e) =>
                                  setEditValues({
                                    ...editValues,
                                    [locale]: e.target.value,
                                  })
                                }
                                dir={locale === 'ar' ? 'rtl' : 'ltr'}
                              />
                            ) : (
                              <Typography
                                variant="body2"
                                dir={locale === 'ar' ? 'rtl' : 'ltr'}
                              >
                                {translation.translations[locale]}
                              </Typography>
                            )}
                          </TableCell>
                        ))}
                        <TableCell align="right">
                          {editingKey === translation.key ? (
                            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => handleSave(translation.key)}
                              >
                                <SaveIcon />
                              </IconButton>
                              <IconButton
                                size="small"
                                color="default"
                                onClick={handleCancel}
                              >
                                <CancelIcon />
                              </IconButton>
                            </Box>
                          ) : (
                            <IconButton
                              size="small"
                              onClick={() =>
                                handleEdit(translation.key, translation.translations)
                              }
                            >
                              <EditIcon />
                            </IconButton>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>
        ))}
      </Paper>
    </Box>
  );
}
