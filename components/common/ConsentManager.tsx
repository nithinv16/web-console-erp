'use client'

import React, { useState, useEffect } from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Checkbox,
  FormControlLabel,
  Box,
  Link,
  Divider,
  Alert
} from '@mui/material'
import { useAuth } from '@/contexts/AuthContext'
import ComplianceService from '@/lib/services/compliance'

interface ConsentManagerProps {
  open: boolean
  onClose: () => void
  onConsentsGiven: () => void
  requiredConsents?: Array<'privacy_policy' | 'terms_of_service' | 'marketing' | 'data_processing' | 'cookies'>
}

export default function ConsentManager({
  open,
  onClose,
  onConsentsGiven,
  requiredConsents = ['privacy_policy', 'terms_of_service']
}: ConsentManagerProps) {
  const { user } = useAuth()
  const [consents, setConsents] = useState({
    privacy_policy: false,
    terms_of_service: false,
    marketing: false,
    data_processing: false,
    cookies: false
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [privacyPolicyVersion, setPrivacyPolicyVersion] = useState<string>('1.0')

  const complianceService = new ComplianceService()

  useEffect(() => {
    if (open) {
      loadCurrentPrivacyPolicy()
      checkExistingConsents()
    }
  }, [open])

  const loadCurrentPrivacyPolicy = async () => {
    try {
      const policy = await complianceService.getCurrentPrivacyPolicy()
      if (policy) {
        setPrivacyPolicyVersion(policy.version)
      }
    } catch (error) {
      console.error('Error loading privacy policy:', error)
    }
  }

  const checkExistingConsents = async () => {
    if (!user?.id) return

    try {
      const userConsents = await complianceService.getUserConsents(user.id)
      const latestConsents = { ...consents }

      for (const consentType of Object.keys(consents)) {
        const latest = userConsents
          .filter((c) => c.consent_type === consentType)
          .sort((a, b) => new Date(b.consent_date).getTime() - new Date(a.consent_date).getTime())[0]

        if (latest) {
          latestConsents[consentType as keyof typeof consents] = latest.consent_given
        }
      }

      setConsents(latestConsents)
    } catch (error) {
      console.error('Error checking existing consents:', error)
    }
  }

  const handleConsentChange = (consentType: keyof typeof consents) => {
    setConsents({
      ...consents,
      [consentType]: !consents[consentType]
    })
  }

  const handleSubmit = async () => {
    if (!user?.id) return

    // Check if all required consents are given
    const missingRequired = requiredConsents.filter((type) => !consents[type])
    if (missingRequired.length > 0) {
      setError('Please accept all required consents to continue')
      return
    }

    setLoading(true)
    setError(null)

    try {
      // Get IP address and user agent
      const ipAddress = await fetch('https://api.ipify.org?format=json')
        .then((res) => res.json())
        .then((data) => data.ip)
        .catch(() => undefined)

      const userAgent = navigator.userAgent

      // Record all consents
      for (const [consentType, consentGiven] of Object.entries(consents)) {
        await complianceService.recordConsent(
          user.id,
          consentType as any,
          consentGiven,
          ipAddress,
          userAgent,
          consentType === 'privacy_policy' ? privacyPolicyVersion : undefined
        )
      }

      onConsentsGiven()
      onClose()
    } catch (err: any) {
      setError(err.message || 'Failed to record consents')
    } finally {
      setLoading(false)
    }
  }

  const allRequiredConsentsGiven = requiredConsents.every((type) => consents[type])

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Privacy & Consent Management</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" paragraph>
          We respect your privacy and are committed to protecting your personal data. Please review and
          accept the following consents to continue using our services.
        </Typography>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <Box sx={{ my: 2 }}>
          <Typography variant="subtitle1" gutterBottom fontWeight="bold">
            Required Consents
          </Typography>

          {requiredConsents.includes('privacy_policy') && (
            <FormControlLabel
              control={
                <Checkbox
                  checked={consents.privacy_policy}
                  onChange={() => handleConsentChange('privacy_policy')}
                />
              }
              label={
                <Typography variant="body2">
                  I have read and accept the{' '}
                  <Link href="/privacy-policy" target="_blank">
                    Privacy Policy
                  </Link>{' '}
                  (Version {privacyPolicyVersion}) *
                </Typography>
              }
            />
          )}

          {requiredConsents.includes('terms_of_service') && (
            <FormControlLabel
              control={
                <Checkbox
                  checked={consents.terms_of_service}
                  onChange={() => handleConsentChange('terms_of_service')}
                />
              }
              label={
                <Typography variant="body2">
                  I accept the{' '}
                  <Link href="/terms-of-service" target="_blank">
                    Terms of Service
                  </Link>{' '}
                  *
                </Typography>
              }
            />
          )}

          {requiredConsents.includes('data_processing') && (
            <FormControlLabel
              control={
                <Checkbox
                  checked={consents.data_processing}
                  onChange={() => handleConsentChange('data_processing')}
                />
              }
              label={
                <Typography variant="body2">
                  I consent to the processing of my personal data as described in the Privacy Policy *
                </Typography>
              }
            />
          )}
        </Box>

        <Divider sx={{ my: 2 }} />

        <Box sx={{ my: 2 }}>
          <Typography variant="subtitle1" gutterBottom fontWeight="bold">
            Optional Consents
          </Typography>

          <FormControlLabel
            control={
              <Checkbox
                checked={consents.marketing}
                onChange={() => handleConsentChange('marketing')}
              />
            }
            label={
              <Typography variant="body2">
                I agree to receive marketing communications and promotional offers
              </Typography>
            }
          />

          <FormControlLabel
            control={
              <Checkbox
                checked={consents.cookies}
                onChange={() => handleConsentChange('cookies')}
              />
            }
            label={
              <Typography variant="body2">
                I accept the use of cookies for analytics and personalization
              </Typography>
            }
          />
        </Box>

        <Divider sx={{ my: 2 }} />

        <Box sx={{ my: 2 }}>
          <Typography variant="subtitle2" gutterBottom fontWeight="bold">
            Your Rights
          </Typography>
          <Typography variant="body2" color="text.secondary" paragraph>
            Under GDPR, you have the right to:
          </Typography>
          <ul style={{ marginTop: 0 }}>
            <Typography component="li" variant="body2" color="text.secondary">
              Access your personal data
            </Typography>
            <Typography component="li" variant="body2" color="text.secondary">
              Rectify inaccurate data
            </Typography>
            <Typography component="li" variant="body2" color="text.secondary">
              Request deletion of your data (Right to be Forgotten)
            </Typography>
            <Typography component="li" variant="body2" color="text.secondary">
              Object to data processing
            </Typography>
            <Typography component="li" variant="body2" color="text.secondary">
              Data portability
            </Typography>
            <Typography component="li" variant="body2" color="text.secondary">
              Withdraw consent at any time
            </Typography>
          </ul>
          <Typography variant="body2" color="text.secondary">
            To exercise these rights, please visit the Compliance settings or contact our Data Protection
            Officer.
          </Typography>
        </Box>

        <Typography variant="caption" color="text.secondary">
          * Required consents
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          variant="contained"
          disabled={!allRequiredConsentsGiven || loading}
        >
          {loading ? 'Saving...' : 'Accept & Continue'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
