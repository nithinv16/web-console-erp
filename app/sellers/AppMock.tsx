/**
 * HTML recreations of the DukaaOn seller console, shown on the /sellers landing page
 * in place of screenshots.
 *
 * Each panel mirrors the real screen it is named after:
 *   dashboard  -> app/dashboard/page.tsx            (stat tiles, recent orders, low stock)
 *   orders     -> app/wholesaler/orders/page.tsx    (status tabs, order rows)
 *   inventory  -> app/erp/inventory/products/page.tsx (Product / SKU / Category / Price / Stock / Status)
 *   invoices   -> app/erp/sales/invoices/page.tsx   (Invoice # / Customer / Date / Amount / Balance / Status / E-Invoice)
 *
 * Column headings, status vocabularies and sidebar labels are copied from those files
 * so the recreation cannot drift into showing a product that does not exist. Order
 * statuses are the real union (pending | confirmed | shipped | delivered | cancelled);
 * invoice statuses are the real set (draft | sent | paid | overdue | cancelled).
 *
 * A server component with no interactivity — it renders to static markup and ships no
 * JavaScript, which is the whole point of using it on an ad landing page.
 *
 * ALL DATA HERE IS INVENTED DEMO DATA. Business and product names are deliberately
 * generic so nothing resembles a real DukaaOn retailer, and no third-party brand names
 * are used, which keeps this safe to run in paid advertising.
 */

import React from 'react';
import styles from './appMock.module.css';
import {
  GridIcon,
  StoreIcon,
  TagIcon,
  PackageIcon,
  DocumentTextIcon,
  UsersIcon,
  ChartGrowthIcon,
  TruckIcon,
  SettingsIcon,
  CurrencyRupeeIcon,
  AlertTriangleIcon,
} from '@/components/seo/Icons';

export type MockScreen = 'dashboard' | 'orders' | 'inventory' | 'invoices';

/** Sidebar labels, in the order components/layout/Sidebar.tsx declares them. */
const NAV: { label: string; iconKey: string; for: MockScreen[] }[] = [
  { label: 'Dashboard', iconKey: 'dashboard', for: ['dashboard'] },
  { label: 'Orders', iconKey: 'orders', for: ['orders'] },
  { label: 'Products', iconKey: 'products', for: [] },
  { label: 'Inventory', iconKey: 'inventory', for: ['inventory'] },
  { label: 'Invoices', iconKey: 'invoices', for: ['invoices'] },
  { label: 'Customers', iconKey: 'customers', for: [] },
  { label: 'Analytics', iconKey: 'analytics', for: [] },
  { label: 'Deliveries', iconKey: 'deliveries', for: [] },
  { label: 'Settings', iconKey: 'settings', for: [] },
];

const TITLES: Record<MockScreen, string> = {
  dashboard: 'Dashboard',
  orders: 'Orders',
  inventory: 'Inventory',
  invoices: 'Invoices',
};

function NavIcon({ name, active }: { name: string; active: boolean }) {
  const color = active ? '#ff9838' : '#9ca3af';
  const size = 14;
  switch (name) {
    case 'dashboard': return <GridIcon size={size} color={color} />;
    case 'orders': return <StoreIcon size={size} color={color} />;
    case 'products': return <TagIcon size={size} color={color} />;
    case 'inventory': return <PackageIcon size={size} color={color} />;
    case 'invoices': return <DocumentTextIcon size={size} color={color} />;
    case 'customers': return <UsersIcon size={size} color={color} />;
    case 'analytics': return <ChartGrowthIcon size={size} color={color} />;
    case 'deliveries': return <TruckIcon size={size} color={color} />;
    case 'settings': return <SettingsIcon size={size} color={color} />;
    default: return <GridIcon size={size} color={color} />;
  }
}

