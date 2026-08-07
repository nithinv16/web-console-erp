# Security Headers Testing Script (PowerShell)
# Tests that security headers are properly configured and deprecated headers are removed

param(
    [string]$TestUrl = "http://localhost:3000"
)

Write-Host "================================" -ForegroundColor Cyan
Write-Host "Security Headers Testing Script" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Testing URL: $TestUrl" -ForegroundColor Yellow
Write-Host ""

# Function to test header presence
function Test-HeaderPresence {
    param(
        [string]$HeaderName,
        [string]$Expected,
        [System.Net.Http.Headers.HttpResponseHeaders]$Headers
    )
    
    $headerExists = $Headers.Contains($HeaderName)
    
    if ($Expected -eq "present") {
        if ($headerExists) {
            Write-Host "✓ $HeaderName`: Present (Expected)" -ForegroundColor Green
            return $true
        } else {
            Write-Host "✗ $HeaderName`: Absent (Should be present)" -ForegroundColor Red
            return $false
        }
    } else {
        if (-not $headerExists) {
            Write-Host "✓ $HeaderName`: Absent (Expected)" -ForegroundColor Green
            return $true
        } else {
            Write-Host "✗ $HeaderName`: Present (Should be removed)" -ForegroundColor Red
            return $false
        }
    }
}

# Function to test header value
function Test-HeaderValue {
    param(
        [string]$HeaderName,
        [string]$ExpectedPattern,
        [System.Net.Http.Headers.HttpResponseHeaders]$Headers
    )
    
    if (-not $Headers.Contains($HeaderName)) {
        Write-Host "✗ $HeaderName`: Not found" -ForegroundColor Red
        return $false
    }
    
    $value = $Headers.GetValues($HeaderName) -join "; "
    
    if ($value -match $ExpectedPattern) {
        Write-Host "✓ $HeaderName`: Contains expected value" -ForegroundColor Green
        return $true
    } else {
        Write-Host "⚠ $HeaderName`: Value may not match expected pattern" -ForegroundColor Yellow
        Write-Host "   Found: $value" -ForegroundColor Gray
        return $false
    }
}

try {
    # Make HTTP request
    $httpClient = New-Object System.Net.Http.HttpClient
    $response = $httpClient.GetAsync($TestUrl).Result
    $headers = $response.Headers
    
    Write-Host "Testing Essential Security Headers (Should be present):" -ForegroundColor Cyan
    Write-Host "--------------------------------------------------------" -ForegroundColor Cyan
    Test-HeaderPresence "Content-Security-Policy" "present" $headers
    Test-HeaderPresence "Strict-Transport-Security" "present" $headers
    Test-HeaderPresence "X-Frame-Options" "present" $headers
    Test-HeaderPresence "X-Content-Type-Options" "present" $headers
    Test-HeaderPresence "Referrer-Policy" "present" $headers
    Test-HeaderPresence "Permissions-Policy" "present" $headers
    
    Write-Host ""
    Write-Host "Testing Deprecated Headers (Should be absent):" -ForegroundColor Cyan
    Write-Host "-----------------------------------------------" -ForegroundColor Cyan
    Test-HeaderPresence "X-XSS-Protection" "absent" $headers
    Test-HeaderPresence "X-Powered-By" "absent" $headers
    
    Write-Host ""
    Write-Host "Testing Header Values:" -ForegroundColor Cyan
    Write-Host "----------------------" -ForegroundColor Cyan
    Test-HeaderValue "X-Content-Type-Options" "nosniff" $headers
    Test-HeaderValue "X-Frame-Options" "SAMEORIGIN" $headers
    Test-HeaderValue "Strict-Transport-Security" "max-age" $headers
    
    Write-Host ""
    Write-Host "Full Header Output:" -ForegroundColor Cyan
    Write-Host "-------------------" -ForegroundColor Cyan
    
    $securityHeaders = @(
        "Content-Security-Policy",
        "Strict-Transport-Security",
        "X-Frame-Options",
        "X-Content-Type-Options",
        "Referrer-Policy",
        "Permissions-Policy",
        "X-XSS-Protection",
        "X-Powered-By"
    )
    
    foreach ($headerName in $securityHeaders) {
        if ($headers.Contains($headerName)) {
            $value = $headers.GetValues($headerName) -join "; "
            Write-Host "$headerName`: $value" -ForegroundColor Gray
        }
    }
    
    $httpClient.Dispose()
    
} catch {
    Write-Host "Error testing headers: $_" -ForegroundColor Red
    Write-Host "Make sure the application is running at $TestUrl" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "================================" -ForegroundColor Cyan
Write-Host "Testing Complete" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
