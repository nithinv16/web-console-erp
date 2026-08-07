// @ts-nocheck
'use client'

/**
 * Report Export Component
 * 
 * UI for exporting reports to various formats
 * Requirements: 16.4
 */

import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Download, Mail, Loader2 } from 'lucide-react'

export interface ReportExportProps {
  reportId: string
  reportName: string
  parameters: Record<string, any>
  filters?: any
  companyId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ReportExport({
  reportId,
  reportName,
  parameters,
  filters,
  companyId,
  open,
  onOpenChange,
}: ReportExportProps) {
  const [format, setFormat] = useState<'pdf' | 'excel' | 'csv'>('pdf')
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait')
  const [pageSize, setPageSize] = useState<'A4' | 'Letter' | 'Legal'>('A4')
  const [includeHeaders, setIncludeHeaders] = useState(true)
  const [includeFooter, setIncludeFooter] = useState(true)
  const [emailDelivery, setEmailDelivery] = useState(false)
  const [recipients, setRecipients] = useState('')
  const [emailSubject, setEmailSubject] = useState(`Report: ${reportName}`)
  const [emailBody, setEmailBody] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleExport = async () => {
    try {
      setLoading(true)
      setError(null)

      const payload = {
        reportId,
        parameters,
        filters,
        companyId,
        format,
        exportOptions: {
          format,
          orientation,
          pageSize,
          includeHeaders,
          includeFooter,
        },
        emailDelivery: emailDelivery
          ? {
              enabled: true,
              recipients: recipients.split(',').map(r => r.trim()),
              subject: emailSubject,
              body: emailBody,
            }
          : { enabled: false },
      }

      const response = await fetch('/api/reports/export', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to export report')
      }

      if (emailDelivery) {
        // Email delivery - show success message
        const result = await response.json()
        alert('Report exported and emailed successfully!')
        onOpenChange(false)
      } else {
        // Direct download
        const blob = await response.blob()
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${reportName}_${Date.now()}.${format === 'excel' ? 'xlsx' : format}`
        document.body.appendChild(a)
        a.click()
        window.URL.revokeObjectURL(url)
        document.body.removeChild(a)
        onOpenChange(false)
      }
    } catch (err: any) {
      console.error('Export error:', err)
      setError(err.message || 'Failed to export report')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Export Report</DialogTitle>
          <DialogDescription>
            Choose export format and delivery options for {reportName}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Format Selection */}
          <div className="space-y-2">
            <Label htmlFor="format">Export Format</Label>
            <Select value={format} onValueChange={(value: any) => setFormat(value)}>
              <SelectTrigger id="format">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pdf">PDF</SelectItem>
                <SelectItem value="excel">Excel (XLSX)</SelectItem>
                <SelectItem value="csv">CSV</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* PDF Options */}
          {format === 'pdf' && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="orientation">Orientation</Label>
                  <Select
                    value={orientation}
                    onValueChange={(value: any) => setOrientation(value)}
                  >
                    <SelectTrigger id="orientation">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="portrait">Portrait</SelectItem>
                      <SelectItem value="landscape">Landscape</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pageSize">Page Size</Label>
                  <Select
                    value={pageSize}
                    onValueChange={(value: any) => setPageSize(value)}
                  >
                    <SelectTrigger id="pageSize">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="A4">A4</SelectItem>
                      <SelectItem value="Letter">Letter</SelectItem>
                      <SelectItem value="Legal">Legal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </>
          )}

          {/* Common Options */}
          <div className="space-y-2">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="includeHeaders"
                checked={includeHeaders}
                onCheckedChange={(checked) => setIncludeHeaders(checked as boolean)}
              />
              <Label htmlFor="includeHeaders" className="cursor-pointer">
                Include column headers
              </Label>
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="includeFooter"
                checked={includeFooter}
                onCheckedChange={(checked) => setIncludeFooter(checked as boolean)}
              />
              <Label htmlFor="includeFooter" className="cursor-pointer">
                Include summary footer
              </Label>
            </div>
          </div>

          {/* Email Delivery */}
          <div className="space-y-2">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="emailDelivery"
                checked={emailDelivery}
                onCheckedChange={(checked) => setEmailDelivery(checked as boolean)}
              />
              <Label htmlFor="emailDelivery" className="cursor-pointer">
                Send via email
              </Label>
            </div>

            {emailDelivery && (
              <div className="space-y-3 pl-6 pt-2">
                <div className="space-y-2">
                  <Label htmlFor="recipients">Recipients (comma-separated)</Label>
                  <Input
                    id="recipients"
                    placeholder="email1@example.com, email2@example.com"
                    value={recipients}
                    onChange={(e) => setRecipients(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="emailSubject">Subject</Label>
                  <Input
                    id="emailSubject"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="emailBody">Message (optional)</Label>
                  <Textarea
                    id="emailBody"
                    placeholder="Add a custom message..."
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    rows={3}
                  />
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-md bg-red-50 p-3 text-sm text-red-800">
              {error}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleExport} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Exporting...
              </>
            ) : emailDelivery ? (
              <>
                <Mail className="mr-2 h-4 w-4" />
                Send Email
              </>
            ) : (
              <>
                <Download className="mr-2 h-4 w-4" />
                Download
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
