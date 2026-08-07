// @ts-nocheck
'use client';

/**
 * Supplier Form Component
 * 
 * Comprehensive form for creating and editing suppliers with full details
 * including contacts, documents, and contracts.
 * 
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.8
 */

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Grid,
  MenuItem,
  Box,
  Tabs,
  Tab,
  Typography,
  IconButton,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Chip,
  Rating,
  Alert,
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Upload as UploadIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import { useForm, Controller } from 'react-hook-form';
import { Supplier } from '@/types/erp';
import { CreateSupplierRequest } from '@/types/api';
import { supplierService, SupplierContact, SupplierDocument, SupplierContract } from '@/lib/services/supplier';
import toast from 'react-hot-toast';

interface SupplierFormProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  supplier?: Supplier | null;
  companyId: string;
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
      id={`supplier-tabpanel-${index}`}
      aria-labelledby={`supplier-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );
}

export default function SupplierForm({
  open,
  onClose,
  onSuccess,
  supplier,
  companyId,
}: SupplierFormProps) {
  const [loading, setLoading] = useState(false);
  const [tabValue, setTabValue] = useState(0);
  const [contacts, setContacts] = useState<SupplierContact[]>([]);
  const [documents, setDocuments] = useState<SupplierDocument[]>([]);
  const [contracts, setContracts] = useState<SupplierContract[]>([]);
  const [showContactForm, setShowContactForm] = useState(false);
  const [showContractForm, setShowContractForm] = useState(false);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateSupplierRequest>({
    defaultValues: {
      company_id: companyId,
      name: '',
      contact_person: '',
      email: '',
      phone: '',
      gst_number: '',
      pan_number: '',
      payment_terms: '',
      credit_limit: 0,
      rating: 3,
      address: {
        street: '',
        city: '',
        state: '',
        postal_code: '',
        country: 'India',
      },
      bank_details: {
        account_holder_name: '',
        account_number: '',
        bank_name: '',
        ifsc_code: '',
        branch: '',
      },
    },
  });

  useEffect(() => {
    if (supplier) {
      reset({
        company_id: supplier.company_id,
        name: supplier.name,
        contact_person: supplier.contact_person || '',
        email: supplier.email || '',
        phone: supplier.phone || '',
        gst_number: supplier.gst_number || '',
        pan_number: supplier.pan_number || '',
        payment_terms: supplier.payment_terms || '',
        credit_limit: supplier.credit_limit || 0,
        rating: supplier.rating || 3,
        address: supplier.address || {
          street: '',
          city: '',
          state: '',
          postal_code: '',
          country: 'India',
        },
        bank_details: supplier.bank_details || {
          account_holder_name: '',
          account_number: '',
          bank_name: '',
          ifsc_code: '',
          branch: '',
        },
      });

      // Load related data
      loadSupplierData(supplier.id);
    } else {
      reset({
        company_id: companyId,
        name: '',
        contact_person: '',
        email: '',
        phone: '',
        gst_number: '',
        pan_number: '',
        payment_terms: '',
        credit_limit: 0,
        rating: 3,
        address: {
          street: '',
          city: '',
          state: '',
          postal_code: '',
          country: 'India',
        },
        bank_details: {
          account_holder_name: '',
          account_number: '',
          bank_name: '',
          ifsc_code: '',
          branch: '',
        },
      });
      setContacts([]);
      setDocuments([]);
      setContracts([]);
    }
  }, [supplier, companyId, reset]);

  const loadSupplierData = async (supplierId: string) => {
    try {
      const [contactsData, documentsData, contractsData] = await Promise.all([
        supplierService.getSupplierContacts(supplierId),
        supplierService.getSupplierDocuments(supplierId),
        supplierService.getSupplierContracts(supplierId),
      ]);

      setContacts(contactsData);
      setDocuments(documentsData);
      setContracts(contractsData);
    } catch (error) {
      console.error('Error loading supplier data:', error);
    }
  };

  const onSubmit = async (data: CreateSupplierRequest) => {
    setLoading(true);
    try {
      if (supplier) {
        await supplierService.updateSupplier(supplier.id, { ...data, id: supplier.id });
        toast.success('Supplier updated successfully');
      } else {
        await supplierService.createSupplier(data);
        toast.success('Supplier created successfully');
      }
      onSuccess();
      onClose();
    } catch (error: any) {
      console.error('Error saving supplier:', error);
      toast.error(error.message || 'Failed to save supplier');
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleUploadDocument = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!supplier || !event.target.files || event.target.files.length === 0) return;

    const file = event.target.files[0];
    setLoading(true);

    try {
      const document = await supplierService.uploadDocument(
        supplier.id,
        file,
        'general',
        'current-user' // Replace with actual user ID
      );
      setDocuments([...documents, document]);
      toast.success('Document uploaded successfully');
    } catch (error: any) {
      console.error('Error uploading document:', error);
      toast.error(error.message || 'Failed to upload document');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box display="flex" justifyContent="space-between" alignItems="center">
          <Typography variant="h6">
            {supplier ? 'Edit Supplier' : 'Add New Supplier'}
          </Typography>
          <IconButton onClick={onClose} size="small">
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent dividers>
        <Tabs value={tabValue} onChange={handleTabChange} sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tab label="Basic Details" />
          <Tab label="Address & Bank" />
          <Tab label="Contacts" disabled={!supplier} />
          <Tab label="Documents" disabled={!supplier} />
          <Tab label="Contracts" disabled={!supplier} />
        </Tabs>

        <form onSubmit={handleSubmit(onSubmit)}>
          {/* Tab 0: Basic Details */}
          <TabPanel value={tabValue} index={0}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="name"
                  control={control}
                  rules={{ required: 'Supplier name is required' }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Supplier Name"
                      fullWidth
                      required
                      error={!!errors.name}
                      helperText={errors.name?.message}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="contact_person"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Contact Person" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="email"
                  control={control}
                  rules={{
                    pattern: {
                      value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                      message: 'Invalid email address',
                    },
                  }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Email"
                      type="email"
                      fullWidth
                      error={!!errors.email}
                      helperText={errors.email?.message}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="phone"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Phone" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="gst_number"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="GST Number" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="pan_number"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="PAN Number" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="payment_terms"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Payment Terms" fullWidth />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="credit_limit"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Credit Limit"
                      type="number"
                      fullWidth
                      onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Box sx={{ mt: 1 }}>
                  <Typography component="legend">Rating</Typography>
                  <Controller
                    name="rating"
                    control={control}
                    render={({ field }) => (
                      <Rating
                        name="supplier-rating"
                        value={Number(field.value) || 3}
                        onChange={(event, newValue) => {
                          field.onChange(newValue);
                        }}
                      />
                    )}
                  />
                </Box>
              </Grid>
            </Grid>
          </TabPanel>

          {/* Tab 1: Address & Bank */}
          <TabPanel value={tabValue} index={1}>
            <Typography variant="subtitle1" gutterBottom>
              Address Details
            </Typography>
            <Grid container spacing={2} sx={{ mb: 3 }}>
              <Grid item xs={12}>
                <Controller
                  name="address.street"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Street Address" fullWidth />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="address.city"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="City" fullWidth />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="address.state"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="State" fullWidth />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="address.postal_code"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Postal Code" fullWidth />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="address.country"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Country" fullWidth />
                  )}
                />
              </Grid>
            </Grid>

            <Typography variant="subtitle1" gutterBottom sx={{ mt: 2 }}>
              Bank Details
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="bank_details.account_holder_name"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Account Holder Name" fullWidth />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="bank_details.account_number"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Account Number" fullWidth />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="bank_details.bank_name"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Bank Name" fullWidth />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Controller
                  name="bank_details.ifsc_code"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="IFSC Code" fullWidth />
                  )}
                />
              </Grid>
              <Grid item xs={12}>
                <Controller
                  name="bank_details.branch"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Branch" fullWidth />
                  )}
                />
              </Grid>
            </Grid>
          </TabPanel>

          {/* Tab 2: Contacts */}
          <TabPanel value={tabValue} index={2}>
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
              <Typography variant="subtitle1">Contacts List</Typography>
              <Button
                variant="outlined"
                startIcon={<AddIcon />}
                size="small"
                onClick={() => setShowContactForm(true)}
              >
                Add Contact
              </Button>
            </Box>

            {contacts.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No contacts added yet.
              </Typography>
            ) : (
              <List>
                {contacts.map((contact) => (
                  <ListItem key={contact.id}>
                    <ListItemText
                      primary={contact.name}
                      secondary={`${contact.designation || 'No Designation'} | Email: ${contact.email || 'N/A'} | Phone: ${contact.phone || 'N/A'}`}
                    />
                    <ListItemSecondaryAction>
                      {contact.is_primary && (
                        <Chip label="Primary" color="primary" size="small" sx={{ mr: 1 }} />
                      )}
                      <IconButton
                        edge="end"
                        aria-label="delete"
                        onClick={async () => {
                          try {
                            await supplierService.deleteSupplierContact(contact.id);
                            setContacts(contacts.filter((c) => c.id !== contact.id));
                            toast.success('Contact deleted');
                          } catch (e) {
                            toast.error('Failed to delete contact');
                          }
                        }}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </ListItemSecondaryAction>
                  </ListItem>
                ))}
              </List>
            )}
          </TabPanel>

          {/* Tab 3: Documents */}
          <TabPanel value={tabValue} index={3}>
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
              <Typography variant="subtitle1">Uploaded Documents</Typography>
              <Button variant="outlined" component="label" startIcon={<UploadIcon />} size="small">
                Upload Document
                <input type="file" hidden onChange={handleUploadDocument} />
              </Button>
            </Box>

            {documents.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No documents uploaded yet.
              </Typography>
            ) : (
              <List>
                {documents.map((doc) => (
                  <ListItem key={doc.id}>
                    <ListItemText
                      primary={doc.document_name}
                      secondary={`Type: ${doc.document_type} | Size: ${(doc.file_size / 1024).toFixed(1)} KB`}
                    />
                    <ListItemSecondaryAction>
                      <IconButton
                        edge="end"
                        aria-label="delete"
                        onClick={async () => {
                          try {
                            await supplierService.deleteDocument(doc.id);
                            setDocuments(documents.filter((d) => d.id !== doc.id));
                            toast.success('Document deleted');
                          } catch (e) {
                            toast.error('Failed to delete document');
                          }
                        }}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </ListItemSecondaryAction>
                  </ListItem>
                ))}
              </List>
            )}
          </TabPanel>

          {/* Tab 4: Contracts */}
          <TabPanel value={tabValue} index={4}>
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
              <Typography variant="subtitle1">Contracts</Typography>
              <Button
                variant="outlined"
                startIcon={<AddIcon />}
                size="small"
                onClick={() => setShowContractForm(true)}
              >
                Add Contract
              </Button>
            </Box>

            {contracts.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No contracts added yet.
              </Typography>
            ) : (
              <List>
                {contracts.map((contract) => (
                  <ListItem key={contract.id}>
                    <ListItemText
                      primary={`Contract #${contract.contract_number}`}
                      secondary={`Valid: ${new Date(contract.start_date).toLocaleDateString()} - ${new Date(contract.end_date).toLocaleDateString()} | Value: ${contract.value || 'N/A'}`}
                    />
                    <ListItemSecondaryAction>
                      <Chip
                        label={contract.status}
                        color={contract.status === 'active' ? 'success' : 'default'}
                        size="small"
                        sx={{ mr: 1 }}
                      />
                      <IconButton
                        edge="end"
                        aria-label="delete"
                        onClick={async () => {
                          try {
                            await supplierService.deleteSupplierContract(contract.id);
                            setContracts(contracts.filter((c) => c.id !== contract.id));
                            toast.success('Contract deleted');
                          } catch (e) {
                            toast.error('Failed to delete contract');
                          }
                        }}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </ListItemSecondaryAction>
                  </ListItem>
                ))}
              </List>
            )}
          </TabPanel>

          <DialogActions sx={{ px: 3, pb: 3 }}>
            <Button onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" color="primary" disabled={loading}>
              {supplier ? 'Save Changes' : 'Create Supplier'}
            </Button>
          </DialogActions>
        </form>
      </DialogContent>

      {/* Add Contact Dialog */}
      <Dialog open={showContactForm} onClose={() => setShowContactForm(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Add New Contact</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField id="contact-name" label="Name" fullWidth required />
            <TextField id="contact-designation" label="Designation" fullWidth />
            <TextField id="contact-email" label="Email" type="email" fullWidth />
            <TextField id="contact-phone" label="Phone" fullWidth />
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <input type="checkbox" id="contact-primary" />
              <label htmlFor="contact-primary">Primary Contact</label>
            </Box>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowContactForm(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={async () => {
              if (!supplier) return;
              const nameEl = document.getElementById('contact-name') as HTMLInputElement;
              const desEl = document.getElementById('contact-designation') as HTMLInputElement;
              const emailEl = document.getElementById('contact-email') as HTMLInputElement;
              const phoneEl = document.getElementById('contact-phone') as HTMLInputElement;
              const primEl = document.getElementById('contact-primary') as HTMLInputElement;

              if (!nameEl.value) {
                toast.error('Name is required');
                return;
              }

              try {
                setLoading(true);
                const contact = await supplierService.addSupplierContact({
                  supplier_id: supplier.id,
                  name: nameEl.value,
                  designation: desEl.value,
                  email: emailEl.value,
                  phone: phoneEl.value,
                  is_primary: primEl.checked,
                });
                setContacts([...contacts, contact]);
                toast.success('Contact added successfully');
                setShowContactForm(false);
              } catch (e) {
                toast.error('Failed to add contact');
              } finally {
                setLoading(false);
              }
            }}
          >
            Add
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add Contract Dialog */}
      <Dialog open={showContractForm} onClose={() => setShowContractForm(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Add New Contract</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField id="contract-number" label="Contract Number" fullWidth required />
            <TextField id="contract-start" label="Start Date" type="date" InputLabelProps={{ shrink: true }} fullWidth required />
            <TextField id="contract-end" label="End Date" type="date" InputLabelProps={{ shrink: true }} fullWidth required />
            <TextField id="contract-value" label="Contract Value" type="number" fullWidth />
            <TextField id="contract-terms" label="Terms & Conditions" multiline rows={3} fullWidth />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowContractForm(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={async () => {
              if (!supplier) return;
              const numEl = document.getElementById('contract-number') as HTMLInputElement;
              const startEl = document.getElementById('contract-start') as HTMLInputElement;
              const endEl = document.getElementById('contract-end') as HTMLInputElement;
              const valEl = document.getElementById('contract-value') as HTMLInputElement;
              const termsEl = document.getElementById('contract-terms') as HTMLInputElement;

              if (!numEl.value || !startEl.value || !endEl.value) {
                toast.error('Contract number, start date, and end date are required');
                return;
              }

              try {
                setLoading(true);
                const contract = await supplierService.addSupplierContract({
                  supplier_id: supplier.id,
                  contract_number: numEl.value,
                  start_date: startEl.value,
                  end_date: endEl.value,
                  value: parseFloat(valEl.value) || undefined,
                  terms: termsEl.value,
                  status: 'active',
                });
                setContracts([...contracts, contract]);
                toast.success('Contract added successfully');
                setShowContractForm(false);
              } catch (e) {
                toast.error('Failed to add contract');
              } finally {
                setLoading(false);
              }
            }}
          >
            Add
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
}