'use client'
/**
 * ERP settings.
 *
 * Business profile edits `seller_details` (the record invoices read: the GSTIN's state
 * decides CGST+SGST vs IGST and the place of supply). Document settings live in
 * `company_settings`: bank / UPI details, default terms, quotation validity, and whether
 * the seller's prices include GST (default for new products and new bills).
 */
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Box, Button, Card, CardContent, FormControlLabel, Grid, LinearProgress, Switch, TextField, Typography } from '@mui/material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import { getCompanySettings, saveCompanySettings } from '@/lib/repositories/erp-modules'
import { getStateName, isStructurallyValidGSTIN } from '@/lib/utils/gstin-validator'

const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/
const PIN = /^[1-9][0-9]{5}$/

export default function ErpSettingsPage() {
  const router = useRouter()
  const { user, sellerDetails, refreshUser } = useAuth()
  const sellerId = user?.id || ''
  const [loading, setLoading] = useState(true)
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingDocs, setSavingDocs] = useState(false)
  const [profile, setProfile] = useState({ business_name: '', owner_name: '', gst_number: '', registration_number: '', street: '', city: '', state: '', pincode: '' })
  const [docs, setDocs] = useState({ contact_phone: '', contact_email: '', bank_name: '', bank_account: '', bank_ifsc: '', upi_id: '', default_payment_terms: '', quotation_valid_days: '15', invoice_terms: '', invoice_footer: '' })
  // company_settings.prices_include_gst: default for new products and new bills.
  const [pricesIncludeGst, setPricesIncludeGst] = useState(true)
  const [savingGst, setSavingGst] = useState(false)

  useEffect(() => {
    if (!sellerId) return
    const a = (sellerDetails as any)?.address && typeof (sellerDetails as any).address === 'object' ? (sellerDetails as any).address : {}
    setProfile({
      business_name: sellerDetails?.business_name || '', owner_name: sellerDetails?.owner_name || '',
      gst_number: sellerDetails?.gst_number || '', registration_number: (sellerDetails as any)?.registration_number || '',
      street: (a.street || '').trim(), city: (a.city || '').trim(), state: (a.state || '').trim(), pincode: (a.pincode || '').trim(),
    })
    getCompanySettings(sellerId)
      .then((s) => {
        if (!s) return
        setDocs((d) => Object.fromEntries(Object.keys(d).map((k) => [k, s[k] == null ? (d as any)[k] : String(s[k])])) as any)
        if (typeof s.prices_include_gst === 'boolean') setPricesIncludeGst(s.prices_include_gst)
      })
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false))
  }, [sellerId, sellerDetails])

  const gst = profile.gst_number.trim().toUpperCase()
  const gstState = gst ? getStateName(gst) : null
  const gstError = gst && !isStructurallyValidGSTIN(gst)
    ? 'Not a valid GSTIN (check digit or state code is wrong)'
    : gst && gstState && profile.state && gstState.toLowerCase() !== profile.state.trim().toLowerCase()
      ? `This GSTIN is registered in ${gstState}; the address says ${profile.state}`
      : ''
  const pinError = profile.pincode && !PIN.test(profile.pincode.trim()) ? 'Six digits' : ''
  const ifscError = docs.bank_ifsc && !IFSC.test(docs.bank_ifsc.trim().toUpperCase()) ? 'IFSC looks like SBIN0001234' : ''
  const validDays = Number(docs.quotation_valid_days)

  const saveProfile = async () => {
    if (!profile.business_name.trim() || gstError || pinError) return
    setSavingProfile(true)
    try {
      const { error } = await (createClient() as any)
        .from('seller_details')
        .update({
          business_name: profile.business_name.trim(),
          owner_name: profile.owner_name.trim() || null,
          gst_number: gst || null,
          registration_number: profile.registration_number.trim() || null,
          address: { street: profile.street.trim(), city: profile.city.trim(), state: profile.state.trim(), pincode: profile.pincode.trim() },
          location_address: [profile.street, profile.city, profile.state, profile.pincode].map((s) => s.trim()).filter(Boolean).join(', '),
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', sellerId)
      if (error) throw error
      await refreshUser()
      toast.success('Business profile saved')
    } catch (e: any) {
      toast.error(e.message || 'Could not save')
    } finally {
      setSavingProfile(false)
    }
  }

  const saveDocs = async () => {
    if (ifscError || !(validDays >= 1 && validDays <= 365)) return
    setSavingDocs(true)
    try {
      await saveCompanySettings(sellerId, {
        ...Object.fromEntries(Object.entries(docs).map(([k, v]) => [k, String(v).trim() || null])),
        bank_ifsc: docs.bank_ifsc.trim().toUpperCase() || null,
        quotation_valid_days: validDays,
      })
      toast.success('Document settings saved')
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setSavingDocs(false)
    }
  }

  const saveGstPricing = async (value: boolean) => {
    const previous = pricesIncludeGst
    setPricesIncludeGst(value)
    setSavingGst(true)
    try {
      await saveCompanySettings(sellerId, { prices_include_gst: value })
      toast.success(value ? 'New products and bills: prices include GST' : 'New products and bills: GST added on top')
    } catch (e: any) {
      setPricesIncludeGst(previous)
      toast.error(e.message || 'Could not save')
    } finally {
      setSavingGst(false)
    }
  }

  const p = (k: keyof typeof profile, label: string, props: any = {}) => (
    <TextField label={label} fullWidth value={profile[k]} onChange={(e) => setProfile({ ...profile, [k]: e.target.value })} {...props} />
  )
  const d = (k: keyof typeof docs, label: string, props: any = {}) => (
    <TextField label={label} fullWidth value={docs[k]} onChange={(e) => setDocs({ ...docs, [k]: e.target.value })} {...props} />
  )

  return (
    <PageShell title="Settings" subtitle="Your business details and what appears on quotations, purchase orders and invoices."
      actions={<Button variant="outlined" onClick={() => router.push('/erp/settings/invoice-templates')}>Invoice templates</Button>}>
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>Business profile</Typography>
          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>{p('business_name', 'Business name', { required: true })}</Grid>
            <Grid item xs={12} md={6}>{p('owner_name', 'Owner name')}</Grid>
            <Grid item xs={12} md={6}>{p('gst_number', 'GSTIN', { inputProps: { maxLength: 15, style: { textTransform: 'uppercase' } }, error: !!gstError, helperText: gstError || (gstState ? `Registered in ${gstState}` : 'Decides CGST+SGST or IGST on every invoice') })}</Grid>
            <Grid item xs={12} md={6}>{p('registration_number', 'Registration / licence no.')}</Grid>
            <Grid item xs={12}>{p('street', 'Address')}</Grid>
            <Grid item xs={12} md={4}>{p('city', 'City')}</Grid>
            <Grid item xs={6} md={4}>{p('state', 'State')}</Grid>
            <Grid item xs={6} md={4}>{p('pincode', 'PIN code', { error: !!pinError, helperText: pinError || ' ' })}</Grid>
          </Grid>
          {gst && !gstError && sellerDetails?.gst_number && gst !== sellerDetails.gst_number.toUpperCase() && (
            <Alert severity="warning" sx={{ mt: 2 }}>New invoices will use this GSTIN. Invoices already issued keep the old one.</Alert>
          )}
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
            <Button variant="contained" disabled={savingProfile || !profile.business_name.trim() || !!gstError || !!pinError} onClick={saveProfile}>
              {savingProfile ? 'Saving…' : 'Save business profile'}
            </Button>
          </Box>
        </CardContent>
      </Card>
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>GST on prices</Typography>
          <FormControlLabel
            control={<Switch checked={pricesIncludeGst} disabled={savingGst || loading} onChange={(e) => saveGstPricing(e.target.checked)} />}
            label={pricesIncludeGst ? 'My prices include GST' : 'My prices are before GST (GST added on top)'}
          />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {pricesIncludeGst
              ? 'The customer pays the price shown. On a bill the GST inside it is worked out at each product\'s GST rate and shown separately (₹118 at 18% = ₹100 + ₹18 GST).'
              : 'GST at each product\'s rate is added to the price on a bill (₹100 at 18% = ₹118).'}
            {' '}This is the starting setting for new products and new invoices, orders and quotations; each one can still be changed. Products and documents you already have are not changed.
          </Typography>
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>Documents</Typography>
          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>{d('contact_phone', 'Phone shown on documents')}</Grid>
            <Grid item xs={12} md={6}>{d('contact_email', 'Email shown on documents', { type: 'email' })}</Grid>
            <Grid item xs={12} md={4}>{d('bank_name', 'Bank name')}</Grid>
            <Grid item xs={12} md={4}>{d('bank_account', 'Account number')}</Grid>
            <Grid item xs={12} md={4}>{d('bank_ifsc', 'IFSC', { inputProps: { maxLength: 11, style: { textTransform: 'uppercase' } }, error: !!ifscError, helperText: ifscError || ' ' })}</Grid>
            <Grid item xs={12} md={4}>{d('upi_id', 'UPI ID', { placeholder: 'shop@upi' })}</Grid>
            <Grid item xs={12} md={4}>{d('default_payment_terms', 'Default payment terms', { placeholder: 'e.g. 15 days' })}</Grid>
            <Grid item xs={12} md={4}>{d('quotation_valid_days', 'Quotations valid for (days)', { type: 'number', error: !(validDays >= 1 && validDays <= 365), helperText: ' ' })}</Grid>
            <Grid item xs={12} md={6}>{d('invoice_terms', 'Terms & conditions', { multiline: true, minRows: 3, helperText: 'Pre-filled on new quotations' })}</Grid>
            <Grid item xs={12} md={6}>{d('invoice_footer', 'Footer note', { multiline: true, minRows: 3, placeholder: 'Thank you for your business' })}</Grid>
          </Grid>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
            <Button variant="contained" disabled={savingDocs || !!ifscError || !(validDays >= 1 && validDays <= 365)} onClick={saveDocs}>
              {savingDocs ? 'Saving…' : 'Save document settings'}
            </Button>
          </Box>
        </CardContent>
      </Card>
    </PageShell>
  )
}
