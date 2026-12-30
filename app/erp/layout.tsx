'use client'

import React, { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { myTeams } from '@/lib/repositories/field-team'
import {
  Box, Drawer, AppBar, Toolbar, List, Typography, IconButton, ListItem,
  ListItemButton, ListItemIcon, ListItemText, Collapse, Badge, Avatar, Menu,
  MenuItem, useTheme, useMediaQuery, Breadcrumbs, Link, Divider, Tooltip
} from '@mui/material'
import {
  SquaresFour, Lightning, Gauge, Brain, MapTrifold, Footprints, UsersThree,
  HandCoins, Package, ShoppingCart, ClipboardText, Receipt,
  Users, Truck, Buildings, FileText, Cube, Warehouse, ArrowsLeftRight,
  SlidersHorizontal, ListChecks, CurrencyCircleDollar, Bank, Wallet, ChartBar,
  IdentificationBadge, UserPlus, Money, ChartLineUp, GearSix,
  Bell, UserCircle, List as ListIcon, SignOut, Question,
  CaretDown, CaretUp, Storefront, Sun, MoonStars, Tag, Gift, CalendarX, ArrowsClockwise
} from '@phosphor-icons/react'
import { useRouter, usePathname } from 'next/navigation'
import { useColorMode } from '@/contexts/ColorModeContext'
import { useNotifications } from '@/hooks/useNotifications'
import { useAuth } from '@/contexts/AuthContext'

const drawerWidth = 268
const ic = (I: any) => <I size={20} weight="duotone" />

interface NavigationItem {
  id: string
  title: string
  icon: React.ReactNode
  path?: string
  children?: NavigationItem[]
  badge?: number
}

const navigationItems: NavigationItem[] = [
  { id: 'dashboard', title: 'Dashboard', icon: ic(SquaresFour), path: '/erp' },
  {
    id: 'oi',
    title: 'Operational Intelligence',
    icon: ic(Lightning),
    children: [
      { id: 'oi-command', title: 'Command Center', icon: ic(Gauge), path: '/erp/oi' },
      { id: 'oi-retailers', title: 'Retailer Intelligence', icon: ic(Brain), path: '/erp/oi/retailers' },
      { id: 'oi-routes', title: 'Area Coverage', icon: ic(MapTrifold), path: '/erp/oi/routes' },
      { id: 'oi-beat', title: 'Visit Plan', icon: ic(Footprints), path: '/erp/oi/beat' },
      { id: 'oi-field-force', title: 'Field Force', icon: ic(UsersThree), path: '/erp/oi/field-force' },
      { id: 'field-routes', title: 'Rep Routes & Visits', icon: ic(MapTrifold), path: '/erp/field/routes' },
      { id: 'field-cash', title: 'Rep Cash Handover', icon: ic(HandCoins), path: '/erp/field/cash' },
      { id: 'field-report', title: 'Rep Report', icon: ic(ChartBar), path: '/erp/field/report' },
      { id: 'field-team', title: 'Field Team', icon: ic(IdentificationBadge), path: '/erp/field/team' },
      { id: 'oi-credit', title: 'Credit & Collections', icon: ic(HandCoins), path: '/erp/oi/credit' },
      { id: 'oi-stock', title: 'Stock Intelligence', icon: ic(Package), path: '/erp/oi/stock' }
    ]
  },
  {
    id: 'sales',
    title: 'Sales',
    icon: ic(ShoppingCart),
    children: [
      { id: 'sales-orders', title: 'Sales Orders', icon: ic(ClipboardText), path: '/erp/sales/orders' },
      { id: 'quotations', title: 'Quotations', icon: ic(Receipt), path: '/erp/sales/quotations' },
      { id: 'price-lists', title: 'Price Lists', icon: ic(Tag), path: '/erp/sales/price-lists' },
      { id: 'schemes', title: 'Schemes & Offers', icon: ic(Gift), path: '/erp/sales/schemes' },
      { id: 'customers', title: 'Customers', icon: ic(Users), path: '/erp/sales/customers' }
    ]
  },
  {
    id: 'purchase',
    title: 'Purchase',
    icon: ic(Truck),
    children: [
      { id: 'replenishment', title: 'Replenishment', icon: ic(ArrowsClockwise), path: '/erp/purchase/replenishment' },
      { id: 'purchase-orders', title: 'Purchase Orders', icon: ic(ClipboardText), path: '/erp/purchase/orders' },
      { id: 'suppliers', title: 'Suppliers', icon: ic(Buildings), path: '/erp/purchase/suppliers' },
      { id: 'supplier-claims', title: 'Supplier Claims', icon: ic(Receipt), path: '/erp/purchase/claims' },
      { id: 'rfq', title: 'RFQ', icon: ic(FileText), path: '/erp/purchase/rfq' }
    ]
  },
  {
    id: 'inventory',
    title: 'Inventory',
    icon: ic(Package),
    children: [
      { id: 'products', title: 'Products', icon: ic(Cube), path: '/erp/inventory/products' },
      { id: 'batches', title: 'Batches & Expiry', icon: ic(CalendarX), path: '/erp/inventory/batches' },
      { id: 'warehouses', title: 'Warehouses', icon: ic(Warehouse), path: '/erp/inventory/warehouses' },
      { id: 'stock-movements', title: 'Stock Movements', icon: ic(ArrowsLeftRight), path: '/erp/inventory/movements' },
      { id: 'stock-adjustments', title: 'Stock Adjustments', icon: ic(SlidersHorizontal), path: '/erp/inventory/adjustments' },
      { id: 'stock-taking', title: 'Stock Taking', icon: ic(ListChecks), path: '/erp/inventory/stock-taking' }
    ]
  },
  {
    id: 'accounting',
    title: 'Accounting',
    icon: ic(CurrencyCircleDollar),
    children: [
      { id: 'invoices', title: 'Invoices', icon: ic(Receipt), path: '/erp/accounting/invoices' },
      { id: 'payments', title: 'Payments', icon: ic(Bank), path: '/erp/accounting/payments' },
      { id: 'collections', title: 'Collections', icon: ic(HandCoins), path: '/erp/accounting/collections' },
      { id: 'bank-reconciliation', title: 'Bank Reconciliation', icon: ic(Bank), path: '/erp/accounting/bank' },
      { id: 'expenses', title: 'Expenses', icon: ic(Wallet), path: '/erp/accounting/expenses' },
      { id: 'profit', title: 'Profit by Bill & Product', icon: ic(ChartLineUp), path: '/erp/accounting/profit' },
      { id: 'ledger', title: 'Ledger & Period Close', icon: ic(ListChecks), path: '/erp/accounting/ledger' },
      { id: 'reports', title: 'Financial Reports', icon: ic(ChartBar), path: '/erp/accounting/reports' },
      { id: 'gst-reconciliation', title: 'GST Reconciliation', icon: ic(ListChecks), path: '/erp/accounting/gst-reconciliation' }
    ]
  },
  {
    id: 'hr',
    title: 'Human Resources',
    icon: ic(IdentificationBadge),
    children: [
      { id: 'employees', title: 'Employees', icon: ic(UserPlus), path: '/erp/hr/employees' },
      { id: 'payroll', title: 'Payroll', icon: ic(Money), path: '/erp/hr/payroll' }
    ]
  },
  { id: 'analytics', title: 'Analytics', icon: ic(ChartLineUp), path: '/erp/analytics' },
  {
    id: 'settings',
    title: 'Settings',
    icon: ic(GearSix),
    children: [
      // Departments, Attendance, User Management and Integrations had nav entries but no
      // pages (404). Re-add them when the pages exist.
      { id: 'company', title: 'Company Settings', icon: ic(Buildings), path: '/erp/settings' },
      { id: 'invoice-templates', title: 'Invoice Templates', icon: ic(FileText), path: '/erp/settings/invoice-templates' }
    ]
  }
]

export default function ERPLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [expandedItems, setExpandedItems] = useState<string[]>(['oi', 'sales', 'inventory'])
  const [userMenuAnchor, setUserMenuAnchor] = useState<null | HTMLElement>(null)

  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('md'))
  const router = useRouter()
  const pathname = usePathname()
  const { mode, toggleColorMode } = useColorMode()
  const { unreadCount } = useNotifications()
  const { signOut, user, loading: authLoading } = useAuth()
  // A rep or supervisor (not a seller) signed in to the rep app has no ERP: send them there.
  useEffect(() => {
    if (authLoading || user) return
    let cancelled = false
    createClient().auth.getSession().then(async ({ data }) => {
      if (!data.session || cancelled) return
      const teams = await myTeams().catch(() => [])
      if (!cancelled && teams.length > 0) router.replace('/rep')
    })
    return () => { cancelled = true }
  }, [authLoading, user, router])
  const handleDrawerToggle = () => setMobileOpen(!mobileOpen)

  const handleExpandClick = (itemId: string) => {
    setExpandedItems(prev =>
      prev.includes(itemId) ? prev.filter(id => id !== itemId) : [...prev, itemId]
    )
  }

  const handleNavigation = (path: string) => {
    router.push(path)
    if (isMobile) setMobileOpen(false)
  }

  // Through AuthContext, so the device's cached tenant data is cleared (with a warning
  // about unsynced bills) instead of only ending the Supabase session.
  const handleLogout = async () => {
    const signedOut = await signOut()
    if (signedOut) router.push('/login')
  }

  const isActiveRoute = (path: string) => {
    if (path === '/erp' || path === '/erp/oi') return pathname === path
    return pathname === path || pathname.startsWith(path + '/')
  }

  const getBreadcrumbs = () => {
    const pathSegments = pathname.split('/').filter(Boolean)
    const breadcrumbs = [{ title: 'Home', path: '/dashboard' }]
    if (pathSegments.length > 1) breadcrumbs.push({ title: 'ERP', path: '/erp' })
    const titleOf = (seg: string) =>
      seg === 'oi' ? 'Operational Intelligence' : seg === 'hr' ? 'HR' : seg === 'rfq' ? 'RFQ' : seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, ' ')
    // /erp/<module> pages (HR, Settings) have no sub-section, so name the module itself.
    if (pathSegments.length === 2) {
      breadcrumbs.push({ title: titleOf(pathSegments[1]), path: `/erp/${pathSegments[1]}` })
    }
    if (pathSegments.length > 2) {
      const section = pathSegments[2]
      // OI pages kept their old paths; use their current menu names.
      const oiTitles: Record<string, string> = { beat: 'Visit Plan', routes: 'Area Coverage', retailers: 'Retailer Intelligence', credit: 'Credit & Collections', stock: 'Stock Intelligence' }
      const title = pathSegments[1] === 'oi' && oiTitles[section] ? oiTitles[section] : titleOf(section)
      breadcrumbs.push({ title, path: `/erp/${pathSegments[1]}/${section}` })
    }
    return breadcrumbs
  }

  const renderNavigationItem = (item: NavigationItem, depth = 0) => {
    const hasChildren = item.children && item.children.length > 0
    const isExpanded = expandedItems.includes(item.id)
    const isActive = item.path ? isActiveRoute(item.path) : false

    return (
      <React.Fragment key={item.id}>
        <ListItem disablePadding sx={{ px: 1.25, py: 0.25 }}>
          <ListItemButton
            data-testid={`nav-${item.id}`}
            sx={{
              pl: 1.5 + depth * 2,
              py: 0.9,
              borderRadius: 2,
              color: isActive ? '#00E5FF' : depth > 0 ? '#8B93A3' : '#CBD5E1',
              backgroundColor: isActive ? 'rgba(0,229,255,0.10)' : 'transparent',
              transition: 'background-color 0.15s ease, color 0.15s ease',
              '&:hover': { backgroundColor: 'rgba(255,255,255,0.06)', color: '#fff' },
              position: 'relative',
              '&::before': isActive ? {
                content: '""', position: 'absolute', left: 0, top: '22%', bottom: '22%',
                width: 3, backgroundColor: '#00E5FF'
              } : {}
            }}
            onClick={() => {
              if (hasChildren) handleExpandClick(item.id)
              else if (item.path) handleNavigation(item.path)
            }}
          >
            <ListItemIcon sx={{ color: 'inherit', minWidth: 34 }}>
              {item.badge ? (
                <Badge badgeContent={item.badge} color="error">{item.icon}</Badge>
              ) : item.icon}
            </ListItemIcon>
            <ListItemText
              primary={item.title}
              primaryTypographyProps={{ fontSize: '0.84rem', fontWeight: isActive ? 700 : depth > 0 ? 500 : 600 }}
            />
            {hasChildren && (isExpanded ? <CaretUp size={14} /> : <CaretDown size={14} />)}
          </ListItemButton>
        </ListItem>
        {hasChildren && (
          <Collapse in={isExpanded} timeout="auto" unmountOnExit>
            <List component="div" disablePadding>
              {item.children!.map(child => renderNavigationItem(child, depth + 1))}
            </List>
          </Collapse>
        )}
      </React.Fragment>
    )
  }

  const drawer = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', bgcolor: '#0A0B10', borderRight: '1px solid #27272A' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 2.5, py: 2.25 }}>
        <Box sx={{
          width: 36, height: 36, borderRadius: 0, bgcolor: '#00E5FF', display: 'flex',
          alignItems: 'center', justifyContent: 'center', color: '#0A0B10', flexShrink: 0,
          boxShadow: '3px 3px 0 rgba(255,255,255,0.18)'
        }}>
          <Storefront size={20} weight="fill" />
        </Box>
        <Box>
          <Typography sx={{ color: '#fff', fontWeight: 700, fontSize: '0.95rem', lineHeight: 1.1, fontFamily: 'var(--font-heading)' }}>
            DukaaOn
          </Typography>
          <Typography sx={{ color: '#5C6A7B', fontSize: '0.65rem', letterSpacing: '0.16em', textTransform: 'uppercase' }}>
            Operations Console
          </Typography>
        </Box>
      </Box>
      <Divider sx={{ borderColor: 'rgba(255,255,255,0.07)' }} />
      <List sx={{ flexGrow: 1, overflowY: 'auto', py: 1.5 }}>
        {navigationItems.map(item => renderNavigationItem(item))}
      </List>
      <Divider sx={{ borderColor: 'rgba(255,255,255,0.07)' }} />
      <Box sx={{ px: 2.5, py: 1.5 }}>
        <Typography sx={{ color: '#5C6A7B', fontSize: '0.65rem', letterSpacing: '0.08em' }}>v2.0 · OPERATIONAL INTELLIGENCE</Typography>
      </Box>
    </Box>
  )

  return (
    <Box sx={{ display: 'flex' }}>
      <AppBar
        position="fixed"
        sx={{
          width: { md: `calc(100% - ${drawerWidth}px)` },
          ml: { md: `${drawerWidth}px` },
          backgroundColor: 'var(--surface-glass)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          color: 'text.primary',
          borderBottom: '1px solid var(--border)'
        }}
      >
        <Toolbar sx={{ minHeight: { xs: 60, md: 64 } }}>
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="start"
            onClick={handleDrawerToggle}
            data-testid="mobile-menu-btn"
            sx={{ mr: 2, display: { md: 'none' } }}
          >
            <ListIcon size={22} />
          </IconButton>

          <Box sx={{ flexGrow: 1 }}>
            <Breadcrumbs aria-label="breadcrumb" sx={{ '& .MuiBreadcrumbs-separator': { color: 'text.disabled' } }}>
              {getBreadcrumbs().map((crumb, index, arr) => (
                <Link
                  key={index}
                  href={crumb.path}
                  onClick={(e) => { e.preventDefault(); handleNavigation(crumb.path) }}
                  sx={{
                    textDecoration: 'none',
                    fontSize: '0.8rem',
                    fontWeight: index === arr.length - 1 ? 700 : 500,
                    color: index === arr.length - 1 ? 'text.primary' : 'text.secondary',
                    transition: 'color 0.15s ease',
                    '&:hover': { color: 'primary.main' }
                  }}
                >
                  {crumb.title}
                </Link>
              ))}
            </Breadcrumbs>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Tooltip title={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
              <IconButton color="inherit" data-testid="theme-toggle-btn" onClick={toggleColorMode}>
                {mode === 'dark' ? <Sun size={21} weight="duotone" /> : <MoonStars size={21} weight="duotone" />}
              </IconButton>
            </Tooltip>
            <Tooltip title="Notifications">
              {/* Badge is driven by the real unread count from useNotifications (keyed
                  on seller_id, updated live via a realtime subscription). MUI hides the
                  badge when the count is 0 unless showZero is set, so an empty feed
                  shows a plain bell. Clicking opens the notifications page. */}
              <IconButton
                color="inherit"
                data-testid="notifications-btn"
                onClick={() => handleNavigation('/notifications')}
              >
                <Badge badgeContent={unreadCount} color="error" max={99} sx={{ '& .MuiBadge-badge': { fontSize: 9, minWidth: 15, height: 15 } }}>
                  <Bell size={21} weight="duotone" />
                </Badge>
              </IconButton>
            </Tooltip>
            <IconButton color="inherit" data-testid="user-menu-btn" onClick={(e) => setUserMenuAnchor(e.currentTarget)}>
              <Avatar sx={{ width: 30, height: 30, bgcolor: '#00E5FF', color: '#0A0B10', fontSize: 13, fontWeight: 800 }}>D</Avatar>
            </IconButton>
          </Box>
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }}>
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth }
          }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth }
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: { xs: 2, md: 3.5 },
          width: { md: `calc(100% - ${drawerWidth}px)` },
          mt: 8,
          minHeight: '100vh'
        }}
      >
        {children}
      </Box>

      <Menu
        anchorEl={userMenuAnchor}
        open={Boolean(userMenuAnchor)}
        onClose={() => setUserMenuAnchor(null)}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
        slotProps={{ paper: { sx: { mt: 1, minWidth: 190, border: '1px solid var(--border)', boxShadow: 'var(--shadow-glass)' } } }}
      >
        <MenuItem data-testid="menu-profile" onClick={() => handleNavigation('/erp/settings/profile')}>
          <UserCircle size={18} style={{ marginRight: 10 }} /> Profile
        </MenuItem>
        <MenuItem data-testid="menu-settings" onClick={() => handleNavigation('/erp/settings')}>
          <GearSix size={18} style={{ marginRight: 10 }} /> Settings
        </MenuItem>
        <MenuItem data-testid="menu-help" onClick={() => handleNavigation('/help')}>
          <Question size={18} style={{ marginRight: 10 }} /> Help
        </MenuItem>
        <Divider />
        <MenuItem data-testid="menu-logout" onClick={handleLogout} sx={{ color: 'error.main' }}>
          <SignOut size={18} style={{ marginRight: 10 }} /> Logout
        </MenuItem>
      </Menu>
    </Box>
  )
}
