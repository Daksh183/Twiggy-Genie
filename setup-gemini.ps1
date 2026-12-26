$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Write-Host 'Twiggy Genie | Optional Gemini setup'
Write-Host 'Use a dedicated Google AI Studio project on the Free tier with billing disabled.'
Write-Host 'For offline ordering simply close this window.'
if ((Read-Host 'Have you verified Free tier with no linked billing account? Type FREE to continue') -cne 'FREE') {
    Write-Host 'Setup skipped. You can still use the local parser.'
    exit 0
}
$path = Join-Path $PSScriptRoot '.env'
$secret = Read-Host 'Paste your Gemini API key here (hidden), then press Enter' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
    $value = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim()
    if ($value -notmatch '^[A-Za-z0-9._-]{20,512}$') { throw 'Paste only the API key from Google AI Studio.' }
    $existing = if (Test-Path -LiteralPath $path) { [IO.File]::ReadAllLines($path) } else { @() }
    $kept = @($existing | Where-Object { $_ -notmatch '^\s*(export\s+)?GEMINI_(API_KEY|FREE_PROJECT_CONFIRMED)\s*=' })
    $lines = $kept + @('GEMINI_FREE_PROJECT_CONFIRMED=true', ('GEMINI_API_KEY=' + $value))
    [IO.File]::WriteAllLines($path, [string[]]$lines, [Text.UTF8Encoding]::new($false))
    Write-Host 'Saved in the private .env file. Restart the server using npm.cmd start.'
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $secret.Dispose()
    $value = $null
}
