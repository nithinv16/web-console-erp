// @ts-nocheck
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Box,
  Container,
  Typography,
  Stepper,
  Step,
  StepLabel,
  Button,
  Card,
  CardContent,
} from '@mui/material';
import { ArrowBack } from '@mui/icons-material';
import { MigrationWizard } from '@/components/migration/MigrationWizard';

const WIZARD_STEPS = [
  'Select Source',
  'Upload Data',
  'Map Fields',
  'Preview',
  'Import',
];

export default function MigrationWizardPage() {
  const router = useRouter();
  const [activeStep, setActiveStep] = useState(0);

  const handleNext = () => {
    setActiveStep((prev) => Math.min(prev + 1, WIZARD_STEPS.length - 1));
  };

  const handleBack = () => {
    setActiveStep((prev) => Math.max(prev - 1, 0));
  };

  const handleComplete = (projectId: string) => {
    router.push(`/migration/${projectId}`);
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      {/* Header */}
      <Box sx={{ mb: 4 }}>
        <Button
          startIcon={<ArrowBack />}
          onClick={() => router.push('/migration')}
          sx={{ mb: 2 }}
        >
          Back to Migrations
        </Button>

        <Typography variant="h4" gutterBottom>
          Self-Service Migration Wizard
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Import your data in 5 easy steps
        </Typography>
      </Box>

      {/* Progress Stepper */}
      <Card sx={{ mb: 4 }}>
        <CardContent>
          <Stepper activeStep={activeStep} alternativeLabel>
            {WIZARD_STEPS.map((label) => (
              <Step key={label}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>
        </CardContent>
      </Card>

      {/* Wizard Component */}
      <MigrationWizard
        activeStep={activeStep}
        onNext={handleNext}
        onBack={handleBack}
        onComplete={handleComplete}
      />
    </Container>
  );
}
