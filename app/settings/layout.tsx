import type { ReactNode } from 'react'
import { MainLayout } from '@/components/layout'

/**
 * Seller-console chrome (sidebar + header) for this route. The page itself does not
 * render MainLayout, so without this layout it opened with no navigation at all.
 */
export default function SectionLayout({ children }: { children: ReactNode }) {
  return <MainLayout>{children}</MainLayout>
}
