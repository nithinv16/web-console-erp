/**
 * Document management API.
 *
 * This module previously returned hard-coded demo rows and "saved" records
 * without persisting them. There are no backing tables for it yet, so reads
 * return empty results (with a console warning) and writes throw
 * NotImplementedError instead of pretending to succeed.
 */
import { NotImplementedError } from '@/lib/utils/errors'


export interface DocumentFilters {
  limit?: number
  offset?: number
  status?: string
  type?: string
  folder?: string
  dateRange?: string
}

export interface DashboardData {
  totalDocuments: number
  storageUsed: number
  pendingApprovals: number
  activeWorkflows: number
  documentGrowth: number
  storageGrowth: number
  approvalRate: number
  workflowEfficiency: number
}

export interface Document {
  id: string
  name: string
  description?: string
  type: string
  size: number
  status: string
  folderId?: string
  folderName?: string
  uploadedBy: string
  version: string
  tags: string[]
  url: string
  createdAt: string
  updatedAt: string
}

export interface Folder {
  id: string
  name: string
  description?: string
  parentId?: string
  path: string
  documentCount: number
  size: number
  permissions: string[]
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface Workflow {
  id: string
  name: string
  description: string
  type: string
  status: string
  steps: WorkflowStep[]
  documentId?: string
  documentName?: string
  createdBy: string
  assignedTo: string
  dueDate?: string
  completedDate?: string
  createdAt: string
  updatedAt: string
}

export interface WorkflowStep {
  id: string
  name: string
  description: string
  order: number
  status: string
  assignedTo: string
  completedBy?: string
  completedAt?: string
  notes?: string
}

export interface Approval {
  id: string
  documentId: string
  documentName: string
  type: string
  status: string
  requestedBy: string
  approver: string
  comments?: string
  requestedDate: string
  approvedDate?: string
  dueDate?: string
  createdAt: string
  updatedAt: string
}

export interface VersionHistory {
  id: string
  documentId: string
  documentName: string
  version: string
  changes: string
  uploadedBy: string
  size: number
  url: string
  createdAt: string
}

const warnedNotImplemented = new Set<string>()
function warnNotImplemented(module: string, method: string): void {
  const key = `${module}.${method}`
  if (warnedNotImplemented.has(key)) return
  warnedNotImplemented.add(key)
  console.warn(`${module}: ${method} has no data source yet; returning no rows`)
}

export class DocumentApi {
  static async getDashboardData(): Promise<DashboardData> {
    throw new NotImplementedError('Document management: getDashboardData is not implemented (no data source)')
  }

  static async getDocuments(filters: DocumentFilters = {}): Promise<{ data: Document[], count: number }> {
    void filters
    warnNotImplemented('Document management', 'getDocuments')
    return { data: [], count: 0 }
  }

  static async getFolders(filters: DocumentFilters = {}): Promise<{ data: Folder[], count: number }> {
    void filters
    warnNotImplemented('Document management', 'getFolders')
    return { data: [], count: 0 }
  }

  static async getWorkflows(filters: DocumentFilters = {}): Promise<{ data: Workflow[], count: number }> {
    void filters
    warnNotImplemented('Document management', 'getWorkflows')
    return { data: [], count: 0 }
  }

  static async getApprovals(filters: DocumentFilters = {}): Promise<{ data: Approval[], count: number }> {
    void filters
    warnNotImplemented('Document management', 'getApprovals')
    return { data: [], count: 0 }
  }

  static async getVersionHistory(filters: DocumentFilters = {}): Promise<{ data: VersionHistory[], count: number }> {
    void filters
    warnNotImplemented('Document management', 'getVersionHistory')
    return { data: [], count: 0 }
  }

  static async uploadDocument(documentData: FormData): Promise<Document> {
    void documentData
    throw new NotImplementedError('Document management: uploadDocument is not implemented (nothing is saved)')
  }

  static async createFolder(folderData: Partial<Folder>): Promise<Folder> {
    void folderData
    throw new NotImplementedError('Document management: createFolder is not implemented (nothing is saved)')
  }

  static async createWorkflow(workflowData: Partial<Workflow>): Promise<Workflow> {
    void workflowData
    throw new NotImplementedError('Document management: createWorkflow is not implemented (nothing is saved)')
  }

  static async requestApproval(approvalData: Partial<Approval>): Promise<Approval> {
    void approvalData
    throw new NotImplementedError('Document management: requestApproval is not implemented (nothing is saved)')
  }
}