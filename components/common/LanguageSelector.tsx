'use client';

import React, { useTransition } from 'react';
import {
  FormControl,
  Select,
  MenuItem,
  SelectChangeEvent,
  Box,
  Typography,
} from '@mui/material';
import { useLocale } from 'next-intl';
import { useRouter, usePathname } from 'next/navigation';
import { locales, localeLabels, type Locale } from '@/i18n';
import LanguageIcon from '@mui/icons-material/Language';

export default function LanguageSelector() {
  const locale = useLocale() as Locale;
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const handleChange = (event: SelectChangeEvent<string>) => {
    const newLocale = event.target.value as Locale;

    startTransition(() => {
      // Remove the current locale from the pathname if it exists
      const pathnameWithoutLocale = pathname.replace(`/${locale}`, '');
      
      // Navigate to the new locale
      if (newLocale === 'en') {
        // For default locale, don't add prefix
        router.push(pathnameWithoutLocale || '/');
      } else {
        router.push(`/${newLocale}${pathnameWithoutLocale || ''}`);
      }
    });
  };

  return (
    <FormControl size="small" sx={{ minWidth: 150 }}>
      <Select
        value={locale}
        onChange={handleChange}
        disabled={isPending}
        startAdornment={
          <Box sx={{ display: 'flex', alignItems: 'center', mr: 1 }}>
            <LanguageIcon fontSize="small" />
          </Box>
        }
        sx={{
          '& .MuiSelect-select': {
            display: 'flex',
            alignItems: 'center',
          },
        }}
      >
        {locales.map((loc) => (
          <MenuItem key={loc} value={loc}>
            <Typography variant="body2">{localeLabels[loc]}</Typography>
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}
