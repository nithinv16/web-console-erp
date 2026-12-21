'use client';

import React, { useState } from 'react';
import { InteractiveDashboard, MetricCard } from '@/components/reports/InteractiveDashboard';
import { DrillDownTable } from '@/components/reports/DrillDownTable';
import { InteractiveChart, MultiSeriesChart } from '@/components/reports/InteractiveChart';
import { Card, CardContent, Typography } from '@mui/material';
import { Tabs, Tab, Box } from '@mui/material';

// Sample data - in production, this would come from API
const generateSampleData = (level: number, filters: Record<string, any>) => {
  if (level === 0) {
    // Overview level
    return {
      metrics: {
        totalSales: 5250000,
        totalOrders: 1250,
        avgOrderValue: 4200,
        topCustomers: 45,
      },
      salesByCategory: [
        { name: 'Electronics', value: 2100000, orders: 450 },
        { name: 'Clothing', value: 1575000, orders: 380 },
        { name: 'Home & Kitchen', value: 1050000, orders: 280 },
        { name: 'Books', value: 525000, orders: 140 },
      ],
      salesByMonth: [
        { month: 'Jan', sales: 850000, orders: 200 },
        { month: 'Feb', sales: 920000, orders: 215 },
        { month: 'Mar', sales: 1100000, orders: 250 },
        { month: 'Apr', sales: 980000, orders: 230 },
        { month: 'May', sales: 1050000, orders: 240 },
        { month: 'Jun', sales: 1350000, orders: 315 },
      ],
    };
  } else if (level === 1) {
    // Category drill-down
    const category = filters.category;
    return {
      categoryName: category,
      products: [
        { name: 'Product A', sales: 450000, orders: 120, margin: 25 },
        { name: 'Product B', sales: 380000, orders: 95, margin: 22 },
        { name: 'Product C', sales: 320000, orders: 85, margin: 28 },
        { name: 'Product D', sales: 280000, orders: 70, margin: 20 },
        { name: 'Product E', sales: 220000, orders: 55, margin: 24 },
      ],
      salesTrend: [
        { month: 'Jan', sales: 140000, orders: 35 },
        { month: 'Feb', sales: 155000, orders: 38 },
        { month: 'Mar', sales: 185000, orders: 45 },
        { month: 'Apr', sales: 165000, orders: 40 },
        { month: 'May', sales: 175000, orders: 42 },
        { month: 'Jun', sales: 230000, orders: 55 },
      ],
    };
  } else if (level === 2) {
    // Product drill-down
    const product = filters.product;
    return {
      productName: product,
      transactions: [
        {
          date: '2024-06-15',
          customer: 'ABC Corp',
          quantity: 25,
          amount: 125000,
          status: 'Delivered',
        },
        {
          date: '2024-06-12',
          customer: 'XYZ Ltd',
          quantity: 18,
          amount: 90000,
          status: 'Delivered',
        },
        {
          date: '2024-06-08',
          customer: 'PQR Industries',
          quantity: 32,
          amount: 160000,
          status: 'In Transit',
        },
        {
          date: '2024-06-05',
          customer: 'LMN Enterprises',
          quantity: 15,
          amount: 75000,
          status: 'Delivered',
        },
      ],
    };
  }

  return {};
};

