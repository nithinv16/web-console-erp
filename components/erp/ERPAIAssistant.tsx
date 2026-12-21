'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    Box,
    Fab,
    Drawer,
    Typography,
    TextField,
    IconButton,
    InputAdornment,
    Divider,
    Card,
    CardContent,
    LinearProgress,
    Chip,
    Avatar,
    List,
    ListItem,
    ListItemIcon,
    ListItemText,
    ListItemButton,
    Button,
    Badge,
    Tooltip,
    Collapse,
    Paper,
} from '@mui/material';
import {
    SmartToy,
    Close,
    Send,
    Mic,
    MicOff,
    Lightbulb,
    Warning,
    CheckCircle,
    Info,
    TrendingUp,
    AutoAwesome,
    History,
    Keyboard,
    ExpandMore,
    ExpandLess,
    ContentCopy,
    Refresh,
    Receipt,
    Inventory,
    People,
    AttachMoney,
    Analytics,
    Settings,
    Help,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import { erpAIHub, type AISuggestion, type AIContext, type ERPModule } from '@/lib/services/erp/ai-integration-hub';

interface ERPAIAssistantProps {
    module: ERPModule;
    subModule?: string;
    contextData?: Record<string, any>;
    onAction?: (action: string, params?: Record<string, any>) => void;
}

interface ChatMessage {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
    data?: any;
    actions?: { label: string; action: string }[];
}

/**
 * ERP AI Assistant Component
 * 
 * A floating AI assistant that provides contextual help, suggestions,
 * and natural language queries across all ERP modules.
 * 
 * Features:
 * - Natural language queries
 * - Voice input (coming soon)
 * - Contextual suggestions based on current module
 * - Quick actions
 * - Keyboard shortcuts
 */
export function ERPAIAssistant({
    module,
    subModule,
    contextData,
    onAction,
}: ERPAIAssistantProps) {
    const { user } = useAuth();
    // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
    // never passed and the page spun forever.
    const { sellerId } = useSellerScope();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [loading, setLoading] = useState(false);
    const [voiceActive, setVoiceActive] = useState(false);
    const [suggestions, setSuggestions] = useState<AISuggestion[]>([]);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [showShortcuts, setShowShortcuts] = useState(false);
    const [showHistory, setShowHistory] = useState(false);

    const chatEndRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    // Get company ID
    const getCompanyId = useCallback(() => {
        return sellerId || user?.id || '';
    }, [user]);

    // Create AI context
    const getAIContext = useCallback((): AIContext => ({
        userId: user?.id || '',
        companyId: getCompanyId(),
        module,
        subModule,
        currentData: contextData,
    }), [user, getCompanyId, module, subModule, contextData]);

    // Fetch suggestions when module changes
    useEffect(() => {
        if (open && user?.id) {
            fetchSuggestions();
        }
    }, [open, module, subModule, user?.id]);

    // Scroll to bottom when new messages arrive
    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    // Keyboard shortcut listener
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Ctrl+K or Command+K to open assistant
            if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
                e.preventDefault();
                setOpen(prev => !prev);
            }
            // Escape to close
            if (e.key === 'Escape' && open) {
                setOpen(false);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [open]);

    // Focus input when drawer opens
    useEffect(() => {
        if (open) {
            setTimeout(() => inputRef.current?.focus(), 100);
        }
    }, [open]);

    // Fetch AI suggestions
    const fetchSuggestions = async () => {
        try {
            setLoading(true);
            const context = getAIContext();
            const newSuggestions = await erpAIHub.getSuggestions(context);
            setSuggestions(newSuggestions);
        } catch (error) {
            console.error('Error fetching suggestions:', error);
        } finally {
            setLoading(false);
        }
    };

    // Handle query submission
    const handleSubmit = async () => {
        if (!query.trim()) return;

        const userMessage: ChatMessage = {
            id: `msg_${Date.now()}`,
            role: 'user',
            content: query,
            timestamp: new Date(),
        };

        setMessages(prev => [...prev, userMessage]);
        setQuery('');
        setLoading(true);

        try {
            const context = getAIContext();
            const result = await erpAIHub.processQuery(context, query);

            const assistantMessage: ChatMessage = {
                id: `msg_${Date.now()}_resp`,
                role: 'assistant',
                content: result.response,
                timestamp: new Date(),
                data: result.data,
                actions: result.actions?.map(a => ({ label: a.label, action: a.handler })),
            };

            setMessages(prev => [...prev, assistantMessage]);
        } catch (error) {
            const errorMessage: ChatMessage = {
                id: `msg_${Date.now()}_err`,
                role: 'assistant',
                content: 'Sorry, I encountered an error. Please try again.',
                timestamp: new Date(),
            };
            setMessages(prev => [...prev, errorMessage]);
        } finally {
            setLoading(false);
        }
    };

    // Handle suggestion click
    const handleSuggestionClick = (suggestion: AISuggestion) => {
        if (suggestion.action && onAction) {
            onAction(suggestion.action.handler, suggestion.action.params);
        }
    };

    // Handle voice input toggle
    const toggleVoice = () => {
        setVoiceActive(prev => !prev);
        // TODO: Implement voice recognition
    };

    // Get module-specific quick actions
    const getQuickActions = () => {
        const actions: { icon: React.ReactNode; label: string; query: string }[] = [];

        switch (module) {
            case 'sales':
                actions.push(
                    { icon: <Receipt />, label: 'Create Invoice', query: 'Create a new invoice' },
                    { icon: <AttachMoney />, label: 'View Outstanding', query: 'Show outstanding payments' },
                    { icon: <TrendingUp />, label: 'Sales Summary', query: 'What are my sales this month?' },
                );
                break;
            case 'inventory':
                actions.push(
                    { icon: <Inventory />, label: 'Low Stock', query: 'Show low stock items' },
                    { icon: <Warning />, label: 'Expiring Soon', query: 'Products expiring in 30 days' },
                    { icon: <Analytics />, label: 'Stock Value', query: 'Total inventory value' },
                );
                break;
            case 'purchase':
                actions.push(
                    { icon: <Receipt />, label: 'Pending POs', query: 'Show pending purchase orders' },
                    { icon: <People />, label: 'Top Suppliers', query: 'Who are our top suppliers?' },
                    { icon: <TrendingUp />, label: 'Purchase Trends', query: 'Purchase trends this quarter' },
                );
                break;
            case 'accounting':
                actions.push(
                    { icon: <AttachMoney />, label: 'GST Summary', query: 'Show GST liability this month' },
                    { icon: <Receipt />, label: 'Outstanding', query: 'Accounts receivable summary' },
                    { icon: <Analytics />, label: 'P&L', query: 'Profit and loss summary' },
                );
                break;
            default:
                actions.push(
                    { icon: <TrendingUp />, label: 'Business Overview', query: 'Give me a business overview' },
                    { icon: <Warning />, label: 'Alerts', query: 'Show important alerts' },
                    { icon: <Analytics />, label: 'Insights', query: 'What insights do you have?' },
                );
        }

        return actions;
    };

    // Get suggestion icon
    const getSuggestionIcon = (type: string) => {
        switch (type) {
            case 'warning': return <Warning color="error" />;
            case 'insight': return <Lightbulb color="info" />;
            case 'action': return <AutoAwesome color="primary" />;
            default: return <Info color="action" />;
        }
    };

    // Get warning count for badge
    const warningCount = suggestions.filter(s => s.type === 'warning').length;

    return (
        <>
            {/* Floating Action Button */}
            <Tooltip title="AI Assistant (Ctrl+K)">
                <Fab
                    color="primary"
                    size="medium"
                    onClick={() => setOpen(true)}
                    sx={{
                        position: 'fixed',
                        bottom: 24,
                        right: 24,
                        zIndex: 1000,
                    }}
                >
                    <Badge badgeContent={warningCount} color="error">
                        <SmartToy />
                    </Badge>
                </Fab>
            </Tooltip>

            {/* Assistant Drawer */}
            <Drawer
                anchor="right"
                open={open}
                onClose={() => setOpen(false)}
                PaperProps={{
                    sx: {
                        width: { xs: '100%', sm: 420 },
                        maxWidth: '100%',
                    },
                }}
            >
                <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                    {/* Header */}
                    <Box sx={{ p: 2, bgcolor: 'primary.main', color: 'white' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Avatar sx={{ bgcolor: 'white', color: 'primary.main' }}>
                                    <SmartToy />
                                </Avatar>
                                <Box>
                                    <Typography variant="h6">AI Assistant</Typography>
                                    <Typography variant="caption" sx={{ opacity: 0.8 }}>
                                        {module.charAt(0).toUpperCase() + module.slice(1)} Module
                                    </Typography>
                                </Box>
                            </Box>
                            <IconButton onClick={() => setOpen(false)} sx={{ color: 'white' }}>
                                <Close />
                            </IconButton>
                        </Box>
                    </Box>

                    {/* Quick Actions */}
                    <Box sx={{ p: 1, bgcolor: 'grey.50', borderBottom: 1, borderColor: 'divider' }}>
                        <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 0.5 }}>
                            {getQuickActions().map((action, index) => (
                                <Chip
                                    key={index}
                                    icon={action.icon as React.ReactElement}
                                    label={action.label}
                                    size="small"
                                    onClick={() => setQuery(action.query)}
                                    clickable
                                />
                            ))}
                        </Box>
                    </Box>

                    {/* Content Area */}
                    <Box sx={{ flex: 1, overflow: 'auto', p: 2 }}>
                        {/* Suggestions Section */}
                        {suggestions.length > 0 && messages.length === 0 && (
                            <Box sx={{ mb: 2 }}>
                                <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                                    Suggestions for You
                                </Typography>
                                {loading ? (
                                    <LinearProgress sx={{ my: 2 }} />
                                ) : (
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                        {suggestions.slice(0, 4).map((suggestion) => (
                                            <Card
                                                key={suggestion.id}
                                                variant="outlined"
                                                sx={{
                                                    cursor: suggestion.actionable ? 'pointer' : 'default',
                                                    '&:hover': suggestion.actionable ? { bgcolor: 'action.hover' } : {},
                                                    borderLeft: 3,
                                                    borderColor: suggestion.type === 'warning' ? 'error.main' :
                                                        suggestion.type === 'insight' ? 'info.main' : 'primary.main',
                                                }}
                                                onClick={() => suggestion.actionable && handleSuggestionClick(suggestion)}
                                            >
                                                <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
                                                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                                                        {getSuggestionIcon(suggestion.type)}
                                                        <Box>
                                                            <Typography variant="subtitle2">
                                                                {suggestion.title}
                                                            </Typography>
                                                            <Typography variant="body2" color="text.secondary">
                                                                {suggestion.description}
                                                            </Typography>
                                                        </Box>
                                                    </Box>
                                                </CardContent>
                                            </Card>
                                        ))}
                                    </Box>
                                )}
                            </Box>
                        )}

                        {/* Chat Messages */}
                        {messages.length > 0 && (
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                {messages.map((message) => (
                                    <Box
                                        key={message.id}
                                        sx={{
                                            display: 'flex',
                                            justifyContent: message.role === 'user' ? 'flex-end' : 'flex-start',
                                        }}
                                    >
                                        <Paper
                                            sx={{
                                                p: 1.5,
                                                maxWidth: '85%',
                                                bgcolor: message.role === 'user' ? 'primary.main' : 'grey.100',
                                                color: message.role === 'user' ? 'white' : 'text.primary',
                                                borderRadius: 2,
                                            }}
                                        >
                                            <Typography variant="body2">
                                                {message.content}
                                            </Typography>
                                            {message.actions && message.actions.length > 0 && (
                                                <Box sx={{ mt: 1, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                                    {message.actions.map((action, idx) => (
                                                        <Button
                                                            key={idx}
                                                            size="small"
                                                            variant="outlined"
                                                            onClick={() => onAction?.(action.action)}
                                                            sx={{
                                                                color: message.role === 'user' ? 'white' : 'primary.main',
                                                                borderColor: message.role === 'user' ? 'white' : 'primary.main',
                                                            }}
                                                        >
                                                            {action.label}
                                                        </Button>
                                                    ))}
                                                </Box>
                                            )}
                                        </Paper>
                                    </Box>
                                ))}
                                <div ref={chatEndRef} />
                            </Box>
                        )}

                        {/* Empty State */}
                        {messages.length === 0 && suggestions.length === 0 && !loading && (
                            <Box sx={{ textAlign: 'center', py: 4 }}>
                                <SmartToy sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                                <Typography variant="h6" color="text.secondary" gutterBottom>
                                    How can I help you today?
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                    Ask me anything about your {module} data, or use the quick actions above.
                                </Typography>
                            </Box>
                        )}
                    </Box>

                    {/* Keyboard Shortcuts Section */}
                    <Collapse in={showShortcuts}>
                        <Box sx={{ p: 2, bgcolor: 'grey.50', borderTop: 1, borderColor: 'divider' }}>
                            <Typography variant="subtitle2" gutterBottom>
                                Keyboard Shortcuts
                            </Typography>
                            <List dense disablePadding>
                                <ListItem disablePadding>
                                    <ListItemText
                                        primary={<Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                            <span>Open/Close Assistant</span>
                                            <Chip label="Ctrl+K" size="small" />
                                        </Box>}
                                    />
                                </ListItem>
                                <ListItem disablePadding>
                                    <ListItemText
                                        primary={<Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                            <span>Close</span>
                                            <Chip label="Esc" size="small" />
                                        </Box>}
                                    />
                                </ListItem>
                            </List>
                        </Box>
                    </Collapse>

                    {/* Input Section */}
                    <Box sx={{ p: 2, borderTop: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
                        <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
                            <IconButton
                                size="small"
                                onClick={() => setShowShortcuts(prev => !prev)}
                                color={showShortcuts ? 'primary' : 'default'}
                            >
                                <Keyboard fontSize="small" />
                            </IconButton>
                            <IconButton
                                size="small"
                                onClick={() => setShowHistory(prev => !prev)}
                                color={showHistory ? 'primary' : 'default'}
                            >
                                <History fontSize="small" />
                            </IconButton>
                            <IconButton size="small" onClick={fetchSuggestions}>
                                <Refresh fontSize="small" />
                            </IconButton>
                            <Box sx={{ flex: 1 }} />
                            <IconButton
                                size="small"
                                onClick={toggleVoice}
                                color={voiceActive ? 'primary' : 'default'}
                            >
                                {voiceActive ? <Mic /> : <MicOff />}
                            </IconButton>
                        </Box>

                        <TextField
                            fullWidth
                            size="small"
                            placeholder="Ask anything..."
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            onKeyPress={(e) => e.key === 'Enter' && handleSubmit()}
                            inputRef={inputRef}
                            disabled={loading}
                            InputProps={{
                                endAdornment: (
                                    <InputAdornment position="end">
                                        <IconButton
                                            onClick={handleSubmit}
                                            disabled={loading || !query.trim()}
                                            color="primary"
                                        >
                                            <Send />
                                        </IconButton>
                                    </InputAdornment>
                                ),
                            }}
                        />
                    </Box>
                </Box>
            </Drawer>
        </>
    );
}

export default ERPAIAssistant;
