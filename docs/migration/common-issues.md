# Common Migration Issues & Solutions

This guide covers the most common issues encountered during migration and their solutions.

## Table of Contents

1. [Data Export Issues](#data-export-issues)
2. [Upload & Validation Issues](#upload--validation-issues)
3. [Mapping Issues](#mapping-issues)
4. [Reconciliation Issues](#reconciliation-issues)
5. [Performance Issues](#performance-issues)
6. [Post-Migration Issues](#post-migration-issues)

---

## Data Export Issues

### Issue 1: Tally XML Export Fails

**Symptoms**:
- Export button grayed out
- Error message during export
- Incomplete XML file

**Solutions**:

1. **Check Tally Version**:
   - Ensure you're using Tally ERP 9 Release 6.0 or later
   - Update Tally to latest version

2. **Check Data Integrity**:
   - Run **Alt + F2** (Date Change) and check for errors
   - Fix any data integrity issues in Tally
   - Reindex company data

3. **Export in Smaller Batches**:
   - Export masters separately from vouchers
   - Export vouchers by date range (e.g., one year at a time)
   - Combine files later

4. **Check Disk Space**:
   - Ensure sufficient disk space for export
   - XML files can be large (100MB+)

### Issue 2: Odoo Export Incomplete

**Symptoms**:
- Not all records exported
- Missing fields in CSV
- Export times out

**Solutions**:

1. **Increase Export Limit**:
   - Go to Settings > Technical > Parameters
   - Increase `web.export_limit` parameter
   - Default is 10,000 records

2. **Export in Batches**:
   - Use filters to export in smaller batches
   - Export by date range or category
   - Combine CSV files later

3. **Select Fewer Fields**:
   - Export only essential fields
   - Reduce file size and processing time

### Issue 3: QuickBooks Export Format Issues

**Symptoms**:
- CSV format not recognized
- Special characters causing issues
- Date format problems

**Solutions**:

1. **Check CSV Format**:
   - Open CSV in text editor
   - Ensure UTF-8 encoding
   - Check for proper delimiters (comma)

2. **Fix Special Characters**:
   - Remove or replace special characters
   - Use Find & Replace in Excel
   - Save as CSV UTF-8

3. **Standardize Dates**:
   - Convert all dates to DD/MM/YYYY format
   - Use Excel formula: `=TEXT(A1,"DD/MM/YYYY")`

---

## Upload & Validation Issues

### Issue 4: File Upload Fails

**Symptoms**:
- Upload progress stuck
- "File too large" error
- Upload times out

**Solutions**:

1. **Check File Size**:
   - Maximum file size: 50MB
   - Split large files into smaller batches
   - Compress files if possible

2. **Check Internet Connection**:
   - Ensure stable internet connection
   - Try uploading from different network
   - Use wired connection instead of WiFi

3. **Try Different Browser**:
   - Use Chrome or Firefox (recommended)
   - Clear browser cache
   - Disable browser extensions

4. **Upload During Off-Peak Hours**:
   - Upload during night or early morning
   - Avoid peak business hours

### Issue 5: GSTIN Validation Fails

**Symptoms**:
- "Invalid GSTIN format" error
- GSTIN not recognized
- Validation fails for valid GSTIN

**Solutions**:

1. **Check GSTIN Format**:
   - Must be exactly 15 characters
   - Format: 99AAAAA9999A9Z9
   - Example: 27AAAAA0000A1Z5

2. **Remove Spaces and Special Characters**:
   - Remove any spaces
   - Remove hyphens or other characters
   - Use only alphanumeric characters

3. **Verify GSTIN**:
   - Check on GST portal: https://www.gst.gov.in/
   - Ensure GSTIN is active
   - Verify spelling of legal name

4. **Handle Missing GSTIN**:
   - For B2C customers, GSTIN is optional
   - Mark customer type as B2C
   - Leave GSTIN field empty

### Issue 6: Trial Balance Mismatch

**Symptoms**:
- "Trial balance does not match" error
- Debits ≠ Credits
- Cannot proceed with import

**Solutions**:

1. **Verify Source System**:
   - Check trial balance in source system
   - Ensure debits = credits there first
   - Fix any imbalances in source

2. **Check Opening Balances**:
   - Verify all opening balances entered
   - Ensure correct debit/credit classification
   - Check for missing accounts

3. **Review Rounding Differences**:
   - Check for rounding errors
   - Ensure consistent decimal places
   - Round to 2 decimal places

4. **Exclude Suspense Accounts**:
   - Temporarily exclude suspense accounts
   - Import main accounts first
   - Add suspense accounts later

### Issue 7: Duplicate Records Detected

**Symptoms**:
- "Duplicate product code" error
- "Duplicate customer" warning
- Multiple records with same identifier

**Solutions**:

1. **Merge Duplicates in Source**:
   - Identify duplicates in source system
   - Merge before export
   - Ensure unique identifiers

2. **Use System Merge Feature**:
   - System can auto-merge similar records
   - Review merge suggestions
   - Approve or reject each merge

3. **Modify Identifiers**:
   - Add suffix to make unique (e.g., CUST001-A, CUST001-B)
   - Merge manually after import
   - Update references

4. **Skip Duplicates**:
   - Choose to skip duplicate records
   - Import only first occurrence
   - Review skipped records later

---

## Mapping Issues

### Issue 8: Fields Not Mapping Correctly

**Symptoms**:
- Data appears in wrong fields
- Fields left empty
- Incorrect data transformation

**Solutions**:

1. **Review Field Mapping**:
   - Check each mapped field
   - Preview sample data
   - Verify transformation rules

2. **Use Correct Data Types**:
   - Ensure numeric fields contain numbers
   - Ensure date fields contain dates
   - Ensure text fields contain text

3. **Handle Multi-Value Fields**:
   - Split concatenated fields (e.g., "City, State" → City and State)
   - Use transformation rules
   - Preview results

4. **Set Default Values**:
   - For missing optional fields
   - Use system defaults
   - Or specify custom defaults

### Issue 9: Address Mapping Issues

**Symptoms**:
- Address fields mixed up
- City/State/PIN in wrong fields
- Incomplete addresses

**Solutions**:

1. **Standardize Address Format**:
   - Use separate fields for Street, City, State, PIN
   - Don't combine into single field
   - Follow template format

2. **Parse Combined Addresses**:
   - Use system's address parser
   - Manually split if needed
   - Verify parsed results

3. **Validate PIN Codes**:
   - Ensure 6-digit PIN codes
   - System validates against Indian PIN database
   - Fix invalid PINs

4. **Match State Names**:
   - Use full state names (e.g., "Maharashtra" not "MH")
   - System auto-corrects common abbreviations
   - Review state mapping

---

## Reconciliation Issues

### Issue 10: Stock Valuation Mismatch

**Symptoms**:
- Stock value doesn't match source
- Product-wise stock differences
- Warehouse-wise stock differences

**Solutions**:

1. **Check Opening Stock**:
   - Verify opening stock quantities
   - Verify opening stock rates
   - Ensure all products included

2. **Review Stock Movements**:
   - Check if all transactions imported
   - Verify stock in/out quantities
   - Check for missing adjustments

3. **Verify Valuation Method**:
   - Ensure same method as source (FIFO/Weighted Average)
   - Recalculate if method different
   - Document any differences

4. **Check Batch/Serial Numbers**:
   - Ensure batch-wise stock matches
   - Verify serial numbers
   - Check expiry dates

### Issue 11: Customer Balance Mismatch

**Symptoms**:
- Customer balances don't match
- Total receivables different
- Individual customer differences

**Solutions**:

1. **Verify Opening Balances**:
   - Check opening balance amounts
   - Ensure correct debit/credit
   - Verify balance date

2. **Check Invoice Import**:
   - Ensure all invoices imported
   - Verify invoice amounts
   - Check for missing invoices

3. **Review Payment Allocation**:
   - Check payment receipts
   - Verify allocation to invoices
   - Check for unapplied payments

4. **Handle Advance Payments**:
   - Ensure advances imported
   - Verify advance allocation
   - Check for unallocated advances

### Issue 12: GST Reports Don't Match

**Symptoms**:
- GSTR-1 figures different
- Tax liability mismatch
- ITC claim different

**Solutions**:

1. **Verify Tax Classification**:
   - Check B2B vs B2C classification
   - Verify interstate vs intrastate
   - Check export classification

2. **Review Tax Rates**:
   - Ensure correct GST rates applied
   - Check HSN code mapping
   - Verify tax calculations

3. **Check Invoice Dates**:
   - Ensure correct financial year
   - Verify invoice dates
   - Check for date format issues

4. **Reconcile with GSTR-2A**:
   - Match purchase invoices
   - Identify missing invoices
   - Check for rate differences

---

## Performance Issues

### Issue 13: Slow Upload Speed

**Symptoms**:
- Upload takes very long
- Progress bar stuck
- Timeout errors

**Solutions**:

1. **Optimize File Size**:
   - Remove unnecessary columns
   - Compress files
   - Split into smaller batches

2. **Improve Internet Speed**:
   - Use wired connection
   - Close other applications
   - Upload during off-peak hours

3. **Use Bulk Import**:
   - Use bulk import API for large files
   - Contact support for assistance
   - Schedule overnight import

### Issue 14: Validation Takes Too Long

**Symptoms**:
- Validation stuck at "Processing"
- Takes hours to validate
- System appears frozen

**Solutions**:

1. **Reduce Record Count**:
   - Import in smaller batches
   - Validate incrementally
   - Combine after validation

2. **Simplify Validation Rules**:
   - Skip optional validations
   - Validate critical fields only
   - Run full validation later

3. **Check System Status**:
   - Verify system not under maintenance
   - Check for known issues
   - Contact support if persistent

---

## Post-Migration Issues

### Issue 15: Users Can't Log In

**Symptoms**:
- Login fails
- "Invalid credentials" error
- Account locked

**Solutions**:

1. **Reset Password**:
   - Use "Forgot Password" link
   - Check email for reset link
   - Create new password

2. **Check User Status**:
   - Ensure user account activated
   - Verify email address confirmed
   - Check account not suspended

3. **Verify Permissions**:
   - Ensure user has correct role
   - Check module access
   - Verify company access

4. **Clear Browser Cache**:
   - Clear cookies and cache
   - Try incognito mode
   - Try different browser

### Issue 16: Reports Show Wrong Data

**Symptoms**:
- Report figures incorrect
- Missing transactions
- Calculation errors

**Solutions**:

1. **Check Date Range**:
   - Verify report date range
   - Ensure correct financial year
   - Check for date filter issues

2. **Verify Data Filters**:
   - Check applied filters
   - Ensure correct company selected
   - Verify warehouse/location filters

3. **Refresh Report**:
   - Click refresh button
   - Clear report cache
   - Regenerate report

4. **Check Data Integrity**:
   - Run data integrity check
   - Verify transactions posted
   - Check for missing data

### Issue 17: Integrations Not Working

**Symptoms**:
- Payment gateway not connecting
- Email not sending
- API calls failing

**Solutions**:

1. **Verify Configuration**:
   - Check API credentials
   - Verify endpoint URLs
   - Test connection

2. **Check Permissions**:
   - Ensure API access enabled
   - Verify IP whitelist
   - Check firewall settings

3. **Review Logs**:
   - Check error logs
   - Identify specific errors
   - Contact support with logs

4. **Test Manually**:
   - Test integration manually
   - Verify credentials work
   - Check for service outages

---

## Getting Help

### Self-Service Resources

1. **Knowledge Base**: Search for solutions
2. **Video Tutorials**: Watch step-by-step guides
3. **Community Forum**: Ask questions, get answers
4. **Documentation**: Read detailed guides

### Contact Support

**Email**: migration-support@example.com
- Include: Error message, screenshots, steps to reproduce
- Response time: Within 4 hours

**Phone**: +91-XXXX-XXXXXX
- Available: Mon-Sat, 9 AM - 6 PM IST
- For urgent issues

**Chat**: Available in Migration Portal
- Real-time assistance
- Screen sharing available

**Emergency**: +91-XXXX-XXXXXX
- Available: 24/7 during cutover
- For critical issues only

---

## Prevention Tips

1. **Clean Data Before Export**: Saves time and reduces errors
2. **Test with Sample Data**: Import small batch first
3. **Validate Incrementally**: Don't wait until end
4. **Keep Backups**: Always have source system backup
5. **Document Issues**: Track problems and solutions
6. **Plan for Contingencies**: Have rollback plan ready
7. **Communicate**: Keep stakeholders informed
8. **Seek Help Early**: Don't wait until crisis

---

**Last Updated**: January 2024  
**Version**: 1.0
