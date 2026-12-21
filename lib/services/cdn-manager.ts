/**
 * CDN Manager Service
 * 
 * Manages CDN asset uploads, purging, and optimization.
 */

import { createClient } from '@/lib/supabase'
import { getCDNUrl, getAssetVersion } from '@/lib/utils/cdn'

export interface CDNAsset {
  id: string
  path: string
  url: string
  cdnUrl: string
  size: number
  mimeType: string
  version: string
  createdAt: string
  updatedAt: string
}

export interface UploadOptions {
  bucket?: string
  folder?: string
  optimize?: boolean
  public?: boolean
}

export class CDNManagerService {
  private supabase = createClient()
  
  /**
   * Upload file to storage with CDN optimization
   * 
   * @param file - File to upload
   * @param options - Upload options
   * @returns Uploaded asset information
   */
  async uploadAsset(
    file: File,
    options: UploadOptions = {}
  ): Promise<CDNAsset> {
    const {
      bucket = 'assets',
      folder = 'uploads',
      optimize = true,
      public: isPublic = true,
    } = options
    
    try {
      // Generate unique filename with version
      const timestamp = Date.now()
      const version = getAssetVersion(file.name + timestamp)
      const extension = file.name.split('.').pop()
      const filename = `${folder}/${version}.${extension}`
      
      // Upload to Supabase Storage
      const { data, error } = await this.supabase.storage
        .from(bucket)
        .upload(filename, file, {
          cacheControl: '31536000', // 1 year
          upsert: false,
        })
      
      if (error) {
        throw new Error(`Upload failed: ${error.message}`)
      }
      
      // Get public URL
      const { data: urlData } = this.supabase.storage
        .from(bucket)
        .getPublicUrl(data.path)
      
      // Get CDN URL
      const cdnUrl = getCDNUrl(urlData.publicUrl, { version: true })
      
      // Create asset record
      const asset: CDNAsset = {
        id: version,
        path: data.path,
        url: urlData.publicUrl,
        cdnUrl,
        size: file.size,
        mimeType: file.type,
        version,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      
      return asset
    } catch (error) {
      console.error('Error uploading asset:', error)
      throw error
    }
  }
  
  /**
   * Upload multiple files
   * 
   * @param files - Files to upload
   * @param options - Upload options
   * @returns Array of uploaded assets
   */
  async uploadMultipleAssets(
    files: File[],
    options: UploadOptions = {}
  ): Promise<CDNAsset[]> {
    const uploadPromises = files.map(file => this.uploadAsset(file, options))
    return Promise.all(uploadPromises)
  }
  
  /**
   * Delete asset from storage
   * 
   * @param path - Asset path
   * @param bucket - Storage bucket
   */
  async deleteAsset(path: string, bucket: string = 'assets'): Promise<void> {
    try {
      const { error } = await this.supabase.storage
        .from(bucket)
        .remove([path])
      
      if (error) {
        throw new Error(`Delete failed: ${error.message}`)
      }
    } catch (error) {
      console.error('Error deleting asset:', error)
      throw error
    }
  }
  
  /**
   * Get asset information
   * 
   * @param path - Asset path
   * @param bucket - Storage bucket
   * @returns Asset information
   */
  async getAssetInfo(path: string, bucket: string = 'assets'): Promise<CDNAsset | null> {
    try {
      // Get public URL
      const { data: urlData } = this.supabase.storage
        .from(bucket)
        .getPublicUrl(path)
      
      // Get CDN URL
      const cdnUrl = getCDNUrl(urlData.publicUrl, { version: true })
      
      // Get file metadata (this would require additional storage)
      // For now, return basic info
      const asset: CDNAsset = {
        id: getAssetVersion(path),
        path,
        url: urlData.publicUrl,
        cdnUrl,
        size: 0,
        mimeType: '',
        version: getAssetVersion(path),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      
      return asset
    } catch (error) {
      console.error('Error getting asset info:', error)
      return null
    }
  }
  
  /**
   * List assets in a folder
   * 
   * @param folder - Folder path
   * @param bucket - Storage bucket
   * @returns Array of assets
   */
  async listAssets(folder: string = '', bucket: string = 'assets'): Promise<CDNAsset[]> {
    try {
      const { data, error } = await this.supabase.storage
        .from(bucket)
        .list(folder)
      
      if (error) {
        throw new Error(`List failed: ${error.message}`)
      }
      
      // Convert to CDN assets
      const assets: CDNAsset[] = data.map(file => {
        const path = folder ? `${folder}/${file.name}` : file.name
        const { data: urlData } = this.supabase.storage
          .from(bucket)
          .getPublicUrl(path)
        
        return {
          id: file.id || getAssetVersion(path),
          path,
          url: urlData.publicUrl,
          cdnUrl: getCDNUrl(urlData.publicUrl, { version: true }),
          size: file.metadata?.size || 0,
          mimeType: file.metadata?.mimetype || '',
          version: getAssetVersion(path),
          createdAt: file.created_at || new Date().toISOString(),
          updatedAt: file.updated_at || new Date().toISOString(),
        }
      })
      
      return assets
    } catch (error) {
      console.error('Error listing assets:', error)
      return []
    }
  }
  
  /**
   * Purge CDN cache for an asset
   * 
   * Note: This is a placeholder. Actual implementation depends on CDN provider.
   * For Cloudflare, you would use their API to purge cache.
   * For AWS CloudFront, you would create an invalidation.
   * 
   * @param paths - Asset paths to purge
   */
  async purgeCDNCache(paths: string[]): Promise<void> {
    // This would integrate with your CDN provider's API
    console.log('Purging CDN cache for paths:', paths)
    
    // Example for Cloudflare:
    // const response = await fetch('https://api.cloudflare.com/client/v4/zones/{zone_id}/purge_cache', {
    //   method: 'POST',
    //   headers: {
    //     'Authorization': `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
    //     'Content-Type': 'application/json',
    //   },
    //   body: JSON.stringify({ files: paths }),
    // })
    
    // For now, just log
    console.log('CDN cache purge would be triggered for:', paths)
  }
  
  /**
   * Get CDN statistics
   * 
   * @returns CDN usage statistics
   */
  async getCDNStats(): Promise<{
    totalAssets: number
    totalSize: number
    bandwidth: number
    requests: number
    /** true: no CDN analytics source, numbers are not measurements */
    insufficientData?: boolean
  }> {
    // No CDN analytics integration: report zeros explicitly flagged as
    // unavailable rather than as measured values.
    return {
      totalAssets: 0,
      totalSize: 0,
      bandwidth: 0,
      requests: 0,
      insufficientData: true,
    }
  }
}

// Export singleton instance
export const cdnManager = new CDNManagerService()
