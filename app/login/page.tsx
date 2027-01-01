'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Box,
  TextField,
  Button,
  Typography,
  Alert,
  CircularProgress,
  Container,
  Paper,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions
} from '@mui/material';
import { Phone, Sms } from '@mui/icons-material';
import { createClient } from '../../lib/supabase';
import { toast } from 'react-hot-toast';
import {
  checkPhoneStatus,
  isValidIndianMobile,
  PhoneCheckUnavailableError,
} from '@/lib/services/seller-signup';
import { sendPhoneOtp, verifyPhoneOtp } from '@/lib/services/phone-otp';
import { staffPhoneStatus } from '@/lib/repositories/field-team';
import { resolvePostLoginPath } from '@/lib/middleware/path-policy';

/**
 * `?next=` is set by middleware (buildLoginRedirectPath). Read at navigation time from
 * window.location rather than useSearchParams so the page needs no Suspense boundary.
 */
function readNextParam(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('next');
}

/** Safe post-login destination: a validated same-origin path, else /dashboard. */
function postLoginPath(): string {
  return resolvePostLoginPath(readNextParam());
}

/** /signup, carrying a validated `next` along so sign-up can finish at the same place. */
function signupPathWithNext(): string {
  const next = resolvePostLoginPath(readNextParam(), '');
  return next ? `/signup?next=${encodeURIComponent(next)}` : '/signup';
}

/** Seconds before another OTP may be requested. Supabase enforces its own limit too. */
const RESEND_COOLDOWN_S = 30;

const NOT_REGISTERED = 'This number is not registered as a seller. Create an account to get started.';

/** Supabase's own words for rate limits are specific ("after 42 seconds"); keep them. */
function isRateLimitMessage(message: string): boolean {
  return /rate|security purposes|too many|after \d+ seconds/i.test(message);
}

