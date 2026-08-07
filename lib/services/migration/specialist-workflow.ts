// @ts-nocheck
/**
 * Specialist Workflow Service
 * 
 * Manages specialist assignments and tasks for assisted migration
 */

import { createClient } from '@/lib/supabase/server';

export interface SpecialistAssignment {
    id: string;
    migrationProjectId: string;
    specialistId: string;
    specialistName?: string;
    assignmentType: 'primary' | 'secondary' | 'consultant';
    taskDescription?: string;
    status: 'active' | 'completed' | 'reassigned';
    hoursEstimated?: number;
    hoursSpent: number;
    assignedAt: Date;
    completedAt?: Date;
}

export interface SpecialistTask {
    id: string;
    assignmentId: string;
    taskTitle: string;
    taskDescription?: string;
    taskType: 'validation' | 'mapping' | 'review' | 'communication' | 'reconciliation' | 'other';
    priority: 'low' | 'medium' | 'high' | 'urgent';
    status: 'pending' | 'in_progress' | 'completed' | 'blocked';
    dueDate?: Date;
    completedAt?: Date;
    timeSpentMinutes: number;
    notes?: string;
}

export class SpecialistWorkflowService {
    /**
     * Assign specialist to migration project
     */
    static async assignSpecialist(params: {
        migrationProjectId: string;
        specialistId: string;
        assignedBy: string;
        assignmentType?: 'primary' | 'secondary' | 'consultant';
        taskDescription?: string;
        hoursEstimated?: number;
    }): Promise<SpecialistAssignment> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('migration_specialist_assignments')
            .insert({
                migration_project_id: params.migrationProjectId,
                specialist_id: params.specialistId,
                assigned_by: params.assignedBy,
                assignment_type: params.assignmentType || 'primary',
                task_description: params.taskDescription,
                hours_estimated: params.hoursEstimated,
                status: 'active',
            })
            .select()
            .single();

        if (error) throw error;

        // Send notification to specialist
        await this.notifySpecialist({
            specialistId: params.specialistId,
            migrationProjectId: params.migrationProjectId,
            message: 'You have been assigned to a new migration project',
        });

