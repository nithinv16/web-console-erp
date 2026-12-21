import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { ForecastingService } from '@/lib/services/forecasting/forecasting-service';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * Generate demand forecast for a product
 * POST /api/forecasting/generate
 */
export async function POST(request: NextRequest) {
    try {
        const supabase = await createClient();

        // Get current user
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // Get organization
        const { data: orgUser } = await supabase
            .from('organization_users')
            .select('organization_id')
            .eq('user_id', user.id)
            .single();

        if (!orgUser) {
            return NextResponse.json({ error: 'No organization found' }, { status: 404 });
        }

        const body = await request.json();
        const { productId, warehouseId, daysAhead } = body;

        if (!productId) {
            return NextResponse.json({ error: 'Product ID is required' }, { status: 400 });
        }

        // Generate forecast
        const forecast = await ForecastingService.generateForecast({
            organizationId: orgUser.organization_id,
            productId,
            warehouseId,
            daysAhead,
        });

        return NextResponse.json({
            success: true,
            data: forecast,
        });

    } catch (error: any) {
        console.error('Error generating forecast:', error);
        return NextResponse.json(
            { error: publicErrorMessage(error, 'Failed to generate forecast') },
            { status: 500 }
        );
    }
}
