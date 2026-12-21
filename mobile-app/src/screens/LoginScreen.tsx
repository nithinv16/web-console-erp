/**
 * Login Screen
 * Phone + SMS OTP sign-in for registered sellers (no email/password exists).
 */
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Button, HelperText, Text, TextInput } from 'react-native-paper';
import { apiClient, MobileUser, toApiError } from '../services/apiClient';

interface LoginScreenProps {
  onSignedIn: (user: MobileUser) => void;
}

const RESEND_SECONDS = 30;

/** 10-digit Indian mobile (6-9xxxxxxxxx) from what the user typed, or null. */
function indianMobileDigits(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export default function LoginScreen({ onSignedIn }: LoginScreenProps) {
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const sendOtp = async () => {
    const digits = indianMobileDigits(phone);
    if (!digits) {
      setError('Enter a valid 10-digit mobile number');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiClient.requestOtp(`+91${digits}`);
      setStep('otp');
      setOtp('');
      setInfo(`We sent an OTP to +91 ${digits} if it is registered as a seller.`);
      setResendIn(RESEND_SECONDS);
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    const digits = indianMobileDigits(phone);
    if (!digits) {
      setStep('phone');
      return;
    }
    if (!/^\d{4,9}$/.test(otp.trim())) {
      setError('Enter the OTP from the SMS');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const user = await apiClient.verifyOtp(`+91${digits}`, otp.trim());
      onSignedIn(user);
    } catch (e) {
      const apiError = toApiError(e);
      setError(
        apiError.code === 'NOT_A_SELLER'
          ? 'This number is not registered as a seller. Sign up on the web console first.'
          : apiError.message
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.form}>
        <Text variant="headlineSmall" style={styles.title}>
          Sign in
        </Text>

        {step === 'phone' ? (
          <>
            <TextInput
              label="Mobile number"
              mode="outlined"
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              left={<TextInput.Affix text="+91" />}
              value={phone}
              onChangeText={(text: string) => {
                setPhone(text);
                setError(null);
              }}
              maxLength={14}
              editable={!busy}
              onSubmitEditing={sendOtp}
            />
            <Button mode="contained" onPress={sendOtp} loading={busy} disabled={busy} style={styles.button}>
              Send OTP
            </Button>
          </>
        ) : (
          <>
            {info ? <Text style={styles.info}>{info}</Text> : null}
            <TextInput
              label="OTP"
              mode="outlined"
              keyboardType="number-pad"
              autoComplete="sms-otp"
              textContentType="oneTimeCode"
              value={otp}
              onChangeText={(text: string) => {
                setOtp(text.replace(/\D/g, ''));
                setError(null);
              }}
              maxLength={10}
              editable={!busy}
              onSubmitEditing={verify}
            />
            <Button mode="contained" onPress={verify} loading={busy} disabled={busy} style={styles.button}>
              Verify and sign in
            </Button>
            <Button mode="text" onPress={sendOtp} disabled={busy || resendIn > 0}>
              {resendIn > 0 ? `Resend OTP in ${resendIn}s` : 'Resend OTP'}
            </Button>
            <Button
              mode="text"
              onPress={() => {
                setStep('phone');
                setError(null);
                setInfo(null);
              }}
              disabled={busy}
            >
              Change number
            </Button>
          </>
        )}

        <HelperText type="error" visible={!!error}>
          {error}
        </HelperText>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  form: {
    paddingHorizontal: 24,
  },
  title: {
    marginBottom: 24,
    textAlign: 'center',
  },
  info: {
    marginBottom: 12,
    color: '#555',
  },
  button: {
    marginTop: 16,
  },
});
