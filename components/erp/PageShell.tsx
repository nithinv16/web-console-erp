import React from 'react'
import { Box, Typography, Button, IconButton, Breadcrumbs, Link, useTheme } from '@mui/material'
import { ArrowBack } from '@mui/icons-material'
import { useRouter } from 'next/navigation'

interface PageShellProps {
    title: string
    subtitle?: string
    children: React.ReactNode
    actions?: React.ReactNode
    backPath?: string
}

export default function PageShell({ title, subtitle, children, actions, backPath }: PageShellProps) {
    const router = useRouter()
    // Follow the ERP shell's colour mode: the obsidian palette only in dark mode.
    const light = useTheme().palette.mode !== 'dark'

    return (
        <Box className={light ? 'erp-container erp-light' : 'erp-container'} sx={{ p: { xs: 1.5, sm: 3, md: 4 }, maxWidth: 1600, mx: 'auto', minHeight: '100%' }}>
            {/* Page Header */}
            <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mb: 4 }}>
                <Box>
                    {backPath && (
                        <Button
                            startIcon={<ArrowBack />}
                            onClick={() => router.push(backPath)}
                            sx={{
                                mb: 2,
                                color: 'var(--accent-secondary)',
                                textTransform: 'none',
                                '&:hover': { color: 'var(--accent-primary)', bgcolor: 'transparent' }
                            }}
                        >
                            Back
                        </Button>
                    )}
                    <Typography variant="h4" sx={{
                        fontSize: '1.5rem',
                        fontWeight: 600,
                        color: 'var(--accent-primary)',
                        letterSpacing: '-0.02em',
                        mb: 0.5
                    }}>
                        {title}
                    </Typography>
                    {subtitle && (
                        <Typography variant="body2" sx={{ color: 'var(--accent-secondary)' }}>
                            {subtitle}
                        </Typography>
                    )}
                </Box>

                {/* Page Actions */}
                {actions && (
                    <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', '& .MuiButton-root': { whiteSpace: 'nowrap' } }}>
                        {actions}
                    </Box>
                )}
            </Box>

            {/* Content */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {children}
            </Box>
        </Box>
    )
}
