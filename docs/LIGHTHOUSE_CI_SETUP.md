# Lighthouse CI Setup

This document describes the Lighthouse CI configuration for automated accessibility and performance testing.

## Overview

Lighthouse CI runs automated audits on every pull request to ensure:
- **Accessibility score ≥ 95%** (WCAG compliance)
- **Performance score ≥ 90%** (optimal user experience)
- **Best Practices score ≥ 95%** (code quality)

## Configuration

### GitHub Actions Workflow

The Lighthouse CI workflow is defined in `.github/workflows/lighthouse-ci.yml` and runs on:
- Pull requests to `main` or `develop` branches
- Direct pushes to `main` or `develop` branches

### Lighthouse Configuration

The configuration is defined in `lighthouserc.json`:

```json
{
  "ci": {
    "collect": {
      "url": [
        "http://localhost:3000",
        "http://localhost:3000/dashboard",
        "http://localhost:3000/inventory/products",
        "http://localhost:3000/sales/orders",
        "http://localhost:3000/finance/invoices"
      ],
      "numberOfRuns": 3
    },
    "assert": {
      "assertions": {
        "categories:accessibility": ["error", {"minScore": 0.95}],
        "categories:performance": ["error", {"minScore": 0.90}],
        "categories:best-practices": ["error", {"minScore": 0.95}]
      }
    }
  }
}
```

## Score Thresholds

| Category | Threshold | Severity |
|----------|-----------|----------|
| Accessibility | 95% | Error |
| Performance | 90% | Error |
| Best Practices | 95% | Error |
| SEO | 90% | Warning |

## Critical Accessibility Checks

The following accessibility audits are enforced as errors:

- `aria-allowed-attr` - ARIA attributes must be valid
- `aria-hidden-focus` - No focusable elements in aria-hidden containers
- `aria-required-attr` - Required ARIA attributes must be present
- `aria-valid-attr` - ARIA attributes must be valid
- `aria-valid-attr-value` - ARIA attribute values must be valid
- `button-name` - Buttons must have accessible names
- `duplicate-id-aria` - ARIA IDs must be unique
- `html-has-lang` - HTML must have lang attribute
- `image-alt` - Images must have alt text
- `label` - Form elements must have labels
- `link-name` - Links must have accessible names
- `meta-viewport` - Viewport must support zoom

## Running Locally

### Prerequisites

Install Lighthouse CI dependencies:

```bash
npm install --save-dev lighthouse chrome-launcher
```

### Run Lighthouse Audits

```bash
# Start your development server
npm run dev

# In another terminal, run Lighthouse
node scripts/run-lighthouse.js
```

The script will:
1. Audit all configured URLs
2. Display scores and threshold violations
3. Save detailed results to `.lighthouse-results/`

### Example Output

```
=== Lighthouse Audit Results ===

URL: http://localhost:3000
-------------------
Accessibility: 98.5%
Performance: 92.3%
Best Practices: 96.0%

✅ All thresholds passed!

================================
✅ All URLs passed all thresholds!
```

## Interpreting Results

### Accessibility Failures

If accessibility score is below 95%:

1. Check the detailed report for specific violations
2. Common issues:
   - Missing alt text on images
   - Buttons without accessible names
   - Focusable elements in aria-hidden containers
   - Missing form labels
   - Invalid ARIA attributes

3. Fix violations using:
   - `lib/utils/accessibility/aria-validator.ts`
   - `lib/utils/accessibility/focusable-detector.ts`
   - Accessible component wrappers in `components/common/`

### Performance Failures

If performance score is below 90%:

1. Check for:
   - Layout-triggering animations (use transforms instead)
   - Large bundle sizes (code splitting needed)
   - Unoptimized images (use Next.js Image component)
   - Missing will-change hints

2. Use performance tools:
   - `lib/utils/animation/performance-optimizer.ts`
   - `lib/utils/animation/animation-converter.ts`

### Best Practices Failures

If best practices score is below 95%:

1. Check for:
   - Console errors or warnings
   - Deprecated APIs
   - Security vulnerabilities
   - Missing CSP headers

## CI/CD Integration

### Pull Request Checks

When you create a pull request:

1. Lighthouse CI runs automatically
2. Results are posted as a comment on the PR
3. If any threshold fails, the check fails
4. You must fix issues before merging

### Viewing Results

- **GitHub Actions**: View detailed logs in the Actions tab
- **PR Comments**: Summary scores are posted automatically
- **Artifacts**: Download full HTML reports from Actions artifacts

## Troubleshooting

### Build Failures

If Lighthouse CI fails to build:

```bash
# Check build locally
npm run build

# Fix any build errors before running Lighthouse
```

### Server Timeout

If the server doesn't start in time:

- Increase `startServerReadyTimeout` in `lighthouserc.json`
- Check that `startServerReadyPattern` matches your server output

### Inconsistent Scores

If scores vary between runs:

- Lighthouse runs 3 times and averages results
- Ensure no background processes are affecting performance
- Check for flaky tests or race conditions

## Best Practices

### For Developers

1. **Run Lighthouse locally** before pushing
2. **Fix accessibility issues** immediately
3. **Use transform-based animations** for performance
4. **Add proper ARIA labels** to interactive elements
5. **Test with keyboard navigation**

### For Reviewers

1. Check Lighthouse CI results on every PR
2. Don't merge if thresholds fail
3. Verify accessibility fixes manually
4. Test on real devices when possible

## Resources

- [Lighthouse Documentation](https://developers.google.com/web/tools/lighthouse)
- [WCAG 2.1 Guidelines](https://www.w3.org/WAI/WCAG21/quickref/)
- [Web Vitals](https://web.dev/vitals/)
- [Accessibility Testing Guide](./accessibility-checklist.md)

## Maintenance

### Updating Thresholds

To change score thresholds, edit `lighthouserc.json`:

```json
{
  "ci": {
    "assert": {
      "assertions": {
        "categories:accessibility": ["error", {"minScore": 0.98}]
      }
    }
  }
}
```

### Adding URLs

To audit additional pages, add them to the `url` array in `lighthouserc.json`:

```json
{
  "ci": {
    "collect": {
      "url": [
        "http://localhost:3000",
        "http://localhost:3000/new-page"
      ]
    }
  }
}
```

### Disabling Specific Audits

To disable a specific audit:

```json
{
  "ci": {
    "assert": {
      "assertions": {
        "aria-hidden-focus": "off"
      }
    }
  }
}
```

**Note**: Only disable audits if absolutely necessary and document the reason.

## Support

For issues with Lighthouse CI:

1. Check the [Lighthouse CI documentation](https://github.com/GoogleChrome/lighthouse-ci)
2. Review GitHub Actions logs
3. Run locally to reproduce issues
4. Contact the development team

---

Last updated: 2025-11-10
