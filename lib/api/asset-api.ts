/**
 * Asset management API.
 *
 * This module previously returned hard-coded demo rows and "saved" records
 * without persisting them. There are no backing tables for it yet, so reads
 * return empty results (with a console warning) and writes throw
 * NotImplementedError instead of pretending to succeed.
 */
import { NotImplementedError } from '@/lib/utils/errors'


export interface AssetFilters {
  limit?: number
  offset?: number
  status?: string
  category?: string
  location?: string
  dateRange?: string
}

export interface DashboardData {
  totalAssets: number
  assetValue: number
  maintenanceDue: number
  utilizationRate: number
  assetGrowth: number
  valueGrowth: number
  maintenanceEfficiency: number
  utilizationTrend: number
}

export interface Asset {
  id: string
  assetId: string
  name: string
  description: string
  category: string
  type: string
  status: string
  condition: string
  purchaseDate: string
  purchasePrice: number
  currentValue: number
  depreciationRate: number
  location: string
  assignedTo?: string
  serialNumber?: string
  manufacturer?: string
  model?: string
  warrantyExpiry?: string
  lastMaintenanceDate?: string
  nextMaintenanceDate?: string
  createdAt: string
  updatedAt: string
}

export interface Maintenance {
  id: string
  assetId: string
  assetName: string
  type: string
  description: string
  status: string
  priority: string
  scheduledDate: string
  completedDate?: string
  cost: number
  technician: string
  notes?: string
  partsUsed?: MaintenancePart[]
  createdAt: string
  updatedAt: string
}

export interface MaintenancePart {
  id: string
  name: string
  quantity: number
  cost: number
}

export interface Depreciation {
  id: string
  assetId: string
  assetName: string
  method: string
  rate: number
  period: string
  originalValue: number
  currentValue: number
  accumulatedDepreciation: number
  remainingValue: number
  calculatedDate: string
  createdAt: string
  updatedAt: string
}

export interface Transfer {
  id: string
  assetId: string
  assetName: string
  fromLocation: string
  toLocation: string
  fromUser?: string
  toUser?: string
  reason: string
  status: string
  requestedBy: string
  approvedBy?: string
  transferDate: string
  completedDate?: string
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface Location {
  id: string
  name: string
  description: string
  type: string
  address: string
  capacity: number
  currentAssets: number
  manager: string
  status: string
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

export class AssetApi {
  static async getDashboardData(): Promise<DashboardData> {
    throw new NotImplementedError('Asset management: getDashboardData is not implemented (no data source)')
  }

  static async getAssets(filters: AssetFilters = {}): Promise<{ data: Asset[], count: number }> {
    void filters
    warnNotImplemented('Asset management', 'getAssets')
    return { data: [], count: 0 }
  }

  static async getMaintenance(filters: AssetFilters = {}): Promise<{ data: Maintenance[], count: number }> {
    void filters
    warnNotImplemented('Asset management', 'getMaintenance')
    return { data: [], count: 0 }
  }

  static async getDepreciation(filters: AssetFilters = {}): Promise<{ data: Depreciation[], count: number }> {
    void filters
    warnNotImplemented('Asset management', 'getDepreciation')
    return { data: [], count: 0 }
  }

  static async getTransfers(filters: AssetFilters = {}): Promise<{ data: Transfer[], count: number }> {
    void filters
    warnNotImplemented('Asset management', 'getTransfers')
    return { data: [], count: 0 }
  }

  static async getLocations(filters: AssetFilters = {}): Promise<{ data: Location[], count: number }> {
    void filters
    warnNotImplemented('Asset management', 'getLocations')
    return { data: [], count: 0 }
  }

  static async createAsset(assetData: Partial<Asset>): Promise<Asset> {
    void assetData
    throw new NotImplementedError('Asset management: createAsset is not implemented (nothing is saved)')
  }

  static async scheduleMaintenance(maintenanceData: Partial<Maintenance>): Promise<Maintenance> {
    void maintenanceData
    throw new NotImplementedError('Asset management: scheduleMaintenance is not implemented (nothing is saved)')
  }

  static async transferAsset(transferData: Partial<Transfer>): Promise<Transfer> {
    void transferData
    throw new NotImplementedError('Asset management: transferAsset is not implemented (nothing is saved)')
  }

  static async getAssetTransfers(filters: AssetFilters = {}): Promise<{ data: Transfer[], count: number }> {
    void filters
    return this.getTransfers(filters)
  }

  static async createLocation(locationData: Partial<Location>): Promise<Location> {
    void locationData
    throw new NotImplementedError('Asset management: createLocation is not implemented (nothing is saved)')
  }
}