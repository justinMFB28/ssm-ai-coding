param(
  [ValidateSet('Preflight','Verify')][string]$Mode = 'Preflight',
  [string]$Path
)
$ErrorActionPreference = 'Stop'
if ($Mode -eq 'Preflight') {
  if (-not $env:WIN_CSC_LINK) { throw 'WIN_CSC_LINK is required. Store the CA-issued PFX as a protected CI secret.' }
  if (-not $env:WIN_CSC_KEY_PASSWORD) { throw 'WIN_CSC_KEY_PASSWORD is required as a protected CI secret.' }
  Write-Host 'Windows signing credentials are configured.'
  exit 0
}
if (-not $Path) {
  $package = Get-Content -LiteralPath (Join-Path $PSScriptRoot '..\package.json') -Raw | ConvertFrom-Json
  $Path = Join-Path $PSScriptRoot "..\release\SSM-AI-Coding-$($package.version)-win-x64.exe"
}
if (-not (Test-Path -LiteralPath $Path)) { throw "Installer not found: $Path" }
$signature = Get-AuthenticodeSignature -LiteralPath $Path
if ($signature.Status -ne 'Valid') { throw "Authenticode signature is not valid: $($signature.Status) $($signature.StatusMessage)" }
$expected = if ($env:SSM_WINDOWS_PUBLISHER) { $env:SSM_WINDOWS_PUBLISHER } else { 'Stars & Stripes Mods' }
if ($signature.SignerCertificate.Subject -notlike "*$expected*") { throw "Unexpected signer: $($signature.SignerCertificate.Subject). Expected $expected." }
Write-Host "Verified Authenticode publisher: $($signature.SignerCertificate.Subject)"