export default function InteractiveDashboardPage() {
  const [selectedView, setSelectedView] = useState<'chart' | 'table'>('chart');

  const handleDrillDown = async (level: number, filters: Record<string, any>) => {
    // Simulate API call
    await new Promise((resolve) => setTimeout(resolve, 500));
    return generateSampleData(level, filters);
  };

  const renderChart = (data: any, level: number) => {
    if (level === 0) {
      return (
        <div className="space-y-6">
          {/* Metrics Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              title="Total Sales"
              value={`₹${(data.metrics.totalSales / 100000).toFixed(2)}L`}
              change={12.5}
              changeLabel="vs last month"
              clickable={false}
            />
            <MetricCard
              title="Total Orders"
              value={data.metrics.totalOrders}
              change={8.3}
              changeLabel="vs last month"
              clickable={false}
            />
            <MetricCard
              title="Avg Order Value"
              value={`₹${data.metrics.avgOrderValue.toLocaleString('en-IN')}`}
              change={4.2}
              changeLabel="vs last month"
              clickable={false}
            />
            <MetricCard
              title="Top Customers"
              value={data.metrics.topCustomers}
              change={-2.1}
              changeLabel="vs last month"
              clickable={false}
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <InteractiveChart
              data={data.salesByCategory}
              type="bar"
              xKey="name"
              yKey="value"
              title="Sales by Category"
              onDataPointClick={(item) => {
                // This would trigger drill-down
                console.log('Clicked category:', item);
              }}
            />
            <MultiSeriesChart
              data={data.salesByMonth}
              type="line"
              xKey="month"
              series={[
                { key: 'sales', name: 'Sales (₹)', color: '#3b82f6' },
                { key: 'orders', name: 'Orders', color: '#10b981' },
              ]}
              title="Monthly Trend"
            />
          </div>
        </div>
      );
    } else if (level === 1) {
      return (
        <div className="space-y-6">
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                {data.categoryName} - Product Performance
              </Typography>
              <InteractiveChart
                data={data.products}
                type="bar"
                xKey="name"
                yKey="sales"
                onDataPointClick={(item) => {
                  console.log('Clicked product:', item);
                }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Sales Trend
              </Typography>
              <MultiSeriesChart
                data={data.salesTrend}
                type="line"
                xKey="month"
                series={[
                  { key: 'sales', name: 'Sales (₹)', color: '#3b82f6' },
                  { key: 'orders', name: 'Orders', color: '#10b981' },
                ]}
              />
            </CardContent>
          </Card>
        </div>
      );
    } else if (level === 2) {
      return null; // No charts at transaction level
    }

    return null;
  };

  const renderTable = (data: any, level: number) => {
    if (level === 0) {
      return (
        <DrillDownTable
          data={data.salesByCategory}
          columns={[
            { key: 'name', label: 'Category', format: 'text' },
            { key: 'value', label: 'Sales', format: 'currency', align: 'right' },
            { key: 'orders', label: 'Orders', format: 'number', align: 'right' },
          ]}
          onRowClick={(row) => {
            // Trigger drill-down to category level
            console.log('Drill down to category:', row.name);
          }}
        />
      );
    } else if (level === 1) {
      return (
        <DrillDownTable
          data={data.products}
          columns={[
            { key: 'name', label: 'Product', format: 'text' },
            { key: 'sales', label: 'Sales', format: 'currency', align: 'right' },
            { key: 'orders', label: 'Orders', format: 'number', align: 'right' },
            { key: 'margin', label: 'Margin %', format: 'percentage', align: 'right' },
          ]}
          onRowClick={(row) => {
            // Trigger drill-down to product level
            console.log('Drill down to product:', row.name);
          }}
        />
      );
    } else if (level === 2) {
      return (
        <DrillDownTable
          data={data.transactions}
          columns={[
            { key: 'date', label: 'Date', format: 'date' },
            { key: 'customer', label: 'Customer', format: 'text' },
            { key: 'quantity', label: 'Quantity', format: 'number', align: 'right' },
            { key: 'amount', label: 'Amount', format: 'currency', align: 'right' },
            { key: 'status', label: 'Status', format: 'text' },
          ]}
          clickableRows={false}
          showActions={false}
        />
      );
    }

    return null;
  };

  return (
    <Box sx={{ maxWidth: 1400, mx: 'auto', py: 3, display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Typography variant="h4" fontWeight="bold" gutterBottom>
          Interactive Sales Dashboard
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Click on any metric or chart element to drill down for details
        </Typography>
      </Box>

      <Tabs value={selectedView === 'chart' ? 0 : 1} onChange={(_, newValue) => setSelectedView(newValue === 0 ? 'chart' : 'table')}>
        <Tab label="Chart View" />
        <Tab label="Table View" />
      </Tabs>

      <Box>
        {selectedView === 'chart' && (
          <InteractiveDashboard
            initialData={generateSampleData(0, {})}
            onDrillDown={handleDrillDown}
            renderChart={renderChart}
          />
        )}
        {selectedView === 'table' && (
          <InteractiveDashboard
            initialData={generateSampleData(0, {})}
            onDrillDown={handleDrillDown}
            renderTable={renderTable}
          />
        )}
      </Box>
    </Box>
  );
}
