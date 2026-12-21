/**
 * Opening Balances Validation API
 * 
 * POST /api/migration/projects/[id]/opening-balances/validate
 * Validate opening balances data before import
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { openingBalancesImporter, OpeningBalancesImportConfig } from '@/lib/services/migration/opening-balances-importer';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = createClient();
    
    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const projectId = (await params).id;
    const body = await request.json();

    // Verify project exists and user has access
    const { data: project, error: projectError } = await supabase
      .from('migration_projects')
      .select('*, companies!inner(id)')
      .eq('id', projectId)
      .single();

    if (projectError || !project) {
      return NextResponse.json(
        { error: 'Migration project not found' },
        { status: 404 }
      );
    }

    // Prepare validation configuration
    const config: OpeningBalancesImportConfig = {
      projectId,
      companyId: project.company_id,
      userId: user.id,
      openingDate: body.openingDate || new Date().toISOString().split('T')[0],
      includeStock: body.includeStock !== false,
      includeLedgers: body.includeLedgers !== false
    };

    // Validate opening balances
    const validationResult = await openingBalancesImporter.validateOpeningBalances(config, {
      stockBalances: body.stockBalances,
      ledgerBalances: body.ledgerBalances
    });

    return NextResponse.json({
      valid: validationResult.valid,
      errors: validationResult.errors,
      warnings: validationResult.warnings,
      summary: validationResult.summary
    });
  } catch (error: any) {
    console.error('Opening balances validation error:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to validate opening balances') },
      { status: 500 }
    );
  }
}
