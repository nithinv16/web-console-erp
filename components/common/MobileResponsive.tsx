'use client';

import React from 'react';
import { Box, useTheme, useMediaQuery } from '@mui/material';

interface MobileTableWrapperProps {
    children: React.ReactNode;
    minWidth?: number;
}

/**
 * Wrapper component for tables that enables horizontal scrolling on mobile
 * 
 * @example
 * <MobileTableWrapper>
 *   <Table>...</Table>
 * </MobileTableWrapper>
 */
export default function MobileTableWrapper({
    children,
    minWidth = 600
}: MobileTableWrapperProps) {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));

    if (!isMobile) {
        return <>{children}</>;
    }

    return (
        <Box
            sx={{
                width: '100%',
                overflowX: 'auto',
                WebkitOverflowScrolling: 'touch', // Smooth scrolling on iOS
                mx: -1.5, // Negative margin to edge
                px: 1.5, // Padding to compensate
                // Scrollbar styling
                '&::-webkit-scrollbar': {
                    height: 6,
                },
                '&::-webkit-scrollbar-track': {
                    backgroundColor: 'action.hover',
                    borderRadius: 3,
                },
                '&::-webkit-scrollbar-thumb': {
                    backgroundColor: 'action.disabled',
                    borderRadius: 3,
                },
                // Table styling
                '& table, & .MuiTable-root': {
                    minWidth: minWidth,
                },
            }}
        >
            {children}
        </Box>
    );
}

/**
 * Responsive card grid that adjusts columns based on screen size
 */
export function ResponsiveCardGrid({
    children,
    minCardWidth = 280
}: {
    children: React.ReactNode;
    minCardWidth?: number;
}) {
    return (
        <Box
            sx={{
                display: 'grid',
                gridTemplateColumns: {
                    xs: '1fr',
                    sm: `repeat(auto-fill, minmax(${minCardWidth}px, 1fr))`,
                },
                gap: { xs: 2, md: 3 },
            }}
        >
            {children}
        </Box>
    );
}

/**
 * Responsive button group that stacks on mobile
 */
export function ResponsiveButtonGroup({
    children,
    className = ''
}: {
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <Box
            className={`flex-wrap-mobile ${className}`}
            sx={{
                display: 'flex',
                gap: { xs: 1, md: 2 },
                flexDirection: { xs: 'column', sm: 'row' },
                '& > *': {
                    flex: { xs: '1 1 100%', sm: '0 0 auto' },
                },
            }}
        >
            {children}
        </Box>
    );
}

/**
 * Form row that stacks on mobile
 */
export function ResponsiveFormRow({
    children,
    className = ''
}: {
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <Box
            className={className}
            sx={{
                display: 'flex',
                gap: 2,
                flexDirection: { xs: 'column', md: 'row' },
                '& > *': {
                    flex: { xs: '1 1 100%', md: 1 },
                },
            }}
        >
            {children}
        </Box>
    );
}
