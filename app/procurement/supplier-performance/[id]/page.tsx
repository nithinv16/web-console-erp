'use client';

import React from 'react';
import { Container, Box, Button } from '@mui/material';
import { ArrowBack as BackIcon } from '@mui/icons-material';
import { useRouter, useParams } from 'next/navigation';
import SupplierPerformance from '@/components/suppliers/SupplierPerformance';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';

export default function SupplierPerformanceDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const supplierId = params.id as string;

  if (!sellerId) {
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
        companyId={sellerId}
      />
    </Container>
  );
}