        return {
            id: data.id,
            migrationProjectId: data.migration_project_id,
            specialistId: data.specialist_id,
            assignmentType: data.assignment_type,
            taskDescription: data.task_description,
            status: data.status,
            hoursEstimated: data.hours_estimated,
            hoursSpent: parseFloat(data.hours_spent || 0),
            assignedAt: new Date(data.assigned_at),
        };
    }

    /**
     * Get specialist assignments
     */
    static async getSpecialistAssignments(specialistId: string): Promise<SpecialistAssignment[]> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('migration_specialist_assignments')
            .select(`
        *,
        migration_projects(id, name, status),
        profiles(full_name, email)
      `)
            .eq('specialist_id', specialistId)
            .order('assigned_at', { ascending: false });

        if (error) throw error;

        return (data || []).map((assignment: any) => ({
            id: assignment.id,
            migrationProjectId: assignment.migration_project_id,
            specialistId: assignment.specialist_id,
            specialistName: assignment.profiles?.full_name,
            assignmentType: assignment.assignment_type,
            taskDescription: assignment.task_description,
            status: assignment.status,
            hoursEstimated: assignment.hours_estimated,
            hoursSpent: parseFloat(assignment.hours_spent || 0),
            assignedAt: new Date(assignment.assigned_at),
            completedAt: assignment.completed_at ? new Date(assignment.completed_at) : undefined,
        }));
    }

    /**
     * Create specialist task
     */
    static async createTask(params: {
        assignmentId: string;
        taskTitle: string;
        taskDescription?: string;
        taskType: 'validation' | 'mapping' | 'review' | 'communication' | 'reconciliation' | 'other';
        priority?: 'low' | 'medium' | 'high' | 'urgent';
        dueDate?: Date;
    }): Promise<SpecialistTask> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('migration_specialist_tasks')
            .insert({
                assignment_id: params.assignmentId,
                task_title: params.taskTitle,
                task_description: params.taskDescription,
                task_type: params.taskType,
                priority: params.priority || 'medium',
                due_date: params.dueDate?.toISOString(),
                status: 'pending',
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            assignmentId: data.assignment_id,
            taskTitle: data.task_title,
            taskDescription: data.task_description,
            taskType: data.task_type,
            priority: data.priority,
            status: data.status,
            dueDate: data.due_date ? new Date(data.due_date) : undefined,
            timeSpentMinutes: data.time_spent_minutes || 0,
        };
    }

    /**
     * Update task status
     */
    static async updateTaskStatus(params: {
        taskId: string;
        status: 'pending' | 'in_progress' | 'completed' | 'blocked';
        timeSpentMinutes?: number;
        notes?: string;
    }): Promise<void> {
        const supabase = await createClient();

        const updates: any = {
            status: params.status,
        };

        if (params.timeSpentMinutes !== undefined) {
            updates.time_spent_minutes = params.timeSpentMinutes;
        }

        if (params.notes) {
            updates.notes = params.notes;
        }

        if (params.status === 'completed') {
            updates.completed_at = new Date().toISOString();
        }

        const { error } = await supabase
            .from('migration_specialist_tasks')
            .update(updates)
            .eq('id', params.taskId);

        if (error) throw error;

        // Update assignment hours_spent
        if (params.timeSpentMinutes) {
            const { data: task } = await supabase
                .from('migration_specialist_tasks')
                .select('assignment_id, time_spent_minutes')
                .eq('id', params.taskId)
                .single();

            if (task) {
                // Calculate total hours for assignment
                const { data: allTasks } = await supabase
                    .from('migration_specialist_tasks')
                    .select('time_spent_minutes')
                    .eq('assignment_id', task.assignment_id);

                const totalMinutes = allTasks?.reduce(
                    (sum, t) => sum + (t.time_spent_minutes || 0),
                    0
                ) || 0;

                await supabase
                    .from('migration_specialist_assignments')
                    .update({ hours_spent: totalMinutes / 60 })
                    .eq('id', task.assignment_id);
            }
        }
    }

    /**
     * Get tasks for assignment
     */
    static async getTasksForAssignment(assignmentId: string): Promise<SpecialistTask[]> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('migration_specialist_tasks')
            .select('*')
            .eq('assignment_id', assignmentId)
            .order('priority', { ascending: false })
            .order('due_date', { ascending: true });

        if (error) throw error;

        return (data || []).map(task => ({
            id: task.id,
            assignmentId: task.assignment_id,
            taskTitle: task.task_title,
            taskDescription: task.task_description,
            taskType: task.task_type,
            priority: task.priority,
            status: task.status,
            dueDate: task.due_date ? new Date(task.due_date) : undefined,
            completedAt: task.completed_at ? new Date(task.completed_at) : undefined,
            timeSpentMinutes: task.time_spent_minutes || 0,
            notes: task.notes,
        }));
    }

    /**
     * Complete assignment
     */
    static async completeAssignment(assignmentId: string): Promise<void> {
        const supabase = await createClient();

        await supabase
            .from('migration_specialist_assignments')
            .update({
                status: 'completed',
                completed_at: new Date().toISOString(),
            })
            .eq('id', assignmentId);
    }

    /**
     * Get specialist dashboard summary
     */
    static async getSpecialistDashboard(specialistId: string): Promise<{
        activeAssignments: number;
        pendingTasks: number;
        completedThisWeek: number;
        totalHoursThisWeek: number;
    }> {
        const supabase = await createClient();

        // Get active assignments
        const { data: activeAssignments } = await supabase
            .from('migration_specialist_assignments')
            .select('id')
            .eq('specialist_id', specialistId)
            .eq('status', 'active');

        // Get pending tasks
        const { data: pendingTasks } = await supabase
            .from('migration_specialist_tasks')
            .select('id, assignment_id')
            .eq('status', 'pending')
            .in(
                'assignment_id',
                activeAssignments?.map(a => a.id) || []
            );

        // Get completed tasks this week
        const oneWeekAgo = new Date();
        oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

        const { data: completedTasks } = await supabase
            .from('migration_specialist_tasks')
            .select('id, time_spent_minutes')
            .eq('status', 'completed')
            .gte('completed_at', oneWeekAgo.toISOString())
            .in(
                'assignment_id',
                activeAssignments?.map(a => a.id) || []
            );

        const totalMinutes = completedTasks?.reduce(
            (sum, task) => sum + (task.time_spent_minutes || 0),
            0
        ) || 0;

        return {
            activeAssignments: activeAssignments?.length || 0,
            pendingTasks: pendingTasks?.length || 0,
            completedThisWeek: completedTasks?.length || 0,
            totalHoursThisWeek: totalMinutes / 60,
        };
    }

    /**
     * Send notification to specialist
     */
    private static async notifySpecialist(params: {
        specialistId: string;
        migrationProjectId: string;
        message: string;
    }): Promise<void> {
        const supabase = await createClient();

        await supabase.from('notifications').insert({
            user_id: params.specialistId,
            type: 'specialist_assignment',
            title: 'New Migration Assignment',
            message: params.message,
            priority: 'high',
            data: {
                migration_project_id: params.migrationProjectId,
            },
        });
    }
}
