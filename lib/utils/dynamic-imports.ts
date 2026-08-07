/**
 * Dynamic Import Utilities
 * 
 * Centralized dynamic imports for code splitting and lazy loading
 * of heavy components and modules.
 * 
 * Note: Some imports reference components that may not exist yet.
 * Create these components as needed or remove unused imports.
 */

import { lazyWithRetry } from './performance'

// Heavy chart components (create these as needed)
// export const DynamicLineChart = lazyWithRetry(
//   () => import('@/components/charts/LineChart')
// )

// export const DynamicBarChart = lazyWithRetry(
//   () => import('@/components/charts/BarChart')
// )

// export const DynamicPieChart = lazyWithRetry(
//   () => import('@/components/charts/PieChart')
// )

// Data grid component (heavy)
export const DynamicDataGrid = lazyWithRetry(
  () => import('@mui/x-data-grid').then((mod) => ({ default: mod.DataGrid }))
)

// PDF generation (heavy) - create as needed
// export const DynamicPDFViewer = lazyWithRetry(
//   () => import('@/components/common/PDFViewer')
// )

// Excel export (heavy) - create as needed
// export const DynamicExcelExport = lazyWithRetry(
//   () => import('@/components/common/ExcelExport')
// )

// Rich text editor (heavy) - create as needed
// export const DynamicRichTextEditor = lazyWithRetry(
//   () => import('@/components/common/RichTextEditor')
// )

// Barcode scanner (uses camera) - already exists
export const DynamicBarcodeScanner = lazyWithRetry(
  () => import('@/components/barcode/BarcodeScanner')
)

// Photo capture (uses camera) - already exists
export const DynamicPhotoCapture = lazyWithRetry(
  () => import('@/components/common/PhotoCapture')
)

// Date picker from MUI
export const DynamicDatePicker = lazyWithRetry(
  () => import('@mui/x-date-pickers').then((mod) => ({ default: mod.DatePicker }))
)

/**
 * Preload critical components
 * Call this function to preload components that will likely be needed soon
 */
export function preloadCriticalComponents() {
  // Preload commonly used components
  import('@mui/x-data-grid')
  // Add more as components are created
}

/**
 * Preload components based on route
 * Customize this based on your actual routes and components
 */
export function preloadRouteComponents(route: string) {
  switch (route) {
    case '/dashboard':
      // Preload dashboard-specific components
      import('@mui/x-data-grid')
      break
    
    case '/inventory':
      import('@/components/barcode/BarcodeScanner')
      import('@mui/x-data-grid')
      break
    
    case '/reports':
      // Preload report components when created
      import('@mui/x-data-grid')
      break
    
    case '/manufacturing':
      import('@mui/x-data-grid')
      break
    
    default:
      break
  }
}
