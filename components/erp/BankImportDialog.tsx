'use client';
/**
 * Import a bank statement (CSV or .xlsx): pick the file, confirm the columns, see every
 * row that cannot be read and every place the running balance does not follow, check
 * the opening and closing balance, import.
 */
import { useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, InputAdornment, MenuItem, Table, TableBody,
  TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { toast } from 'react-hot-toast';
import {
  buildRows, fileHash, findHeaderRow, guessColumns, guessDateOrder, parseCsv, readXlsx, type ColumnMap, type DateOrder, type Table as Sheet,
} from '@/lib/services/bank/statement-parser';
import { importStatement, newRequestId } from '@/lib/repositories/bank';

const FIELDS: [keyof ColumnMap, string][] = [
  ['date', 'Date'], ['description', 'Narration'], ['reference', 'Reference / cheque no.'], ['debit', 'Money out (withdrawal)'],
  ['credit', 'Money in (deposit)'], ['amount', 'Single amount column'], ['drCr', 'Dr / Cr column'], ['balance', 'Balance'],
];
const money = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function BankImportDialog({ open, sellerId, accountId, accountName, onClose, onImported }: {
  open: boolean; sellerId: string; accountId: string; accountName: string; onClose: () => void; onImported: (statementId: string) => void;
}) {
  const [fileName, setFileName] = useState('');
  const [hash, setHash] = useState('');
  const [table, setTable] = useState<Sheet>([]);
  const [header, setHeader] = useState(0);
  const [map, setMap] = useState<ColumnMap | null>(null);
  const [order, setOrder] = useState<DateOrder>('dmy');
  const [opening, setOpening] = useState('');
  const [closing, setClosing] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = useRef(newRequestId('import_bank_statement'));

  const reset = () => {
    setFileName(''); setHash(''); setTable([]); setHeader(0); setMap(null); setOpening(''); setClosing(''); setError(null);
    key.current = newRequestId('import_bank_statement');
  };

  const pick = async (file: File) => {
    reset();
    try {
      let t: Sheet;
      let fingerprintText: string;
      if (/\.xlsx$/i.test(file.name)) {
        const buf = await file.arrayBuffer();
        t = await readXlsx(buf);
        fingerprintText = t.map((r) => r.join('\u0001')).join('\n');
      } else if (/\.(csv|txt)$/i.test(file.name)) {
        fingerprintText = await file.text();
        t = parseCsv(fingerprintText);
      } else {
        throw new Error('Choose a .csv or .xlsx file. For an old .xls file, open it and save it as .xlsx or CSV.');
      }
      if (t.length < 2) throw new Error('The file has no rows');
      const h = findHeaderRow(t);
      const m = guessColumns(t[h]);
      const o = guessDateOrder(t.slice(h + 1).map((r) => (m.date != null ? r[m.date] : '')));
      setFileName(file.name);
      setHash(await fileHash(fingerprintText));
      setTable(t);
      setHeader(h);
      setMap(m);
      setOrder(o);
      const res = buildRows(t, h, m, o);
      setOpening(res.opening != null ? String(res.opening) : '');
      setClosing(res.closing != null ? String(res.closing) : '');
    } catch (e: any) {
      setError(e.message);
    }
  };

  const result = useMemo(() => (map && table.length ? buildRows(table, header, map, order) : null), [table, header, map, order]);
  const headerCells = table[header] || [];
  const movements = result ? result.rows.reduce((s, r) => s + r.amount, 0) : 0;
  const expected = opening !== '' ? Math.round((Number(opening) + movements) * 100) / 100 : null;
  const diff = expected != null && closing !== '' ? Math.round((Number(closing) - expected) * 100) / 100 : null;

  const doImport = async () => {
    if (!result || result.rows.length === 0) return setError('No rows to import. Check the columns.');
    if (opening === '' || closing === '') return setError('Enter the opening and closing balance shown on the statement');
    setBusy(true);
    setError(null);
    try {
      const res = await importStatement(sellerId, accountId, {
        file_name: fileName, file_hash: hash, opening_balance: Number(opening), closing_balance: Number(closing),
      }, result.rows, key.current);
      toast.success(`${res.imported} rows imported${res.skipped_duplicates ? `, ${res.skipped_duplicates} already imported before were skipped` : ''}${res.possible_duplicates ? `, ${res.possible_duplicates} to review as possible duplicates` : ''}`);
      onImported(res.statement_id);
      reset();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !busy && (reset(), onClose())} maxWidth="lg" fullWidth>
      <DialogTitle>Import a statement into {accountName}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', mb: 2 }}>
          <Button variant="outlined" component="label">
            {fileName ? 'Choose another file' : 'Choose CSV or Excel (.xlsx) file'}
            <input hidden type="file" accept=".csv,.txt,.xlsx" onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = ''; }} />
          </Button>
          <Typography variant="body2" color="text.secondary">{fileName || 'Download the statement from your net banking as CSV or Excel.'}</Typography>
        </Box>

        {map && (
          <>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Columns</Typography>
            <Grid container spacing={1.5} sx={{ mb: 2 }}>
              <Grid item xs={6} md={3}>
                <TextField select fullWidth size="small" label="Header row" value={header} onChange={(e) => { const h = Number(e.target.value); setHeader(h); setMap(guessColumns(table[h])); }}>
                  {table.slice(0, 40).map((r, i) => <MenuItem key={i} value={i}>Row {i + 1}: {r.filter(Boolean).slice(0, 3).join(' | ').slice(0, 40)}</MenuItem>)}
                </TextField>
              </Grid>
              {FIELDS.map(([k, label]) => (
                <Grid item xs={6} md={3} key={k}>
                  <TextField select fullWidth size="small" label={label} value={map[k] ?? ''} onChange={(e) => setMap({ ...map, [k]: e.target.value === '' ? null : Number(e.target.value) })}>
                    <MenuItem value="">(none)</MenuItem>
                    {headerCells.map((h, i) => <MenuItem key={i} value={i}>{h || `Column ${i + 1}`}</MenuItem>)}
                  </TextField>
                </Grid>
              ))}
              <Grid item xs={6} md={3}>
                <TextField select fullWidth size="small" label="Dates are" value={order} onChange={(e) => setOrder(e.target.value as DateOrder)}>
                  <MenuItem value="dmy">Day / month / year</MenuItem>
                  <MenuItem value="mdy">Month / day / year</MenuItem>
                  <MenuItem value="ymd">Year-month-day</MenuItem>
                </TextField>
              </Grid>
            </Grid>

            {result && (
              <>
                <Grid container spacing={1.5} sx={{ mb: 2 }}>
                  <Grid item xs={6} md={3}>
                    <TextField fullWidth size="small" type="number" label="Opening balance" value={opening} onChange={(e) => setOpening(e.target.value)}
                      InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} helperText="As printed on the statement" />
                  </Grid>
                  <Grid item xs={6} md={3}>
                    <TextField fullWidth size="small" type="number" label="Closing balance" value={closing} onChange={(e) => setClosing(e.target.value)}
                      InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} helperText="As printed on the statement" />
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <Typography variant="body2">{result.rows.length} rows · in {money(result.rows.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0))} · out {money(-result.rows.filter((r) => r.amount < 0).reduce((s, r) => s + r.amount, 0))}</Typography>
                    {expected != null && <Typography variant="body2">Opening + movements = <b>{money(expected)}</b>{diff != null && diff !== 0 && <Typography component="span" color="error"> · differs from the closing by {money(diff)}</Typography>}</Typography>}
                  </Grid>
                </Grid>
                {result.rejected.length > 0 && (
                  <Alert severity="warning" sx={{ mb: 2 }}>
                    {result.rejected.length} row(s) cannot be read and will not be imported:
                    {result.rejected.slice(0, 8).map((r) => <div key={r.line_no}>Row {r.line_no}: {r.reason} ({r.raw.filter(Boolean).slice(0, 4).join(' | ').slice(0, 80)})</div>)}
                    {result.rejected.length > 8 && <div>…and {result.rejected.length - 8} more</div>}
                  </Alert>
                )}
                {result.balanceBreaks.length > 0 && (
                  <Alert severity="warning" sx={{ mb: 2 }}>
                    The running balance does not follow at row(s) {result.balanceBreaks.slice(0, 10).join(', ')}. A row may be missing or a column mapped wrongly.
                  </Alert>
                )}
                <Table size="small">
                  <TableHead><TableRow><TableCell>Row</TableCell><TableCell>Date</TableCell><TableCell>Narration</TableCell><TableCell>Reference</TableCell><TableCell align="right">In</TableCell><TableCell align="right">Out</TableCell><TableCell align="right">Balance</TableCell></TableRow></TableHead>
                  <TableBody>
                    {result.rows.slice(0, 12).map((r) => (
                      <TableRow key={r.line_no}>
                        <TableCell>{r.line_no}</TableCell><TableCell>{r.date}</TableCell><TableCell>{r.description}</TableCell><TableCell>{r.reference || '—'}</TableCell>
                        <TableCell align="right">{r.amount > 0 ? money(r.amount) : ''}</TableCell><TableCell align="right">{r.amount < 0 ? money(-r.amount) : ''}</TableCell>
                        <TableCell align="right">{r.balance != null ? money(r.balance) : ''}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {result.rows.length > 12 && <Typography variant="caption" color="text.secondary">…and {result.rows.length - 12} more rows</Typography>}
              </>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => { reset(); onClose(); }} disabled={busy}>Cancel</Button>
        <Button variant="contained" disabled={busy || !result || result.rows.length === 0} onClick={doImport}>{busy ? 'Importing…' : `Import ${result?.rows.length || ''} rows`}</Button>
      </DialogActions>
    </Dialog>
  );
}
