// @ts-nocheck
'use client';

import React from 'react';
import { Container, Box, Button } from '@mui/material';
import { ArrowBack as BackIcon } from '@mui/icons-material';
import { useRouter, useParams } from 'next/navigation';
import SupplierPerformance from '@/components/suppliers/SupplierPerformance';
import { useAuth } from '@/contexts/AuthContext';

export default function SupplierPerformanceDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { user } = useAuth();
  const supplierId = params.id as string;

  if (!user?.company_id) {
    return null;
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Box mb={3}>
        <Button
          startIcon={<BackIcon />}
          onClick={() => router.back()}
        >
          Back to Suppliers
        </Button>
      </Box>

      <SupplierPerformance
        supplierId={supplierId}
        companyId={user.company_id}
      />
    </Container>
  );
}
