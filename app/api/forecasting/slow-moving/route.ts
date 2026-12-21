import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { SlowMovingAnalyzer } from '@/lib/services/forecasting/slow-moving-analyzer';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * Get slow-moving and dead stock
 * GET /api/forecasting/slow-moving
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
        const movementStatus = searchParams.get('movement_status');
        const clearanceOnly = searchParams.get('clearance_only') === 'true';

        // Get slow-moving stock
        const analysis = await SlowMovingAnalyzer.getSlowMovingStock({
            organizationId: orgUser.organization_id,
            movementStatus: movementStatus as any,
            clearanceOnly,
        });

        return NextResponse.json({
            success: true,
            data: analysis,
        });

    } catch (error: any) {
        console.error('Error fetching slow-moving stock:', error);
        return NextResponse.json(
            { error: publicErrorMessage(error, 'Failed to fetch slow-moving stock') },
            { status: 500 }
        );
    }
}

/**
 * Run slow-moving analysis for all products
 * POST /api/forecasting/slow-moving/analyze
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

        // Run analysis asynchronously
        const analysis = await SlowMovingAnalyzer.analyzeSlowMovingStock(orgUser.organization_id);

        return NextResponse.json({
            success: true,
            message: 'Slow-moving analysis completed',
            data: {
                analyzedProducts: analysis.length,
                slowMoving: analysis.filter(a => a.movementStatus === 'slow').length,
                deadStock: analysis.filter(a => a.movementStatus === 'dead').length,
                clearanceRecommended: analysis.filter(a => a.clearanceRecommended).length,
            },
        });

    } catch (error: any) {
        console.error('Error running slow-moving analysis:', error);
        return NextResponse.json(
            { error: publicErrorMessage(error, 'Failed to run analysis') },
            { status: 500 }
        );
    }
}
