'use client';

/**
 * Seller sign-up — wholesalers and manufacturers.
 *
 * Three steps, because `profiles.id` is a foreign key to `auth.users(id)`: the
 * auth user has to exist before there is anywhere to hang the business details.
 *
 *   1. business type + phone  -> pre-check the number, then send an OTP
 *   2. OTP                    -> MSG91 otp-verify creates/authenticates the auth user
 *   3. business details       -> one RPC writes profiles + seller_details together
 *
 * The page resumes rather than restarts: on mount it looks at the existing
 * session and jumps straight to step 3 for anyone who verified their number but
 * never finished the form. `app/login/page.tsx` sends those users here too.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActionArea,
  CircularProgress,
  Container,
  Grid,
  InputAdornment,
  MenuItem,
  Paper,
  Step,
  StepLabel,
  Stepper,
  TextField,
  Typography,
} from '@mui/material';
import {
  Badge,
  Business,
  CheckCircle,
  Factory,
  MyLocation,
  Person,
  Phone,
  Sms,
  Storefront,
} from '@mui/icons-material';
import { toast } from 'react-hot-toast';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { sendPhoneOtp, verifyPhoneOtp } from '@/lib/services/phone-otp';
import { getStateName as getGstinStateName, isStructurallyValidGSTIN } from '@/lib/utils/gstin-validator';
import {
  checkPhoneStatus,
  isValidIndianMobile,
  PhoneCheckUnavailableError,
  describeSignupError,
  getSignupProgress,
  submitSellerSignup,
  type SellerType,
} from '@/lib/services/seller-signup';
import { resolvePostLoginPath } from '@/lib/middleware/path-policy';

/** Validated `?next=` (forwarded by /login from middleware's redirect), else /dashboard. */
function postSignupPath(): string {
  if (typeof window === 'undefined') return '/dashboard';
  return resolvePostLoginPath(new URLSearchParams(window.location.search).get('next'));
}

// Named SignupStep, not Step: `Step` is the MUI Stepper child imported above.
type SignupStep = 'business' | 'otp' | 'details';

const STEPS: { key: SignupStep; label: string }[] = [
  { key: 'business', label: 'Business type' },
  { key: 'otp', label: 'Verify phone' },
  { key: 'details', label: 'Business details' },
];

const SELLER_TYPES: {
  value: SellerType;
  title: string;
  blurb: string;
  Icon: typeof Storefront;
}[] = [
  {
    value: 'wholesaler',
    title: 'Wholesaler / Distributor',
    blurb: 'You buy in bulk and supply retailers.',
    Icon: Storefront,
  },
  {
    value: 'manufacturer',
    title: 'Manufacturer',
    blurb: 'You produce goods and sell them onward.',
    Icon: Factory,
  },
];

// Same shape the form fields and the RPC payload are derived from.
interface DetailsFormValues {
  businessName: string;
  ownerName: string;
  gstNumber: string;
  registrationNumber: string;
  yearsInBusiness: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  description: string;
  manualLat: string;
  manualLng: string;
}

/**
 * Coordinates are not optional decoration.
 *
 * Retailers discover sellers through `get_wholesalers`, `get_manufacturers` and
 * `find_nearby_wholesalers`. All three filter on
 * `latitude IS NOT NULL AND longitude IS NOT NULL` and then gate on distance, so a
 * seller registered without a location exists in the schema but is invisible to
 * every buyer in the DukaaOn app. That is why this is required rather than a
 * nice-to-have, and why the form offers a manual fallback when the browser cannot
 * supply a fix.
 */
type GeoState =
  | { kind: 'idle' }
  | { kind: 'locating' }
  | { kind: 'ok'; lat: number; lng: number; accuracy?: number }
  | { kind: 'failed'; reason: string };

