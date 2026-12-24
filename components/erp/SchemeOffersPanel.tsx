'use client';
/**
 * Offers on the bill being made: what applies (free goods, discounts), what the
 * customer would get by buying a little more, and offers the seller turned off for
 * this bill. Shared by both invoice screens and the POS.
 */
import { Alert, Box, Button, Chip, Typography } from '@mui/material';
import { LocalOffer } from '@mui/icons-material';
import { nearMessage, type SchemeDef, type SchemeResult } from '@/lib/services/schemes/evaluate';

const money = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function SchemeOffersPanel({
  result,
  declined,
  onToggle,
  productName,
  dense = false,
}: {
  result: SchemeResult;
  declined: SchemeDef[];
  onToggle: (schemeId: string) => void;
  productName: (productId: string) => string;
  dense?: boolean;
}) {
  const { applied, near, capped } = result;
  if (applied.length === 0 && near.length === 0 && capped.length === 0 && declined.length === 0) return null;
  return (
    <Box sx={{ border: '1px dashed', borderColor: 'success.main', borderRadius: 1, p: dense ? 1 : 1.5, my: dense ? 1 : 2 }}>
      <Typography variant="subtitle2" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
        <LocalOffer fontSize="small" color="success" /> Offers
      </Typography>
      {applied.map((a) => (
        <Box key={a.scheme.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', py: 0.25 }}>
          <Chip size="small" color="success" label={a.scheme.name} />
          <Typography variant="body2">
            {a.discountPercent != null
              ? `${a.discountPercent}% off ${a.lineKeys.length} line${a.lineKeys.length === 1 ? '' : 's'} (saves ${money(a.benefit)})`
              : `Free: ${a.rewards.map((r) => `${r.quantity} × ${productName(r.product_id)}`).join(', ')} (worth ${money(a.benefit)})`}
          </Typography>
          <Button size="small" onClick={() => onToggle(a.scheme.id)}>Don&apos;t apply</Button>
        </Box>
      ))}
      {declined.map((s) => (
        <Box key={s.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.25 }}>
          <Chip size="small" variant="outlined" label={s.name} />
          <Typography variant="body2" color="text.secondary">Turned off for this bill</Typography>
          <Button size="small" onClick={() => onToggle(s.id)}>Apply</Button>
        </Box>
      ))}
      {near.map((n) => (
        <Typography key={n.scheme.id} variant="body2" color="text.secondary" sx={{ py: 0.25 }}>
          {nearMessage(n, productName)}
        </Typography>
      ))}
      {capped.map((s) => (
        <Alert key={s.id} severity="info" sx={{ py: 0, mt: 0.5 }}>
          {s.name}: its limit of {s.max_redemptions} bill{s.max_redemptions === 1 ? '' : 's'} has been used.
        </Alert>
      ))}
      {applied.some((a) => a.rewards.length > 0) && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          Free items are added to the bill at ₹0 and leave stock when you save.
        </Typography>
      )}
    </Box>
  );
}
