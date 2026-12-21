/**
 * Locale Formatting Example Page
 *
 * Demonstrates locale-specific formatting capabilities.
 *
 * This page lives outside the `[locale]` route segment, so it has no ambient
 * next-intl context. `useLocaleFormatting()` calls `useLocale()`, which threw
 * during prerendering and failed the whole production build. The page now
 * supplies its own provider using the default locale and its messages.
 */

import { NextIntlClientProvider } from 'next-intl';
import LocaleFormattingExample from '@/components/examples/LocaleFormattingExample';
import { defaultLocale } from '@/i18n';

export const metadata = {
  title: 'Locale Formatting Examples',
  description: 'Demonstration of locale-specific formatting for numbers, dates, currency, and addresses',
};

export default async function LocaleFormattingPage() {
  const messages = (await import(`../../../messages/${defaultLocale}.json`)).default;

  return (
    <NextIntlClientProvider locale={defaultLocale} messages={messages}>
      <LocaleFormattingExample />
    </NextIntlClientProvider>
  );
}