const INDIA_BOUNDS = { minLat: 6, maxLat: 37.5, minLng: 68, maxLng: 97.5 };

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export default function SellerSignupPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  // Only refreshUser is needed: this page manages its own auth steps and must not
  // react to AuthContext's user/loading, which are intentionally empty mid-sign-up.
  const { refreshUser } = useAuth();

  const [step, setStep] = useState<SignupStep>('business');
  const [sellerType, setSellerType] = useState<SellerType>('wholesaler');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [geo, setGeo] = useState<GeoState>({ kind: 'idle' });
  const [showManualCoords, setShowManualCoords] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<DetailsFormValues>({
    defaultValues: {
      businessName: '',
      ownerName: '',
      gstNumber: '',
      registrationNumber: '',
      yearsInBusiness: '',
      street: '',
      city: '',
      state: '',
      pincode: '',
      description: '',
      manualLat: '',
      manualLng: '',
    },
  });

  const captureLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeo({ kind: 'failed', reason: 'This browser cannot report a location.' });
      setShowManualCoords(true);
      return;
    }

    setGeo({ kind: 'locating' });

    navigator.geolocation.getCurrentPosition(
      pos => {
        setGeo({
          kind: 'ok',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        setShowManualCoords(false);
        toast.success('Location captured');
      },
      err => {
        const reason =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was blocked.'
            : err.code === err.POSITION_UNAVAILABLE
              ? 'Your device could not determine a position.'
              : 'Timed out while getting your location.';
        setGeo({ kind: 'failed', reason });
        setShowManualCoords(true);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  }, []);

  // Resume an interrupted sign-up. A user who verified their number but closed the
  // tab has an auth session and no profile row; sending them back to step 1 would
  // burn a second SMS for nothing.
  //
  // Deliberately does NOT gate the render. Most visitors here have no session at
  // all, and blocking the whole page on a session lookup would show every new
  // seller a spinner before the form. Anyone who does have a session gets moved
  // forward a beat later.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const progress = await getSignupProgress();
        if (cancelled || !progress) return;

        if (progress.phone) setPhone(progress.phone);

        if (progress.hasProfile && progress.hasSellerDetails) {
          toast.success('You are already registered. Taking you to your dashboard.');
          window.location.href = postSignupPath();
          return;
        }

        setStep('details');
      } catch (err) {
        console.warn('[signup] could not resume:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const sendOtp = useCallback(
    // MSG91 via the otp-send edge function (see lib/services/phone-otp.ts). The
    // checkPhoneStatus pre-check in handleStartSignup decides whether we send at all.
    async (target: string) => sendPhoneOtp(supabase, target),
    [supabase]
  );

  const handleStartSignup = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isValidIndianMobile(phone)) {
      setError('Please enter a valid 10-digit Indian mobile number (starting with 6-9)');
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Fails closed: if the check cannot run we stop here rather than send an OTP to a
      // number that may already belong to a buyer or seller account.
      const status = await checkPhoneStatus(phone);

      if (status === 'seller') {
        toast('This number is already registered. Please sign in instead.');
        router.push('/login');
        return;
      }

      if (status === 'retailer') {
        setError(
          'This number is registered as a buyer in the DukaaOn app. Seller accounts need a separate number, or contact support to convert it.'
        );
        return;
      }

      if (status === 'other') {
        setError('This number is already in use. Please contact support.');
        return;
      }

      // 'available' and 'seller_incomplete' both continue: the latter finishes the
      // business-details step after verifying.
      await sendOtp(phone);
      setStep('otp');
      toast.success('OTP sent to your phone');
    } catch (err: any) {
      if (err instanceof PhoneCheckUnavailableError) {
        setError(err.userMessage);
        toast.error('Could not check this number');
        return;
      }
      const message: string = err?.message || 'Failed to send OTP';
      setError(
        /rate|security purposes|too many/i.test(message)
          ? message
          : message.toLowerCase().includes('phone')
            ? 'Invalid phone number format. Use 10 digits without the country code.'
            : message
      );
      toast.error('Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();

    if (otp.length < 6) {
      setError('Please enter the 6-digit OTP');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await verifyPhoneOtp(supabase, phone, otp);

      toast.success('Phone number verified');
      setStep('details');
    } catch (err: any) {
      const message: string = err?.message || 'Failed to verify OTP';
      setError(
        message.includes('expired')
          ? 'That OTP has expired. Request a new one.'
          : message.toLowerCase().includes('invalid')
            ? 'Invalid OTP. Please check and try again.'
            : message
      );
      toast.error('Verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setLoading(true);
    setError('');
    try {
      await sendOtp(phone);
      toast.success('New OTP sent');
    } catch (err: any) {
      // Show the real reason (e.g. Supabase's "you can only request this after N seconds").
      setError(err?.message || 'Failed to resend OTP. Please try again.');
      toast.error('Failed to resend OTP');
    } finally {
      setLoading(false);
    }
  };

  /** Browser fix if we have one, otherwise whatever was typed in manually. */
  const resolveCoords = (values: DetailsFormValues): { lat: number; lng: number } | null => {
    if (geo.kind === 'ok') return { lat: geo.lat, lng: geo.lng };

    const lat = Number.parseFloat(values.manualLat);
    const lng = Number.parseFloat(values.manualLng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };

    return null;
  };

  const onSubmitDetails = async (values: DetailsFormValues) => {
    const coords = resolveCoords(values);

    // Blocking rather than warning: without coordinates the marketplace queries
    // skip this seller entirely, so "registered" would be a lie.
    if (!coords) {
      setError(
        'We need your business location before you can finish. Tap "Use my current location", or enter the coordinates manually.'
      );
      setShowManualCoords(true);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const parsedYears = values.yearsInBusiness.trim()
        ? Number.parseInt(values.yearsInBusiness, 10)
        : null;

      const locationAddress = [values.street, values.city, values.state, values.pincode]
        .map(part => part.trim())
        .filter(Boolean)
        .join(', ');

      const result = await submitSellerSignup({
        sellerType,
        businessName: values.businessName,
        ownerName: values.ownerName,
        phoneNumber: phone,
        gstNumber: values.gstNumber,
        registrationNumber: values.registrationNumber,
        yearsInBusiness: parsedYears,
        description: values.description,
        address: {
          street: values.street,
          city: values.city,
          state: values.state,
          pincode: values.pincode,
        },
        locationAddress,
        latitude: coords.lat,
        longitude: coords.lng,
      });

      toast.success(
        result.status === 'pending'
          ? 'Account created. Your business is pending verification.'
          : 'Account created.'
      );

      // AuthContext loaded before the profile row existed, so it is still holding
      // user === null. Refresh it in place and navigate client-side, rather than
      // doing a full document reload: the in-memory session is known-good here
      // (seller_signup_submit just authenticated with it via auth.uid()), whereas a
      // hard reload has to re-read the session from cookies and strands the user on
      // a dashboard with no account if that read comes back empty.
      try {
        await refreshUser();
      } catch (refreshError) {
        console.warn('[signup] refreshUser failed, falling back to reload:', refreshError);
        window.location.href = postSignupPath();
        return;
      }

      router.replace(postSignupPath());
    } catch (err) {
      const message = describeSignupError(err);
      setError(message);
      toast.error('Could not complete sign-up');

      // The session is gone, so no amount of retrying the form will work.
      if (/verify (your )?phone/i.test(message)) {
        setStep('business');
        setOtp('');
      }
    } finally {
      setLoading(false);
    }
  };

  const activeStepIndex = STEPS.findIndex(s => s.key === step);

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 4, md: 6 } }}>
      <Paper
        elevation={8}
        sx={{
          width: '100%',
          p: { xs: 3, md: 4 },
          borderRadius: 3,
          background: 'linear-gradient(135deg, #fff 0%, #f8f9fa 100%)',
        }}
      >
        <Box sx={{ textAlign: 'center', mb: 3 }}>
          <Typography variant="h4" component="h1" gutterBottom color="primary" fontWeight="bold">
            DukaaOn
          </Typography>
          <Typography variant="h6" color="text.secondary">
            Create a seller account
          </Typography>
        </Box>

        <Stepper activeStep={activeStepIndex} sx={{ mb: 4 }} alternativeLabel>
          {STEPS.map(s => (
            <Step key={s.key}>
              <StepLabel>{s.label}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {error && (
          <Alert severity="error" sx={{ mb: 3, borderRadius: 2 }}>
            {error}
          </Alert>
        )}

        {step === 'business' && (
          <form onSubmit={handleStartSignup}>
            <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.5 }}>
              What kind of business is this?
            </Typography>

            <Box
              role="radiogroup"
              aria-label="Business type"
              sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, mb: 3 }}
            >
              {SELLER_TYPES.map(({ value, title, blurb, Icon }) => {
                const selected = sellerType === value;
                return (
                  <Card
                    key={value}
                    variant="outlined"
                    sx={{
                      borderRadius: 2,
                      borderWidth: 2,
                      borderColor: selected ? 'primary.main' : 'divider',
                      bgcolor: selected ? 'action.selected' : 'background.paper',
                    }}
                  >
                    <CardActionArea
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setSellerType(value)}
                      sx={{ p: 2, height: '100%', display: 'block' }}
                    >
                      <Icon color={selected ? 'primary' : 'action'} />
                      <Typography variant="subtitle1" fontWeight={600} sx={{ mt: 1 }}>
                        {title}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {blurb}
                      </Typography>
                    </CardActionArea>
                  </Card>
                );
              })}
            </Box>

            <TextField
              fullWidth
              label="Phone Number"
              type="tel"
              value={phone}
              onChange={e => {
                const value = e.target.value.replace(/\D/g, '');
                if (value.length <= 10) setPhone(value);
              }}
              required
              variant="outlined"
              placeholder="9876543210"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Phone color="action" />
                  </InputAdornment>
                ),
              }}
              sx={{ mb: 3, '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
              helperText="10 digits, no country code. We will text you a verification code."
            />

            <Button
              type="submit"
              fullWidth
              variant="contained"
              size="large"
              disabled={loading || !isValidIndianMobile(phone)}
              sx={{ py: 1.5, borderRadius: 2, textTransform: 'none', fontSize: '1.1rem', fontWeight: 600 }}
            >
              {loading ? <CircularProgress size={24} color="inherit" /> : 'Send OTP'}
            </Button>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={handleVerifyOtp}>
            <Button
              variant="text"
              onClick={() => {
                setStep('business');
                setOtp('');
                setError('');
              }}
              sx={{ mb: 2, textTransform: 'none' }}
            >
              ← Change phone number
            </Button>

            <TextField
              fullWidth
              label="Enter OTP"
              value={otp}
              onChange={e => {
                const value = e.target.value.replace(/\D/g, '');
                if (value.length <= 6) setOtp(value);
              }}
              required
              variant="outlined"
              placeholder="123456"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Sms color="action" />
                  </InputAdornment>
                ),
              }}
              sx={{ mb: 3, '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
              helperText={`Enter the 6-digit code sent to ${phone}`}
            />

            <Button
              type="submit"
              fullWidth
              variant="contained"
              size="large"
              disabled={loading || otp.length < 6}
              sx={{ py: 1.5, borderRadius: 2, textTransform: 'none', fontSize: '1.1rem', fontWeight: 600, mb: 2 }}
            >
              {loading ? <CircularProgress size={24} color="inherit" /> : 'Verify OTP'}
            </Button>

            <Button
              fullWidth
              variant="outlined"
              onClick={handleResendOtp}
              disabled={loading}
              sx={{ py: 1.5, borderRadius: 2, textTransform: 'none' }}
            >
              Resend OTP
            </Button>
          </form>
        )}

        {step === 'details' && (
          <form onSubmit={handleSubmit(onSubmitDetails)}>
            <TextField
              select
              fullWidth
              label="Business type"
              value={sellerType}
              onChange={e => setSellerType(e.target.value as SellerType)}
              sx={{ mb: 2.5, '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
            >
              {SELLER_TYPES.map(t => (
                <MenuItem key={t.value} value={t.value}>
                  {t.title}
                </MenuItem>
              ))}
            </TextField>

            <Grid container spacing={2.5}>
              <Grid item xs={12}>
                <Controller
                  name="businessName"
                  control={control}
                  rules={{
                    required: 'Business name is required',
                    minLength: { value: 2, message: 'Business name is too short' },
                  }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="Business name"
                      required
                      error={!!errors.businessName}
                      helperText={errors.businessName?.message}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <Business color="action" />
                          </InputAdornment>
                        ),
                      }}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12}>
                <Controller
                  name="ownerName"
                  control={control}
                  rules={{
                    required: 'Owner name is required',
                    minLength: { value: 2, message: 'Owner name is too short' },
                  }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="Owner name"
                      required
                      error={!!errors.ownerName}
                      helperText={errors.ownerName?.message}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <Person color="action" />
                          </InputAdornment>
                        ),
                      }}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={7}>
                <Controller
                  name="gstNumber"
                  control={control}
                  rules={{
                    // Shape alone let through the sample number this field used to show
                    // as its placeholder (29ABCDE1234F1Z5, a Karnataka GSTIN with a bad
                    // check digit). The GSTIN's state decides CGST/SGST vs IGST and the
                    // place of supply on every invoice, so it must be real and match.
                    validate: (value, values) => {
                      const gstin = value?.trim().toUpperCase();
                      if (!gstin) return true;
                      if (!GSTIN_PATTERN.test(gstin) || !isStructurallyValidGSTIN(gstin)) {
                        return 'This GSTIN is not valid. Check it against your GST registration certificate.';
                      }
                      const gstState = getGstinStateName(gstin);
                      const typedState = String((values as any)?.state ?? '').trim().toLowerCase();
                      if (gstState && typedState && gstState.toLowerCase() !== typedState) {
                        return `This GSTIN is registered in ${gstState}, but the address state is ${String((values as any).state).trim()}.`;
                      }
                      return true;
                    },
                  }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="GSTIN (optional)"
                      placeholder="15 characters, e.g. 32XXXXX0000X1Z0"
                      inputProps={{ maxLength: 15, style: { textTransform: 'uppercase' } }}
                      error={!!errors.gstNumber}
                      helperText={errors.gstNumber?.message || 'Needed later for GST invoices and filing'}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <Badge color="action" />
                          </InputAdornment>
                        ),
                      }}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={5}>
                <Controller
                  name="yearsInBusiness"
                  control={control}
                  rules={{
                    validate: value => {
                      if (!value?.trim()) return true;
                      const n = Number(value);
                      if (!Number.isInteger(n) || n < 0 || n > 200) return 'Enter a whole number of years';
                      return true;
                    },
                  }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="Years in business (optional)"
                      inputMode="numeric"
                      error={!!errors.yearsInBusiness}
                      helperText={errors.yearsInBusiness?.message}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12}>
                <Controller
                  name="registrationNumber"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} fullWidth label="Registration number (optional)" />
                  )}
                />
              </Grid>

              <Grid item xs={12}>
                <Controller
                  name="street"
                  control={control}
                  rules={{ required: 'Street address is required' }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="Street address"
                      required
                      error={!!errors.street}
                      helperText={errors.street?.message}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="city"
                  control={control}
                  rules={{ required: 'City is required' }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="City"
                      required
                      error={!!errors.city}
                      helperText={errors.city?.message}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="state"
                  control={control}
                  rules={{ required: 'State is required' }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="State"
                      required
                      error={!!errors.state}
                      helperText={errors.state?.message}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Controller
                  name="pincode"
                  control={control}
                  rules={{
                    required: 'PIN code is required',
                    pattern: { value: /^[1-9][0-9]{5}$/, message: 'Enter a valid 6-digit PIN code' },
                  }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      fullWidth
                      label="PIN code"
                      required
                      inputProps={{ maxLength: 6, inputMode: 'numeric' }}
                      error={!!errors.pincode}
                      helperText={errors.pincode?.message}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12}>
                <Controller
                  name="description"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      fullWidth
                      multiline
                      minRows={2}
                      label="What do you sell? (optional)"
                      helperText="Shown to retailers browsing nearby sellers"
                    />
                  )}
                />
              </Grid>

              {/* Location. Required: the DukaaOn app finds sellers by distance, so
                  a seller without coordinates is invisible to every retailer. */}
              <Grid item xs={12}>
                <Box sx={{ p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" gutterBottom>
                    Business location
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Retailers on the DukaaOn app find sellers by distance. Without a location
                    your business will not appear in their search results.
                  </Typography>

                  <Button
                    variant={geo.kind === 'ok' ? 'outlined' : 'contained'}
                    onClick={captureLocation}
                    disabled={geo.kind === 'locating'}
                    startIcon={
                      geo.kind === 'locating' ? (
                        <CircularProgress size={18} color="inherit" />
                      ) : geo.kind === 'ok' ? (
                        <CheckCircle />
                      ) : (
                        <MyLocation />
                      )
                    }
                    sx={{ textTransform: 'none', borderRadius: 2 }}
                  >
                    {geo.kind === 'locating'
                      ? 'Getting your location…'
                      : geo.kind === 'ok'
                        ? 'Location captured — tap to redo'
                        : 'Use my current location'}
                  </Button>

                  {geo.kind === 'ok' && (
                    <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                      {geo.lat.toFixed(5)}, {geo.lng.toFixed(5)}
                      {geo.accuracy ? ` (±${Math.round(geo.accuracy)} m)` : ''}
                    </Typography>
                  )}

                  {geo.kind === 'failed' && (
                    <Alert severity="warning" sx={{ mt: 2, borderRadius: 2 }}>
                      {geo.reason} Enter the coordinates of your business below instead.
                    </Alert>
                  )}

                  {!showManualCoords && geo.kind !== 'ok' && (
                    <Button
                      variant="text"
                      size="small"
                      onClick={() => setShowManualCoords(true)}
                      sx={{ mt: 1, textTransform: 'none' }}
                    >
                      Enter coordinates manually
                    </Button>
                  )}

                  {showManualCoords && (
                    <Grid container spacing={2} sx={{ mt: 1 }}>
                      <Grid item xs={6}>
                        <Controller
                          name="manualLat"
                          control={control}
                          rules={{
                            validate: value => {
                              if (geo.kind === 'ok' || !value?.trim()) return true;
                              const n = Number.parseFloat(value);
                              if (!Number.isFinite(n)) return 'Not a number';
                              if (n < INDIA_BOUNDS.minLat || n > INDIA_BOUNDS.maxLat)
                                return `Expected ${INDIA_BOUNDS.minLat} to ${INDIA_BOUNDS.maxLat}`;
                              return true;
                            },
                          }}
                          render={({ field }) => (
                            <TextField
                              {...field}
                              fullWidth
                              size="small"
                              label="Latitude"
                              placeholder="12.97160"
                              inputMode="decimal"
                              error={!!errors.manualLat}
                              helperText={errors.manualLat?.message}
                            />
                          )}
                        />
                      </Grid>
                      <Grid item xs={6}>
                        <Controller
                          name="manualLng"
                          control={control}
                          rules={{
                            validate: value => {
                              if (geo.kind === 'ok' || !value?.trim()) return true;
                              const n = Number.parseFloat(value);
                              if (!Number.isFinite(n)) return 'Not a number';
                              if (n < INDIA_BOUNDS.minLng || n > INDIA_BOUNDS.maxLng)
                                return `Expected ${INDIA_BOUNDS.minLng} to ${INDIA_BOUNDS.maxLng}`;
                              return true;
                            },
                          }}
                          render={({ field }) => (
                            <TextField
                              {...field}
                              fullWidth
                              size="small"
                              label="Longitude"
                              placeholder="77.59456"
                              inputMode="decimal"
                              error={!!errors.manualLng}
                              helperText={errors.manualLng?.message}
                            />
                          )}
                        />
                      </Grid>
                    </Grid>
                  )}
                </Box>
              </Grid>
            </Grid>

            <Button
              type="submit"
              fullWidth
              variant="contained"
              size="large"
              disabled={loading}
              sx={{ mt: 3, py: 1.5, borderRadius: 2, textTransform: 'none', fontSize: '1.1rem', fontWeight: 600 }}
            >
              {loading ? <CircularProgress size={24} color="inherit" /> : 'Create seller account'}
            </Button>
          </form>
        )}

        <Box sx={{ mt: 3, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            Already have an account?{' '}
            <Button variant="text" size="small" onClick={() => router.push('/login')} sx={{ textTransform: 'none' }}>
              Sign in
            </Button>
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            Your business is reviewed before it appears to retailers. You can start setting up your catalogue right away.
          </Typography>
        </Box>
      </Paper>
    </Container>
  );
}
