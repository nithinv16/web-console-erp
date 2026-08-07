// @ts-nocheck
/**
 * Sign-off Workflow Service
 * 
 * Manages customer and CA sign-offs before migration go-live
 */

import { createClient } from '@/lib/supabase/server';

export interface SignoffChecklist {
    itemCode: string;
    itemTitle: string;
    itemDescription?: string;
    isMandatory: boolean;
    isCompleted: boolean;
    completedAt?: Date;
    notes?: string;
}

export interface SignoffRequest {
    migrationProjectId: string;
    signoffType: 'customer' | 'ca' | 'technical';
    signoffBy: string; // User ID
    signoffEmail: string;
    signoffName: string;
    signoffRole?: string;
    comments?: string;
    checklistData: SignoffChecklist[];
}

export interface SignoffStatus {
    id: string;
    signoffType: 'customer' | 'ca' | 'technical';
    status: 'pending' | 'approved' | 'rejected' | 'expired';
    signoffBy?: string;
    signoffName?: string;
    signedAt?: Date;
    comments?: string;
    checklist: SignoffChecklist[];
    completionPercentage: number;
}

export class SignoffWorkflowService {
    /**
     * Initialize sign-off for a migration project
     */
    static async initializeSignoffs(migrationProjectId: string): Promise<void> {
        const supabase = await createClient();

        // Get checklist templates for each type
        const { data: checklists } = await supabase
            .from('signoff_checklists')
            .select('*')
            .order('display_order');

        if (!checklists) return;

        // Group by signoff type
        const checklistsByType: Record<string, any[]> = {
            customer: [],
            ca: [],
            technical: [],
        };

        checklists.forEach(item => {
            if (checklistsByType[item.signoff_type]) {
                checklistsByType[item.signoff_type].push({
                    itemCode: item.item_code,
                    itemTitle: item.item_title,
                    itemDescription: item.item_description,
                    isMandatory: item.is_mandatory,
                    isCompleted: false,
                });
            }
        });

        // Create pending sign-offs
        const signoffs = ['customer', 'ca', 'technical'].map(type => ({
            migration_project_id: migrationProjectId,
            signoff_type: type,
            status: 'pending',
            checklist_data: checklistsByType[type],
            expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
        }));

        await supabase.from('migration_signoffs').insert(signoffs);
    }

    /**
     * Get sign-off status for a migration project
     */
    static async getSignoffStatus(migrationProjectId: string): Promise<SignoffStatus[]> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('migration_signoffs')
            .select('*')
            .eq('migration_project_id', migrationProjectId)
            .order('signoff_type');

        if (error) throw error;