function Shell({ screen, children }: { screen: MockScreen; children: React.ReactNode }) {
  return (
    <div className={styles.stage}>
      {/* aria-hidden: this is decorative product imagery. The surrounding <figure>
          caption and the section copy carry the meaning, so a screen reader should not
          have to wade through a fake table. */}
      <div className={styles.app} aria-hidden="true">
        <aside className={styles.side}>
          <div className={styles.sideBrand}>
            <span className={styles.sideMark}>D</span>
            DukaaOn
          </div>
          <ul className={styles.nav}>
            {NAV.map(item => {
              const active = item.for.includes(screen);
              return (
                <li
                  key={item.label}
                  className={`${styles.navItem} ${active ? styles.navItemActive : ''}`}
                >
                  <span className={styles.navDot}>
                    <NavIcon name={item.iconKey} active={active} />
                  </span>
                  {item.label}
                </li>
              );
            })}
          </ul>
        </aside>

        <div className={styles.main}>
          <div className={styles.top}>
            <span className={styles.topTitle}>{TITLES[screen]}</span>
            <span className={styles.topSearch}>Search…</span>
            <span className={styles.topAvatar}>L</span>
          </div>
          <div className={styles.body}>{children}</div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ dashboard */
function Dashboard() {
  const stats = [
    { label: 'Total Orders', value: '128', icon: <StoreIcon size={15} color="#ff9838" />, delta: '+12 this week' },
    { label: 'Revenue', value: '₹4.2L', icon: <CurrencyRupeeIcon size={15} color="#10b981" />, delta: '+18% vs last month' },
    { label: 'Products', value: '342', icon: <TagIcon size={15} color="#60a5fa" />, delta: '24 categories' },
    { label: 'Low Stock', value: '5', icon: <AlertTriangleIcon size={15} color="#f59e0b" />, delta: 'Reorder suggested', warn: true },
  ];

  const recent = [
    { id: '#ORD-2481', who: 'Sri Krishna Stores', amt: '₹18,450', status: 'Pending', cls: 'chipWarn' },
    { id: '#ORD-2480', who: 'New Balaji Kirana', amt: '₹7,220', status: 'Confirmed', cls: 'chipInfo' },
    { id: '#ORD-2479', who: 'Ganesh Provision', amt: '₹32,900', status: 'Shipped', cls: 'chipNeutral' },
    { id: '#ORD-2478', who: 'Lakshmi Traders', amt: '₹5,680', status: 'Delivered', cls: 'chipSuccess' },
  ];

  const low = [
    { name: 'Namkeen 200g', left: 8, pct: 12 },
    { name: 'Detergent Bar 250g', left: 14, pct: 22 },
    { name: 'Tea Leaves 250g', left: 3, pct: 6 },
  ];

  return (
    <>
      <div className={styles.statRow}>
        {stats.map(s => (
          <div key={s.label} className={styles.statTile}>
            <div className={styles.statTop}>
              <span className={styles.statLabel}>{s.label}</span>
              <span className={styles.statIcon}>{s.icon}</span>
            </div>
            <div className={styles.statNum}>{s.value}</div>
            <span className={`${styles.statDelta} ${s.warn ? styles.statDeltaWarn : ''}`}>
              {s.delta}
            </span>
          </div>
        ))}
      </div>

      <div className={styles.panelSplit}>
        <div className={styles.panel}>
          <div className={styles.panelHead}>
            Recent Orders
            <span className={styles.panelLink}>View all</span>
          </div>
          <table className={styles.table}>
            <tbody>
              {recent.map(r => (
                <tr key={r.id}>
                  <td className={styles.strong}>{r.id}</td>
                  <td className={styles.dim}>{r.who}</td>
                  <td className={`${styles.num} ${styles.strong}`}>{r.amt}</td>
                  <td>
                    <span className={`${styles.chip} ${styles[r.cls]}`}>{r.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={styles.panel}>
          <div className={styles.panelHead}>Low Stock</div>
          <ul className={styles.miniList}>
            {low.map(p => (
              <li key={p.name} className={styles.miniRow}>
                <span className={styles.swatch} style={{ color: '#f59e0b' }}>
                  <PackageIcon size={13} color="#f59e0b" />
                </span>
                <span>
                  <span className={styles.miniName}>{p.name}</span>
                  <span className={styles.miniSub}>{p.left} units left</span>
                  <span className={styles.bar}>
                    {/* eslint-disable-next-line react/forbid-dom-props */}
                    <span className={`${styles.barFill} ${p.pct < 15 ? styles.barFillLow : ''}`} style={{ width: `${p.pct}%` }} />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

/* --------------------------------------------------------------------- orders */
function Orders() {
  const rows = [
    { id: '#ORD-2481', who: 'Sri Krishna Stores', items: '14 items', amt: '₹18,450', status: 'Pending', cls: 'chipWarn' },
    { id: '#ORD-2480', who: 'New Balaji Kirana', items: '6 items', amt: '₹7,220', status: 'Confirmed', cls: 'chipInfo' },
    { id: '#ORD-2479', who: 'Ganesh Provision', items: '28 items', amt: '₹32,900', status: 'Shipped', cls: 'chipNeutral' },
    { id: '#ORD-2478', who: 'Lakshmi Traders', items: '4 items', amt: '₹5,680', status: 'Delivered', cls: 'chipSuccess' },
    { id: '#ORD-2477', who: 'Anand Super Market', items: '19 items', amt: '₹24,130', status: 'Confirmed', cls: 'chipInfo' },
    { id: '#ORD-2476', who: 'Vinayaka Stores', items: '9 items', amt: '₹11,900', status: 'Delivered', cls: 'chipSuccess' },
  ];

  return (
    <>
      <div className={styles.tabs}>
        <span className={`${styles.tab} ${styles.tabActive}`}>
          All<span className={styles.tabCount}>128</span>
        </span>
        <span className={styles.tab}>
          Pending<span className={styles.tabCount}>12</span>
        </span>
        <span className={styles.tab}>
          Confirmed<span className={styles.tabCount}>31</span>
        </span>
        <span className={styles.tab}>Shipped</span>
        <span className={styles.tab}>Delivered</span>
      </div>

      <div className={styles.panel}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Order</th>
              <th>Retailer</th>
              <th>Items</th>
              <th className={styles.num}>Amount</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id}>
                <td className={styles.strong}>{r.id}</td>
                <td className={styles.dim}>{r.who}</td>
                <td className={styles.sku}>{r.items}</td>
                <td className={`${styles.num} ${styles.strong}`}>{r.amt}</td>
                <td>
                  <span className={`${styles.chip} ${styles[r.cls]}`}>{r.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ inventory */
function Inventory() {
  const rows = [
    { badge: 'BP', name: 'Biscuits Family Pack', sku: 'SKU-10482', cat: 'Bakery', price: '₹240', stock: '1,240', status: 'Active', cls: 'chipSuccess' },
    { badge: 'SD', name: 'Soft Drink 750ml', sku: 'SKU-10391', cat: 'Beverages', price: '₹38', stock: '860', status: 'Active', cls: 'chipSuccess' },
    { badge: 'NK', name: 'Namkeen 200g', sku: 'SKU-10233', cat: 'Snacks', price: '₹55', stock: '8', status: 'Low', cls: 'chipDanger' },
    { badge: 'DB', name: 'Detergent Bar 250g', sku: 'SKU-10190', cat: 'Home Care', price: '₹22', stock: '14', status: 'Low', cls: 'chipWarn' },
    { badge: 'TL', name: 'Tea Leaves 250g', sku: 'SKU-10118', cat: 'Staples', price: '₹145', stock: '3', status: 'Low', cls: 'chipDanger' },
    { badge: 'CO', name: 'Cooking Oil 1L', sku: 'SKU-10077', cat: 'Staples', price: '₹185', stock: '520', status: 'Active', cls: 'chipSuccess' },
  ];

  return (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        Products
        <span className={styles.panelLink}>2 warehouses</span>
      </div>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Product</th>
            <th>Category</th>
            <th className={styles.num}>Price</th>
            <th className={styles.num}>Stock</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.sku}>
              <td>
                <span className={styles.prod}>
                  <span className={styles.swatch} style={{ fontSize: '0.85cqw', fontWeight: 700, color: '#ff9838' }}>{r.badge}</span>
                  <span>
                    <span className={styles.miniName}>{r.name}</span>
                    <span className={styles.sku}>{r.sku}</span>
                  </span>
                </span>
              </td>
              <td className={styles.dim}>{r.cat}</td>
              <td className={`${styles.num} ${styles.strong}`}>{r.price}</td>
              <td className={`${styles.num} ${styles.strong}`}>{r.stock}</td>
              <td>
                <span className={`${styles.chip} ${styles[r.cls]}`}>{r.status}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------- invoices */
function Invoices() {
  const rows = [
    { id: 'INV-2026-0481', who: 'Sri Krishna Stores', date: '14 Sep', amt: '₹18,450', bal: '₹0', status: 'Paid', cls: 'chipSuccess', e: 'Filed' },
    { id: 'INV-2026-0480', who: 'New Balaji Kirana', date: '13 Sep', amt: '₹7,220', bal: '₹3,000', status: 'Sent', cls: 'chipInfo', e: 'Filed' },
    { id: 'INV-2026-0479', who: 'Ganesh Provision', date: '11 Sep', amt: '₹32,900', bal: '₹32,900', status: 'Overdue', cls: 'chipDanger', e: 'Filed' },
    { id: 'INV-2026-0478', who: 'Lakshmi Traders', date: '10 Sep', amt: '₹5,680', bal: '₹0', status: 'Paid', cls: 'chipSuccess', e: 'Filed' },
    { id: 'INV-2026-0477', who: 'Anand Super Market', date: '09 Sep', amt: '₹24,130', bal: '₹12,000', status: 'Sent', cls: 'chipInfo', e: 'Pending' },
    { id: 'INV-2026-0476', who: 'Vinayaka Stores', date: '08 Sep', amt: '₹11,900', bal: '₹0', status: 'Draft', cls: 'chipNeutral', e: '—' },
  ];

  return (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        GST Invoices
        <span className={styles.panelLink}>GSTR-1 ready</span>
      </div>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Invoice #</th>
            <th>Customer</th>
            <th>Date</th>
            <th className={styles.num}>Amount</th>
            <th className={styles.num}>Balance</th>
            <th>Status</th>
            <th>E-Invoice</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.id}>
              <td className={styles.strong}>{r.id}</td>
              <td className={styles.dim}>{r.who}</td>
              <td className={styles.sku}>{r.date}</td>
              <td className={`${styles.num} ${styles.strong}`}>{r.amt}</td>
              <td className={`${styles.num} ${styles.dim}`}>{r.bal}</td>
              <td>
                <span className={`${styles.chip} ${styles[r.cls]}`}>{r.status}</span>
              </td>
              <td className={styles.sku}>{r.e}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const SCREENS: Record<MockScreen, () => React.JSX.Element> = {
  dashboard: Dashboard,
  orders: Orders,
  inventory: Inventory,
  invoices: Invoices,
};

export default function AppMock({ screen }: { screen: MockScreen }) {
  const Screen = SCREENS[screen];
  return (
    <Shell screen={screen}>
      <Screen />
    </Shell>
  );
}
