/**
 * Quality management API.
 *
 * This module previously returned hard-coded demo rows and "saved" records
 * without persisting them. There are no backing tables for it yet, so reads
 * return empty results (with a console warning) and writes throw
 * NotImplementedError instead of pretending to succeed.
 */
import { NotImplementedError } from '@/lib/utils/errors'


export interface QualityFilters {
  limit?: number
  offset?: number
  status?: string
  type?: string
  dateRange?: string
}

export interface DashboardData {
  qualityRate: number
  activeInspections: number
  nonConformances: number
  auditScore: number
  qualityTrend: number
  inspectionGrowth: number
  nonConformanceRate: number
  auditGrowth: number
}

export interface QualityCheck {
  id: string
  name: string
  description: string
  type: string
  status: string
  result: string
  inspector: string
  productName: string
  createdAt: string
  updatedAt: string
}

export interface Inspection {
  id: string
  name: string
  description: string
  type: string
  status: string
  inspector: string
  location: string
  scheduledDate: string
  completedDate?: string
  createdAt: string
  updatedAt: string
}

export interface NonConformance {
  id: string
  title: string
  description: string
  severity: string
  status: string
  reportedBy: string
  assignedTo: string
  productName: string
  createdAt: string
  updatedAt: string
}

export interface AuditReport {
  id: string
  title: string
  description: string
  type: string
  status: string
  auditor: string
  score: number
  findings: number
  scheduledDate: string
  completedDate?: string
  createdAt: string
  updatedAt: string
}

export interface CorrectiveAction {
  id: string
  title: string
  description: string
  priority: string
  status: string
  assignedTo: string
  dueDate: string
  completedDate?: string
  nonConformanceId?: string
  createdAt: string
  updatedAt: string
}

const warnedNotImplemented = new Set<string>()
function warnNotImplemented(module: string, method: string): void {
  const key = `${module}.${method}`
  if (warnedNotImplemented.has(key)) return
  warnedNotImplemented.add(key)
  console.warn(`${module}: ${method} has no data source yet; returning no rows`)
}

export class QualityApi {
  static async getDashboardData(): Promise<DashboardData> {
    throw new NotImplementedError('Quality management: getDashboardData is not implemented (no data source)')
  }

  static async getQualityChecks(filters: QualityFilters = {}): Promise<{ data: QualityCheck[], count: number }> {
    void filters
    warnNotImplemented('Quality management', 'getQualityChecks')
    return { data: [], count: 0 }
  }

  static async getInspections(filters: QualityFilters = {}): Promise<{ data: Inspection[], count: number }> {
    void filters
    warnNotImplemented('Quality management', 'getInspections')
    return { data: [], count: 0 }
  }

  static async getNonConformances(filters: QualityFilters = {}): Promise<{ data: NonConformance[], count: number }> {
    void filters
    warnNotImplemented('Quality management', 'getNonConformances')
    return { data: [], count: 0 }
  }

  static async getAuditReports(filters: QualityFilters = {}): Promise<{ data: AuditReport[], count: number }> {
    void filters
    warnNotImplemented('Quality management', 'getAuditReports')
    return { data: [], count: 0 }
  }

  static async getCorrectiveActions(filters: QualityFilters = {}): Promise<{ data: CorrectiveAction[], count: number }> {
    void filters
    warnNotImplemented('Quality management', 'getCorrectiveActions')
    return { data: [], count: 0 }
  }

  static async createQualityCheck(checkData: Partial<QualityCheck>): Promise<QualityCheck> {
    void checkData
    throw new NotImplementedError('Quality management: createQualityCheck is not implemented (nothing is saved)')
  }

  static async createNonConformance(ncData: Partial<NonConformance>): Promise<NonConformance> {
    void ncData
    throw new NotImplementedError('Quality management: createNonConformance is not implemented (nothing is saved)')
  }

  static async scheduleAudit(auditData: Partial<AuditReport>): Promise<AuditReport> {
    void auditData
    throw new NotImplementedError('Quality management: scheduleAudit is not implemented (nothing is saved)')
  }
}