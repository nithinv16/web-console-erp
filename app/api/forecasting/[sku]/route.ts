import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * Get demand forecast for a specific product
 * GET /api/forecasting/[sku]
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ sku: string }> }
) {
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

        const { searchParams } = new URL(request.url);
        const warehouseId = searchParams.get('warehouse_id');
        const daysAhead = parseInt(searchParams.get('days_ahead') || '30');

        // Get product by SKU
        const { data: product, error: productError } = await supabase
            .from('products')
            .select('id, name, sku')
            .eq('organization_id', orgUser.organization_id)
            .eq('sku', (await params).sku)
            .single();

        if (productError || !product) {
            return NextResponse.json({ error: 'Product not found' }, { status: 404 });
        }

        // Get forecasts from database
        const endDate = new Date();
        endDate.setDate(endDate.getDate() + daysAhead);

        let query = supabase
            .from('demand_forecasts')
            .select('*')
            .eq('organization_id', orgUser.organization_id)
            .eq('product_id', product.id)
            .gte('forecast_date', new Date().toISOString())
            .lte('forecast_date', endDate.toISOString())
            .order('forecast_date', { ascending: true });

        if (warehouseId) {
            query = query.eq('warehouse_id', warehouseId);
        }

        const { data: forecasts, error: forecastError } = await query;

        if (forecastError) {
            throw forecastError;
        }

        // Get accuracy metrics
        const { data: accuracyMetrics } = await supabase
            .from('forecast_accuracy_metrics')
            .select('*')
            .eq('organization_id', orgUser.organization_id)
            .eq('product_id', product.id)
            .order('measurement_date', { ascending: false })
            .limit(1)
            .single();

        return NextResponse.json({
            success: true,
            data: {
                product: {
                    id: product.id,
                    name: product.name,
                    sku: product.sku,
                },
                forecasts: forecasts?.map(f => ({
                    forecastDate: f.forecast_date,
                    predictedDemand: parseFloat(f.predicted_demand),
                    confidenceLower: parseFloat(f.confidence_lower),
                    confidenceUpper: parseFloat(f.confidence_upper),
                    seasonalFactor: f.seasonal_factor ? parseFloat(f.seasonal_factor) : undefined,
                    trendComponent: f.trend_component ? parseFloat(f.trend_component) : undefined,
                    promotionImpact: f.promotion_impact ? parseFloat(f.promotion_impact) : undefined,
                })) || [],
                accuracy: accuracyMetrics ? {
                    mape: parseFloat(accuracyMetrics.mape),
                    mae: parseFloat(accuracyMetrics.mae),
                    rmse: parseFloat(accuracyMetrics.rmse),
                    measurementDate: accuracyMetrics.measurement_date,
                } : undefined,
            },
        });

    } catch (error: any) {
        console.error('Error fetching forecast:', error);
        return NextResponse.json(
            { error: publicErrorMessage(error, 'Failed to fetch forecast') },
            { status: 500 }
        );
    }
}
