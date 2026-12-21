import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { ReorderOptimizer } from '@/lib/services/forecasting/reorder-optimizer';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * Get reorder suggestions
 * GET /api/forecasting/reorder-suggestions
 */
export async function GET(request: NextRequest) {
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
        const riskThreshold = parseInt(searchParams.get('risk_threshold') || '20');
        const urgency = searchParams.get('urgency');
        const warehouse_id = searchParams.get('warehouse_id');

        // Get reorder suggestions
        let query = supabase
            .from('reorder_suggestions')
            .select(`
        *,
        products(id, name, sku, cost_price, selling_price)
      `)
            .eq('organization_id', orgUser.organization_id)
            .gte('stockout_risk', riskThreshold)
            .eq('status', 'pending')
            .order('stockout_risk', { ascending: false });

        if (urgency) {
            query = query.eq('urgency_level', urgency);
        }

        if (warehouse_id) {
            query = query.eq('warehouse_id', warehouse_id);
        }

        const { data: suggestions, error: suggestionsError } = await query;

        if (suggestionsError) {
            throw suggestionsError;
        }

        return NextResponse.json({
            success: true,
            data: suggestions?.map(s => ({
                id: s.id,
                product: {
                    id: s.products.id,
                    name: s.products.name,
                    sku: s.products.sku,
                    costPrice: parseFloat(s.products.cost_price || 0),
                    sellingPrice: parseFloat(s.products.selling_price || 0),
                },
                warehouseId: s.warehouse_id,
                currentStock: parseFloat(s.current_stock),
                reorderPoint: parseFloat(s.reorder_point),
                safetyStock: parseFloat(s.safety_stock),
                suggestedOrderQuantity: parseFloat(s.suggested_order_quantity),
                eoq: parseFloat(s.eoq),
                leadTimeDays: s.lead_time_days,
                stockoutRisk: parseFloat(s.stockout_risk),
                stockoutDate: s.stockout_date,
                daysOfStock: parseFloat(s.days_of_stock),
                holdingCost: s.holding_cost ? parseFloat(s.holding_cost) : undefined,
                stockoutCost: s.stockout_cost ? parseFloat(s.stockout_cost) : undefined,
                urgencyLevel: s.urgency_level,
                status: s.status,
                createdAt: s.created_at,
            })) || [],
        });

    } catch (error: any) {
        console.error('Error fetching reorder suggestions:', error);
        return NextResponse.json(
            { error: publicErrorMessage(error, 'Failed to fetch reorder suggestions') },
            { status: 500 }
        );
    }
}

/**
 * Acknowledge/update reorder suggestion
 * PATCH /api/forecasting/reorder-suggestions
 */
export async function PATCH(request: NextRequest) {
    try {
        const supabase = await createClient();

        // Get current user
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json();
        const { suggestionId, status } = body;

        if (!suggestionId || !status) {
            return NextResponse.json(
                { error: 'Suggestion ID and status are required' },
                { status: 400 }
            );
        }

        const { error: updateError } = await supabase
            .from('reorder_suggestions')
            .update({
                status,
                acknowledged_by: user.id,
                acknowledged_at: new Date().toISOString(),
            })
            .eq('id', suggestionId);

        if (updateError) {
            throw updateError;
        }

        return NextResponse.json({
            success: true,
            message: 'Reorder suggestion updated successfully',
        });

    } catch (error: any) {
        console.error('Error updating reorder suggestion:', error);
        return NextResponse.json(
            { error: publicErrorMessage(error, 'Failed to update reorder suggestion') },
            { status: 500 }
        );
    }
}
