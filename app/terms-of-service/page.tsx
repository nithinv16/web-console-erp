'use client'

import React from 'react'
import { Box, Typography, Paper, Divider } from '@mui/material'

export default function TermsOfServicePage() {
  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        Terms of Service
      </Typography>

      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" gutterBottom>
          1. Acceptance of Terms
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          By accessing or using the DukaaOn ERP web console (&quot;Service&quot;), you agree to be bound by these
          Terms of Service. If you do not agree, you must not use the Service.
        </Typography>

        <Divider sx={{ my: 2 }} />

        <Typography variant="h6" gutterBottom>
          2. Accounts & Access
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          You are responsible for maintaining the confidentiality of your account credentials and for all
          activities that occur under your account. Access is restricted to verified sellers, wholesalers,
          and manufacturers.
        </Typography>

        <Divider sx={{ my: 2 }} />

        <Typography variant="h6" gutterBottom>
          3. Use of Service
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          You agree not to misuse the Service, including but not limited to interfering with its normal
          operation, attempting unauthorized access, or using it for unlawful purposes. We may suspend or
          terminate access for violations.
        </Typography>

        <Divider sx={{ my: 2 }} />

        <Typography variant="h6" gutterBottom>
          4. Transactions & Billing
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          All transactions, invoices, and purchase orders created via the Service are subject to your
          organization’s commercial terms, including payment schedules, delivery, and returns. Refunds and
          adjustments follow documented procedures.
        </Typography>

        <Divider sx={{ my: 2 }} />

        <Typography variant="h6" gutterBottom>
          5. Intellectual Property
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          The Service and its content are protected by intellectual property laws. You may not copy,
          modify, distribute, or create derivative works without prior written permission.
        </Typography>

        <Divider sx={{ my: 2 }} />

        <Typography variant="h6" gutterBottom>
          6. Disclaimers & Limitation of Liability
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          The Service is provided on an &quot;as is&quot; basis without warranties of any kind. To the maximum extent
          permitted by law, DukaaOn is not liable for indirect or consequential damages arising from use of
          the Service.
        </Typography>

        <Divider sx={{ my: 2 }} />

        <Typography variant="h6" gutterBottom>
          7. Termination
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          We may suspend or terminate access to the Service at any time for violations of these Terms or
          applicable laws. You may stop using the Service at any time.
        </Typography>

        <Divider sx={{ my: 2 }} />

        <Typography variant="h6" gutterBottom>
          8. Governing Law
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          These Terms are governed by applicable laws of India. Disputes will be resolved through
          arbitration or competent courts in the jurisdiction agreed by the parties.
        </Typography>

        <Divider sx={{ my: 2 }} />

        <Typography variant="caption" color="text.secondary">
          Last updated: {new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })}
        </Typography>
      </Paper>
    </Box>
  )
}

