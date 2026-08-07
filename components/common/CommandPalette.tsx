'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
    Dialog,
    DialogContent,
    TextField,
    List,
    ListItem,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Typography,
    Box,
    InputAdornment
} from '@mui/material';
import {
    Search,
    Dashboard,
    ShoppingCart,
    Inventory,
    Receipt,
    People,
    Settings,
    Add,
    ArrowForward
} from '@mui/icons-material';
import { useRouter } from 'next/navigation';

interface CommandOption {
    id: string;
    title: string;
    subtitle?: string;
    icon: React.ReactNode;
    action: () => void;
    category: 'Navigation' | 'Action' | 'Help';
}

export default function CommandPalette() {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [selectedIndex, setSelectedIndex] = useState(0);
    const router = useRouter();
    const inputRef = useRef<HTMLInputElement>(null);

    // Toggle with Cmd+K or Ctrl+K
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
                e.preventDefault();
                setOpen(prev => !prev);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    const commands: CommandOption[] = [
        {
            id: 'nav-dashboard',
            title: 'Go to Dashboard',
            subtitle: 'Main overview',
            icon: <Dashboard fontSize="small" />,
            action: () => router.push('/erp'),
            category: 'Navigation'
        },
        {
            id: 'nav-orders',
            title: 'Go to Sales Orders',
            subtitle: 'View and manage orders',
            icon: <ShoppingCart fontSize="small" />,
            action: () => router.push('/erp/sales/orders'),
            category: 'Navigation'
        },
        {
            id: 'nav-products',
            title: 'Go to Products',
            subtitle: 'Inventory management',
            icon: <Inventory fontSize="small" />,
            action: () => router.push('/erp/inventory/products'),
            category: 'Navigation'
        },
        {
            id: 'nav-invoices',
            title: 'Go to Invoices',
            subtitle: 'Billing and payments',
            icon: <Receipt fontSize="small" />,
            action: () => router.push('/erp/sales/invoices'),
            category: 'Navigation'
        },
        {
            id: 'act-new-order',
            title: 'Create New Order',
            subtitle: 'Start a fresh sales order',
            icon: <Add fontSize="small" />,
            action: () => router.push('/erp/sales/orders/new'),
            category: 'Action'
        },
        {
            id: 'act-new-product',
            title: 'Add New Product',
            subtitle: 'Add item to inventory',
            icon: <Add fontSize="small" />,
            action: () => router.push('/erp/inventory/products/new'),
            category: 'Action'
        },
        {
            id: 'act-new-invoice',
            title: 'Create Invoice',
            subtitle: 'Generate a new bill',
            icon: <Add fontSize="small" />,
            action: () => router.push('/erp/sales/invoices/create'),
            category: 'Action'
        }
    ];

    const filteredCommands = commands.filter(cmd =>
        cmd.title.toLowerCase().includes(query.toLowerCase()) ||
        (cmd.subtitle && cmd.subtitle.toLowerCase().includes(query.toLowerCase()))
    );

    const handleClose = () => {
        setOpen(false);
        setQuery('');
        setSelectedIndex(0);
    };

    const executeCommand = (cmd: CommandOption) => {
        cmd.action();
        handleClose();
    };

    // Keyboard navigation within the palette
    const handleInputKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex(prev => (prev + 1) % filteredCommands.length);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex(prev => (prev - 1 + filteredCommands.length) % filteredCommands.length);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (filteredCommands[selectedIndex]) {
                executeCommand(filteredCommands[selectedIndex]);
            }
        } else if (e.key === 'Escape') {
            handleClose();
        }
    };

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            maxLength="md"
            fullWidth
            PaperProps={{
                sx: {
                    bgcolor: 'var(--obsidian-surface)',
                    border: '1px solid var(--obsidian-border)',
                    borderRadius: '12px',
                    backgroundImage: 'none',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
                }
            }}
            sx={{ backdropFilter: 'blur(4px)' }}
        >
            <DialogContent sx={{ p: 0 }}>
                <Box sx={{ p: 2, borderBottom: '1px solid var(--obsidian-border)' }}>
                    <TextField
                        inputRef={inputRef}
                        autoFocus
                        fullWidth
                        placeholder="Type a command or search..."
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setSelectedIndex(0);
                        }}
                        onKeyDown={handleInputKeyDown}
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <Search sx={{ color: 'var(--accent-secondary)' }} />
                                </InputAdornment>
                            ),
                            disableUnderline: true,
                            sx: { fontSize: '1.1rem', color: 'var(--accent-primary)' }
                        }}
                        variant="standard"
                    />
                </Box>

                <List sx={{ py: 1, maxHeight: '60vh', overflow: 'auto' }}>
                    {filteredCommands.length === 0 ? (
                        <Box sx={{ p: 4, textAlign: 'center', color: 'var(--accent-secondary)' }}>
                            <Typography>No commands found</Typography>
                        </Box>
                    ) : (
                        filteredCommands.map((cmd, index) => (
                            <ListItem key={cmd.id} disablePadding>
                                <ListItemButton
                                    selected={index === selectedIndex}
                                    onClick={() => executeCommand(cmd)}
                                    sx={{
                                        mx: 1,
                                        borderRadius: '8px',
                                        '&.Mui-selected': {
                                            bgcolor: 'var(--accent-primary)',
                                            color: 'black',
                                            '&:hover': { bgcolor: 'var(--accent-primary)' },
                                            '& .MuiListItemIcon-root': { color: 'black' },
                                            '& .MuiTypography-caption': { color: 'rgba(0,0,0,0.7)' }
                                        },
                                        '&:hover': {
                                            bgcolor: 'var(--obsidian-surface-hover)'
                                        }
                                    }}
                                >
                                    <ListItemIcon sx={{ color: 'var(--accent-secondary)', minWidth: 40 }}>
                                        {cmd.icon}
                                    </ListItemIcon>
                                    <ListItemText
                                        primary={cmd.title}
                                        secondary={cmd.subtitle}
                                        primaryTypographyProps={{ fontWeight: 500 }}
                                        secondaryTypographyProps={{
                                            color: index === selectedIndex ? 'rgba(0,0,0,0.6)' : 'var(--accent-secondary)',
                                            fontSize: '0.75rem'
                                        }}
                                    />
                                    {index === selectedIndex && (
                                        <ArrowForward fontSize="small" sx={{ opacity: 0.5 }} />
                                    )}
                                </ListItemButton>
                            </ListItem>
                        ))
                    )}
                </List>

                <Box sx={{
                    p: 1.5,
                    bgcolor: 'var(--obsidian-bg)',
                    borderTop: '1px solid var(--obsidian-border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    color: 'var(--accent-secondary)'
                }}>
                    <Box sx={{ display: 'flex', gap: 2 }}>
                        <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <span style={{ bgcolor: 'var(--obsidian-surface)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--obsidian-border)' }}>↑↓</span> to navigate
                        </Typography>
                        <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <span style={{ bgcolor: 'var(--obsidian-surface)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--obsidian-border)' }}>↵</span> to select
                        </Typography>
                    </Box>
                </Box>
            </DialogContent>
        </Dialog>
    );
}