export default function LoginPage() {
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [loading, setLoading] = useState(false);
  // Signed in, waiting for the next page: its first load can take several seconds.
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const validatePhone = () => {
    if (!isValidIndianMobile(phone)) {
      setError('Please enter a valid 10-digit Indian mobile number (starting with 6-9)');
      return false;
    }
    setError('');
    return true;
  };

  /**
   * Request an OTP for an EXISTING seller account only. New sellers register through
   * /signup. The MSG91 otp-verify function creates an auth user for any number it
   * verifies, so the registration check has to happen here, before a code is sent.
   */
  const requestOtp = async () => {
    const status = await checkPhoneStatus(phone);
    // A rep or supervisor on a seller's team signs in to the rep app instead.
    if (status !== 'seller' && status !== 'seller_incomplete' && (await staffPhoneStatus(phone).catch(() => 'none')) === 'staff') {
      router.push(`/rep/login?phone=${encodeURIComponent(phone.replace(/\D/g, '').slice(-10))}`);
      throw new Error('This number is on a sales team. Opening staff sign-in…');
    }
    if (status === 'available') throw new Error(NOT_REGISTERED);
    if (status === 'retailer') {
      throw new Error(
        'This number is registered as a buyer in the DukaaOn app. The console is only for sellers, wholesalers, and manufacturers.'
      );
    }
    if (status === 'other') throw new Error('This number cannot sign in here. Please contact support.');
    // 'seller' and 'seller_incomplete' continue; the latter finishes sign-up after verifying.
    await sendPhoneOtp(supabase, phone);
    setCooldown(RESEND_COOLDOWN_S);
  };

  const describeOtpRequestError = (err: any): string => {
    if (err instanceof PhoneCheckUnavailableError) return err.userMessage;
    const message: string = err?.message || 'Failed to send OTP';
    if (isRateLimitMessage(message)) return message;
    return message;
  };

  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validatePhone()) return;
    
    setLoading(true);
    setError('');

    try {
      await requestOtp();
      setOtpSent(true);
      setStep('otp');
      toast.success('OTP sent to your phone');
    } catch (err: any) {
      console.error('Error sending OTP:', err?.message ?? err);
      setError(describeOtpRequestError(err));
      toast.error('Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || otp.length < 6) {
      setError('Please enter a valid 6-digit OTP');
      return;
    }
    
    setLoading(true);
    setError('');
    let navigating = false;
    const go = (path: string) => {
      navigating = true;
      setRedirecting(true);
      router.push(path);
    };

    try {
      const user = await verifyPhoneOtp(supabase, phone, otp);
      // Start loading the console while the account is checked.
      router.prefetch(postLoginPath());
      // Check if user profile exists and is a seller.
      // maybeSingle(), not single(): "no profile yet" is a normal state now that
      // sellers can register here, and it should route to /signup rather than
      // dead-end with an error.
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (profileError) {
        console.error('Error fetching profile:', profileError);
        throw new Error('Could not load your profile. Please try again.');
      }

      // Verified phone, no profile row: an unfinished sign-up. The session is live,
      // so /signup resumes straight at the business-details step.
      if (!profile) {
        toast('Let\u2019s finish setting up your seller account.');
        go(signupPathWithNext());
        return;
      }

      // Only allow sellers, wholesalers, and manufacturers
      if (!['seller', 'wholesaler', 'manufacturer'].includes(profile.role)) {
        // verifyOtp already created a live session for this buyer account. End it before
        // reporting the error, or the console would stay signed in as a retailer.
        await supabase.auth.signOut().catch(() => undefined);
        throw new Error('Access denied. This console is only for sellers, wholesalers, and manufacturers.');
      }

      // A seller with no seller_details row cannot use the ERP at all: every
      // command in 20260901000000_transactional_erp_commands.sql raises 42501
      // without it. Send them to /signup to fill in the business details.
      const { data: sellerDetails } = await supabase
        .from('seller_details')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!sellerDetails) {
        toast('Please complete your business details to continue.');
        go(signupPathWithNext());
        return;
      }

      go(postLoginPath());
    } catch (err: any) {
      console.error('Error verifying OTP:', err);
      let errorMsg = err.message || 'Failed to verify OTP';
      
      if (errorMsg.includes('expired')) {
        errorMsg = 'OTP has expired. Please request a new code.';
      } else if (errorMsg.includes('invalid')) {
        errorMsg = 'Invalid OTP. Please check and try again.';
      }
      
      setError(errorMsg);
      toast.error('OTP verification failed');
    } finally {
      // Still loading while the next page opens; this page goes away when it does.
      if (!navigating) setLoading(false);
    }
  };

  const handleResendOTP = async () => {
    if (cooldown > 0) return;
    setLoading(true);
    setError('');

    try {
      await requestOtp();
      toast.success('New OTP sent to your phone');
    } catch (err: any) {
      // Show the real reason, e.g. "For security purposes, you can only request this
      // after 45 seconds", rather than a generic failure.
      setError(describeOtpRequestError(err));
      toast.error('Failed to resend OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleBackToPhone = () => {
    setStep('phone');
    setOtp('');
    setError('');
    setOtpSent(false);
  };

  return (
    <Container maxWidth="sm" sx={{ height: '100vh', display: 'flex', alignItems: 'center' }}>
      <Paper
        elevation={8}
        sx={{
          width: '100%',
          p: 4,
          borderRadius: 3,
          background: 'linear-gradient(135deg, #fff 0%, #f8f9fa 100%)'
        }}
      >
        <Box sx={{ textAlign: 'center', mb: 4 }}>
          <Typography variant="h4" component="h1" gutterBottom color="primary" fontWeight="bold">
            DukaaOn
          </Typography>
          <Typography variant="h6" color="text.secondary">
            Seller Console
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {step === 'phone' ? 'Enter your phone number to continue' : `Enter OTP sent to +91 ${phone}`}
          </Typography>
        </Box>

        {redirecting ? (
          <Box role="status" aria-live="polite" sx={{ textAlign: 'center', py: 4 }}>
            <CircularProgress size={40} />
            <Typography variant="h6" sx={{ mt: 2 }}>Signing you in…</Typography>
            <Typography variant="body2" color="text.secondary">Opening your console. This can take a few seconds.</Typography>
          </Box>
        ) : step === 'phone' ? (
          <form onSubmit={handleSendOTP}>
            <Box sx={{ mb: 3 }}>
              <TextField
                fullWidth
                label="Phone Number"
                type="tel"
                value={phone}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, '');
                  if (value.length <= 10) {
                    setPhone(value);
                  }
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
                sx={{
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 2,
                  }
                }}
                helperText="Enter your 10-digit mobile number (+91 is added automatically)"
              />
            </Box>

            {error && (
              <Alert severity="error" sx={{ mb: 3, borderRadius: 2 }}>
                {error}
              </Alert>
            )}

            <Button
              type="submit"
              fullWidth
              variant="contained"
              size="large"
              disabled={loading || !isValidIndianMobile(phone)}
              sx={{
                py: 1.5,
                borderRadius: 2,
                textTransform: 'none',
                fontSize: '1.1rem',
                fontWeight: 600
              }}
            >
              {loading ? (
                <CircularProgress size={24} color="inherit" />
              ) : (
                'Send OTP'
              )}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOTP}>
            <Box sx={{ mb: 2 }}>
              <Button
                variant="text"
                onClick={handleBackToPhone}
                sx={{ mb: 2, textTransform: 'none' }}
              >
                ← Change Phone Number
              </Button>
            </Box>
            
            <Box sx={{ mb: 3 }}>
              <TextField
                fullWidth
                label="Enter OTP"
                type="text"
                value={otp}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, '');
                  if (value.length <= 6) {
                    setOtp(value);
                  }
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
                sx={{
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 2,
                  }
                }}
                helperText="Enter the 6-digit OTP sent to your phone"
              />
            </Box>

            {error && (
              <Alert severity="error" sx={{ mb: 3, borderRadius: 2 }}>
                {error}
              </Alert>
            )}

            <Button
              type="submit"
              fullWidth
              variant="contained"
              size="large"
              disabled={loading || otp.length < 6}
              sx={{
                py: 1.5,
                borderRadius: 2,
                textTransform: 'none',
                fontSize: '1.1rem',
                fontWeight: 600,
                mb: 2
              }}
            >
              {loading ? (
                <CircularProgress size={24} color="inherit" />
              ) : (
                'Verify OTP'
              )}
            </Button>
            
            <Button
              fullWidth
              variant="outlined"
              onClick={handleResendOTP}
              disabled={loading || cooldown > 0}
              sx={{
                py: 1.5,
                borderRadius: 2,
                textTransform: 'none',
                fontSize: '1rem'
              }}
            >
              {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
            </Button>
          </form>
        )}

        <Box sx={{ mt: 3, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            New wholesaler or manufacturer?{' '}
            <Button
              variant="text"
              size="small"
              onClick={() => router.push('/signup')}
              sx={{ textTransform: 'none' }}
            >
              Create an account
            </Button>
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            Need help? Contact support
          </Typography>
        </Box>
      </Paper>
    </Container>
  );
}