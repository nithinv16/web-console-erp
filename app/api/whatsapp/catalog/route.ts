/**
 * WhatsApp Catalog Sharing API
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { enforceRateLimit } from '@/lib/middleware/rate-limit';
import { catalogSharingService } from '@/lib/services/whatsapp/catalog-sharing';

export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    // Outbound WhatsApp messages cost money and use the business sender: per-user limit.
    const limited = await enforceRateLimit('whatsapp-send', auth.context.userId, { capacity: 30 });
    if (limited) return limited;
    const body = await request.json();
    const { phoneNumber, customerId, categoryId, productIds, limit } = body;

    if (!phoneNumber) {
      return NextResponse.json(
        { error: 'Missing required field: phoneNumber' },
        { status: 400 }
      );
    }

    const result = await catalogSharingService.shareCatalog({
      phoneNumber,
      customerId,
      categoryId,
      productIds,
      limit,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error sharing catalog:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

