'use client';

import React from 'react';
import { Box, Typography, useTheme, useMediaQuery } from '@mui/material';

interface ResponsivePageHeaderProps {
    title: string;
    subtitle?: string;
    actions?: React.ReactNode;
    children?: React.ReactNode;
}

/**
 * Responsive page header that stacks on mobile
 * 
 * @example
 * <ResponsivePageHeader
 *   title="Sales Orders"
 *   subtitle="Manage your orders"
 *   actions={
 *     <>
 *       <Button>Refresh</Button>
 *       <Button>Export</Button>
 *     </>
 *   }
 * />
 */
export default function ResponsivePageHeader({
    title,
    subtitle,
    actions,
    children
}: ResponsivePageHeaderProps) {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                justifyContent: 'space-between',
                alignItems: { xs: 'stretch', sm: 'center' },
                gap: 2,
                mb: 3,
            }}
        >
            <Box>
                <Typography
                    variant="h4"
                    sx={{
                        fontSize: { xs: '1.5rem', sm: '1.75rem', md: '2.125rem' },
                        fontWeight: 600,
                    }}
                    gutterBottom={!!subtitle}
                >
                    {title}
                </Typography>
                {subtitle && (
                    <Typography variant="body2" color="text.secondary">
                        {subtitle}
                    </Typography>
                )}
                {children}
            </Box>

            {actions && (
                <Box
                    sx={{
                        display: 'flex',
                        gap: 1,
                        flexDirection: { xs: 'column', sm: 'row' },
                        '& > *': {
                            flex: { xs: 1, sm: 'none' },
                        },
                    }}
                >
                    {actions}
                </Box>
            )}
        </Box>
    );
}

/**
 * Responsive stat card for dashboards
 */
export function ResponsiveStatCard({
    label,
    value,
    icon,
    trend,
    trendLabel,
    color = 'primary',
}: {
    label: string;
    value: string | number;
    icon?: React.ReactNode;
    trend?: 'up' | 'down' | 'neutral';
    trendLabel?: string;
    color?: string;
}) {
    return (
        <Box
            sx={{
                p: { xs: 2, md: 3 },
                borderRadius: 2,
                bgcolor: 'background.paper',
                boxShadow: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
                minHeight: { xs: 80, md: 100 },
            }}
        >
            <Box>
                <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ fontSize: { xs: '0.75rem', md: '0.875rem' } }}
                >
                    {label}
                </Typography>
                <Typography
                    variant="h5"
                    sx={{
                        fontWeight: 'bold',
                        fontSize: { xs: '1.25rem', md: '1.5rem' },
                        my: 0.5,
                    }}
                >
                    {value}
                </Typography>
                {trendLabel && (
                    <Typography
                        variant="caption"
                        color={trend === 'up' ? 'success.main' : trend === 'down' ? 'error.main' : 'text.secondary'}
                    >
                        {trendLabel}
                    </Typography>
                )}
            </Box>
            {icon && (
                <Box
                    sx={{
                        bgcolor: `${color}.light`,
                        borderRadius: '50%',
                        p: { xs: 1, md: 1.5 },
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        '& > svg': {
                            fontSize: { xs: 24, md: 32 },
                            color: `${color}.main`,
                        },
                    }}
                >
                    {icon}
                </Box>
            )}
        </Box>
    );
}

/**
 * Responsive section with title
 */
export function ResponsiveSection({
    title,
    action,
    children,
}: {
    title: string;
    action?: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <Box sx={{ mb: { xs: 2, md: 3 } }}>
            <Box
                sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    mb: { xs: 1.5, md: 2 },
                }}
            >
                <Typography
                    variant="h6"
                    sx={{ fontSize: { xs: '1rem', md: '1.25rem' } }}
                >
                    {title}
                </Typography>
                {action}
            </Box>
            {children}
        </Box>
    );
}
