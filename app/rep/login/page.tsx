'use client';

/**
 * Staff sign-in for the rep app (F10). Only a phone the seller added to their team can
 * ask for a code. The code proves the phone; the first sign-in links the invite.
 */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Box, Button, Card, CardContent, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import { createClient } from '@/lib/supabase';
import { sendPhoneOtp, verifyPhoneOtp } from '@/lib/services/phone-otp';
import { claimStaffInvites, staffPhoneStatus } from '@/lib/repositories/field-team';

const RESEND_S = 45;

export default function RepLoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  // Signed in, waiting for the route page: its first load can take several seconds.
  const [redirecting, setRedirecting] = useState(false);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get('phone');
    if (p) setPhone(p.replace(/\D/g, '').slice(-10));
  }, []);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const digits = phone.replace(/\D/g, '').slice(-10);

  const send = async () => {
    if (!/^[6-9]\d{9}$/.test(digits)) return setError('Enter your 10-digit mobile number');
    setBusy(true);
    setError(null);
    try {
      if ((await staffPhoneStatus(digits)) !== 'staff') {
        throw new Error('This number is not on a sales team. Ask the owner to add you under Field team.');
      }
      await sendPhoneOtp(supabase, digits);
      setStep('otp');
      setCooldown(RESEND_S);
    } catch (e: any) {
      setError(e?.message || 'Could not send the code');
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!/^\d{4,9}$/.test(otp.trim())) return setError('Enter the code from the SMS');
    setBusy(true);
    setError(null);
    let navigating = false;
    try {
      await verifyPhoneOtp(supabase, digits, otp);
      router.prefetch('/rep');
      const teams = await claimStaffInvites();
      if (teams.length === 0) {
        await supabase.auth.signOut().catch(() => undefined);
        throw new Error('Your access was turned off. Ask the owner.');
      }
      navigating = true;
      setRedirecting(true);
      router.replace('/rep');
    } catch (e: any) {
      setError(e?.message || 'Could not sign in');
    } finally {
      if (!navigating) setBusy(false);
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 2, bgcolor: 'grey.100' }}>
      <Card sx={{ width: '100%', maxWidth: 400 }}>
        <CardContent>
          <Typography variant="h5" fontWeight={700} gutterBottom>Staff sign-in</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            For reps and supervisors of a DukaaOn seller. Use the mobile number your employer added.
          </Typography>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {redirecting ? (
            <Box role="status" aria-live="polite" sx={{ textAlign: 'center', py: 3 }}>
              <CircularProgress size={40} />
              <Typography variant="h6" sx={{ mt: 2 }}>Signing you in…</Typography>
              <Typography variant="body2" color="text.secondary">Opening today&apos;s route. This can take a few seconds.</Typography>
            </Box>
          ) : step === 'phone' ? (
            <Stack spacing={2}>
              <TextField label="Mobile number" value={phone} onChange={(e) => setPhone(e.target.value)} inputProps={{ inputMode: 'numeric' }}
                onKeyDown={(e) => e.key === 'Enter' && send()} />
              <Button variant="contained" size="large" onClick={send} disabled={busy}>{busy ? 'Sending…' : 'Send code'}</Button>
            </Stack>
          ) : (
            <Stack spacing={2}>
              <Typography variant="body2">Code sent to {digits}.</Typography>
              <TextField label="Code" value={otp} onChange={(e) => setOtp(e.target.value)} inputProps={{ inputMode: 'numeric', autoComplete: 'one-time-code' }}
                onKeyDown={(e) => e.key === 'Enter' && verify()} />
              <Button variant="contained" size="large" onClick={verify} disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</Button>
              <Button onClick={send} disabled={busy || cooldown > 0}>{cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}</Button>
              <Button onClick={() => { setStep('phone'); setOtp(''); }} disabled={busy}>Change number</Button>
            </Stack>
          )}
          <Typography variant="body2" sx={{ mt: 3 }}>
            Business owner? <Button size="small" onClick={() => router.push('/login')}>Seller sign-in</Button>
          </Typography>
        </CardContent>
      </Card>
    </Box>
  );
}
