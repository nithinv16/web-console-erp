/**
 * Project management API.
 *
 * This module previously returned hard-coded demo rows and "saved" records
 * without persisting them. There are no backing tables for it yet, so reads
 * return empty results (with a console warning) and writes throw
 * NotImplementedError instead of pretending to succeed.
 */
import { NotImplementedError } from '@/lib/utils/errors'
// Mock Project Management API - Replace with actual Supabase implementation when database schema is ready

// Interfaces for Project Management operations
export interface CreateProjectData {
  name: string;
  description?: string;
  project_manager_id: string;
  client_id?: string;
  start_date: string;
  end_date: string;
  budget?: number;
  priority: 'low' | 'medium' | 'high' | 'critical';
  project_type: 'internal' | 'client' | 'research' | 'maintenance';
  team_members?: string[];
}

export interface CreateTaskData {
  project_id: string;
  title: string;
  description?: string;
  assigned_to?: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  estimated_hours?: number;
  start_date?: string;
  due_date?: string;
  parent_task_id?: string;
  dependencies?: string[];
  tags?: string[];
}

export interface CreateMilestoneData {
  project_id: string;
  name: string;
  description?: string;
  due_date: string;
  deliverables?: string[];
}

export interface CreateTimeEntryData {
  project_id: string;
  task_id?: string;
  employee_id: string;
  start_time: string;
  end_time?: string;
  hours_worked?: number;
  description?: string;
  billable: boolean;
  hourly_rate?: number;
}

export interface ProjectFilters {
  status?: string;
  priority?: string;
  project_manager_id?: string;
  client_id?: string;
  project_type?: string;
  start_date_from?: string;
  start_date_to?: string;
  search?: string;
}

export interface TaskFilters {
  project_id?: string;
  status?: string;
  priority?: string;
  assigned_to?: string;
  due_date_from?: string;
  due_date_to?: string;
  search?: string;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  project_manager_id: string;
  client_id?: string;
  start_date: string;
  end_date: string;
  budget?: number;
  priority: 'low' | 'medium' | 'high' | 'critical';
  project_type: 'internal' | 'client' | 'research' | 'maintenance';
  status: 'planning' | 'active' | 'on_hold' | 'completed' | 'cancelled';
  progress_percentage: number;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  project_id: string;
  title: string;
  description?: string;
  assigned_to?: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'todo' | 'in_progress' | 'review' | 'completed' | 'cancelled';
  estimated_hours?: number;
  actual_hours?: number;
  start_date?: string;
  due_date?: string;
  completed_date?: string;
  parent_task_id?: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectAnalytics {
  total_projects: number;
  active_projects: number;
  completed_projects: number;
  overdue_projects: number;
  total_tasks: number;
  completed_tasks: number;
  overdue_tasks: number;
  total_hours_logged: number;
  billable_hours: number;
  project_completion_rate: number;
  average_project_duration: number;
  top_performers: Array<{
    employee_id: string;
    employee_name: string;
    completed_tasks: number;
    hours_logged: number;
    efficiency_score: number;
  }>;
  project_status_distribution: Array<{
    status: string;
    count: number;
    percentage: number;
  }>;
  monthly_progress: Array<{
    month: string;
    projects_completed: number;
    tasks_completed: number;
    hours_logged: number;
  }>;
}

const warnedNotImplemented = new Set<string>()
function warnNotImplemented(module: string, method: string): void {
  const key = `${module}.${method}`
  if (warnedNotImplemented.has(key)) return
  warnedNotImplemented.add(key)
  console.warn(`${module}: ${method} has no data source yet; returning no rows`)
}

export class ProjectManagementApi {
  // Projects
  static async getProjects(filters: ProjectFilters = {}): Promise<Project[]> {
    void filters
    warnNotImplemented('Project management', 'getProjects')
    return []
  }

  static async getProject(id: string): Promise<Project | null> {
    void id
    warnNotImplemented('Project management', 'getProject')
    return null
  }

  static async createProject(projectData: CreateProjectData): Promise<Project> {
    void projectData
    throw new NotImplementedError('Project management: createProject is not implemented (nothing is saved)')
  }

  static async updateProject(id: string, projectData: Partial<CreateProjectData>): Promise<Project> {
    void id
    void projectData
    throw new NotImplementedError('Project management: updateProject is not implemented (nothing is saved)')
  }

  // Tasks
  static async getTasks(filters: TaskFilters = {}): Promise<Task[]> {
    void filters
    warnNotImplemented('Project management', 'getTasks')
    return []
  }

  static async createTask(taskData: CreateTaskData): Promise<Task> {
    void taskData
    throw new NotImplementedError('Project management: createTask is not implemented (nothing is saved)')
  }

  // Analytics
  static async getProjectAnalytics(): Promise<ProjectAnalytics> {
    throw new NotImplementedError('Project management: getProjectAnalytics is not implemented (no data source)')
  }

  // Additional utility methods
  static async getProjectProgress(projectId: string): Promise<{ taskProgress: number; milestoneProgress: number; overallProgress: number }> {
    void projectId
    throw new NotImplementedError('Project management: getProjectProgress is not implemented (no data source)')
  }

  static async getUpcomingDeadlines(days: number = 7): Promise<Task[]> {
    void days
    warnNotImplemented('Project management', 'getUpcomingDeadlines')
    return []
  }
}