        return (data || []).map(signoff => {
            const checklist = signoff.checklist_data as SignoffChecklist[];
            const completedCount = checklist.filter(item => item.isCompleted).length;
            const totalCount = checklist.length;

            return {
                id: signoff.id,
                signoffType: signoff.signoff_type,
                status: signoff.status,
                signoffBy: signoff.signoff_by,
                signoffName: signoff.signoff_name,
                signedAt: signoff.signed_at ? new Date(signoff.signed_at) : undefined,
                comments: signoff.comments,
                checklist,
                completionPercentage: totalCount > 0 ? (completedCount / totalCount) * 100 : 0,
            };
        });
    }

    /**
     * Update checklist item
     */
    static async updateChecklistItem(params: {
        signoffId: string;
        itemCode: string;
        isCompleted: boolean;
        notes?: string;
    }): Promise<void> {
        const supabase = await createClient();

        // Get current checklist
        const { data: signoff } = await supabase
            .from('migration_signoffs')
            .select('checklist_data')
            .eq('id', params.signoffId)
            .single();

        if (!signoff) throw new Error('Sign-off not found');

        const checklist = (signoff.checklist_data as SignoffChecklist[]) || [];
        const updatedChecklist = checklist.map(item => {
            if (item.itemCode === params.itemCode) {
                return {
                    ...item,
                    isCompleted: params.isCompleted,
                    completedAt: params.isCompleted ? new Date() : undefined,
                    notes: params.notes,
                };
            }
            return item;
        });

        await supabase
            .from('migration_signoffs')
            .update({ checklist_data: updatedChecklist })
            .eq('id', params.signoffId);
    }

    /**
     * Submit sign-off (approve or reject)
     */
    static async submitSignoff(request: SignoffRequest & {
        approve: boolean;
        ipAddress?: string;
        userAgent?: string;
    }): Promise<void> {
        const supabase = await createClient();

        // Validate all mandatory items are completed
        if (request.approve) {
            const mandatoryIncomplete = request.checklistData.filter(
                item => item.isMandatory && !item.isCompleted
            );

            if (mandatoryIncomplete.length > 0) {
                throw new Error(
                    `Cannot approve: ${mandatoryIncomplete.length} mandatory items incomplete`
                );
            }
        }

        const status = request.approve ? 'approved' : 'rejected';

        const { error } = await supabase
            .from('migration_signoffs')
            .update({
                signoff_by: request.signoffBy,
                signoff_email: request.signoffEmail,
                signoff_name: request.signoffName,
                signoff_role: request.signoffRole,
                status,
                comments: request.comments,
                checklist_data: request.checklistData,
                signed_at: new Date().toISOString(),
                ip_address: request.ipAddress,
                user_agent: request.userAgent,
            })
            .eq('migration_project_id', request.migrationProjectId)
            .eq('signoff_type', request.signoffType);

        if (error) throw error;

        // Send notification
        await this.sendSignoffNotification({
            migrationProjectId: request.migrationProjectId,
            signoffType: request.signoffType,
            status,
            signoffName: request.signoffName,
        });
    }

    /**
     * Check if all sign-offs are approved
     */
    static async areAllSignoffsApproved(migrationProjectId: string): Promise<boolean> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('migration_signoffs')
            .select('status')
            .eq('migration_project_id', migrationProjectId);

        if (error) throw error;

        return data?.every(signoff => signoff.status === 'approved') || false;
    }

    /**
     * Send sign-off notification
     */
    private static async sendSignoffNotification(params: {
        migrationProjectId: string;
        signoffType: string;
        status: string;
        signoffName: string;
    }): Promise<void> {
        const supabase = await createClient();

        // Get project details
        const { data: project } = await supabase
            .from('migration_projects')
            .select('name, organization_id')
            .eq('id', params.migrationProjectId)
            .single();

        if (!project) return;

        // Get organization users
        const { data: users } = await supabase
            .from('organization_users')
            .select('user_id')
            .eq('organization_id', project.organization_id);

        if (!users) return;

        // Send notification
        const message = `${params.signoffName} has ${params.status} the ${params.signoffType} sign-off for migration project "${project.name}"`;

        for (const user of users) {
            await supabase.from('notifications').insert({
                user_id: user.user_id,
                type: 'migration_signoff',
                title: `Migration Sign-off ${params.status}`,
                message,
                priority: 'high',
                data: {
                    migration_project_id: params.migrationProjectId,
                    signoff_type: params.signoffType,
                    status: params.status,
                },
            });
        }
    }

    /**
     * Get sign-off summary for dashboard
     */
    static async getSignoffSummary(migrationProjectId: string): Promise<{
        totalSignoffs: number;
        approved: number;
        pending: number;
        rejected: number;
        allApproved: boolean;
    }> {
        const statuses = await this.getSignoffStatus(migrationProjectId);

        return {
            totalSignoffs: statuses.length,
            approved: statuses.filter(s => s.status === 'approved').length,
            pending: statuses.filter(s => s.status === 'pending').length,
            rejected: statuses.filter(s => s.status === 'rejected').length,
            allApproved: statuses.every(s => s.status === 'approved'),
        };
    }
}
