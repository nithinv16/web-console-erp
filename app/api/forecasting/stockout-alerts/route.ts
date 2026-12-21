import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { StockoutAlertSystem } from '@/lib/services/forecasting/stockout-alert-system';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * Get active stockout alerts
 * GET /api/forecasting/stockout-alerts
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
        const severity = searchParams.get('severity');

        // Get active alerts
        const alerts = await StockoutAlertSystem.getActiveAlerts({
            organizationId: orgUser.organization_id,
            severity: severity as any,
        });

        return NextResponse.json({
            success: true,
            data: alerts,
        });

    } catch (error: any) {
        console.error('Error fetching stockout alerts:', error);
        return NextResponse.json(
            { error: publicErrorMessage(error, 'Failed to fetch stockout alerts') },
            { status: 500 }
        );
    }
}

/**
 * Acknowledge/resolve/dismiss alert
 * PATCH /api/forecasting/stockout-alerts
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
        const { alertId, action } = body;

        if (!alertId || !action) {
            return NextResponse.json(
                { error: 'Alert ID and action are required' },
                { status: 400 }
            );
        }

        switch (action) {
            case 'acknowledge':
                await StockoutAlertSystem.acknowledgeAlert({ alertId, userId: user.id });
                break;
            case 'resolve':
                await StockoutAlertSystem.resolveAlert({ alertId, userId: user.id });
                break;
            case 'dismiss':
                await StockoutAlertSystem.dismissAlert({ alertId, userId: user.id });
                break;
            default:
                return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
        }

        return NextResponse.json({
            success: true,
            message: `Alert ${action}d successfully`,
        });

    } catch (error: any) {
        console.error('Error updating alert:', error);
        return NextResponse.json(
            { error: publicErrorMessage(error, 'Failed to update alert') },
            { status: 500 }
        );
    }
}
