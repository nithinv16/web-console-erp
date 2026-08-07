'use client';

import React, { useState } from 'react';
import {
    Button,
    Menu,
    MenuItem,
    ListItemIcon,
    ListItemText,
    Typography,
    Box,
    Divider,
    IconButton,
    Tooltip,
    CircularProgress,
} from '@mui/material';
import {
    Language as LanguageIcon,
    Check as CheckIcon,
    Translate as TranslateIcon,
} from '@mui/icons-material';
import { useLanguage } from '@/contexts/LanguageContext';
import { Locale, localeFlags, localeNames, localeNamesEnglish } from '@/i18n.config';

interface LanguageSwitcherProps {
    variant?: 'button' | 'icon' | 'compact';
    showCurrentLanguage?: boolean;
    showFlags?: boolean;
}

export default function LanguageSwitcher({
    variant = 'button',
    showCurrentLanguage = true,
    showFlags = true,
}: LanguageSwitcherProps) {
    const { locale, setLocale, isLoading, availableLocales } = useLanguage();
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const open = Boolean(anchorEl);

    const handleClick = (event: React.MouseEvent<HTMLElement>) => {
        setAnchorEl(event.currentTarget);
    };

    const handleClose = () => {
        setAnchorEl(null);
    };

    const handleSelectLocale = (newLocale: Locale) => {
        setLocale(newLocale);
        handleClose();
    };

    // Get the display text for the current locale
    const currentLocaleName = localeNames[locale];
    const currentFlag = localeFlags[locale];

    const renderTrigger = () => {
        if (isLoading) {
            return (
                <IconButton disabled>
                    <CircularProgress size={20} />
                </IconButton>
            );
        }

        switch (variant) {
            case 'icon':
                return (
                    <Tooltip title="Change Language">
                        <IconButton
                            onClick={handleClick}
                            color="inherit"
                            aria-label="change language"
                            aria-controls={open ? 'language-menu' : undefined}
                            aria-haspopup="true"
                            aria-expanded={open ? 'true' : undefined}
                        >
                            <TranslateIcon />
                        </IconButton>
                    </Tooltip>
                );

            case 'compact':
                return (
                    <Button
                        onClick={handleClick}
                        size="small"
                        variant="text"
                        color="inherit"
                        startIcon={showFlags ? <span>{currentFlag}</span> : <LanguageIcon />}
                        sx={{ minWidth: 'auto', textTransform: 'none' }}
                    >
                        {locale.toUpperCase()}
                    </Button>
                );

            case 'button':
            default:
                return (
                    <Button
                        onClick={handleClick}
                        variant="outlined"
                        startIcon={showFlags ? <span style={{ fontSize: '1.2em' }}>{currentFlag}</span> : <LanguageIcon />}
                        endIcon={<TranslateIcon fontSize="small" />}
                        sx={{
                            textTransform: 'none',
                            borderRadius: 2,
                            px: 2,
                        }}
                    >
                        {showCurrentLanguage && (
                            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', ml: 0.5 }}>
                                <Typography variant="body2" fontWeight="medium">
                                    {currentLocaleName}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1 }}>
                                    {localeNamesEnglish[locale]}
                                </Typography>
                            </Box>
                        )}
                    </Button>
                );
        }
    };

    return (
        <>
            {renderTrigger()}

            <Menu
                id="language-menu"
                anchorEl={anchorEl}
                open={open}
                onClose={handleClose}
                anchorOrigin={{
                    vertical: 'bottom',
                    horizontal: 'right',
                }}
                transformOrigin={{
                    vertical: 'top',
                    horizontal: 'right',
                }}
                PaperProps={{
                    elevation: 3,
                    sx: {
                        minWidth: 200,
                        maxHeight: 400,
                        borderRadius: 2,
                        mt: 1,
                    },
                }}
            >
                <Box sx={{ px: 2, py: 1.5 }}>
                    <Typography variant="subtitle2" color="text.secondary" fontWeight="bold">
                        Select Language / भाषा चुनें
                    </Typography>
                </Box>
                <Divider />

                {(Object.keys(availableLocales) as Locale[]).map((loc) => {
                    const isSelected = loc === locale;
                    return (
                        <MenuItem
                            key={loc}
                            onClick={() => handleSelectLocale(loc)}
                            selected={isSelected}
                            sx={{
                                py: 1.5,
                                '&.Mui-selected': {
                                    backgroundColor: 'primary.50',
                                },
                            }}
                        >
                            {showFlags && (
                                <ListItemIcon sx={{ minWidth: 36, fontSize: '1.3em' }}>
                                    {localeFlags[loc]}
                                </ListItemIcon>
                            )}
                            <ListItemText
                                primary={
                                    <Typography variant="body1" fontWeight={isSelected ? 'bold' : 'normal'}>
                                        {localeNames[loc]}
                                    </Typography>
                                }
                                secondary={localeNamesEnglish[loc]}
                            />
                            {isSelected && (
                                <CheckIcon color="primary" fontSize="small" />
                            )}
                        </MenuItem>
                    );
                })}
            </Menu>
        </>
    );
}

// Compact inline language selector (for mobile/header)
export function LanguageSwitcherCompact() {
    return <LanguageSwitcher variant="compact" showFlags={true} />;
}

// Icon-only language selector
export function LanguageSwitcherIcon() {
    return <LanguageSwitcher variant="icon" />;
}
