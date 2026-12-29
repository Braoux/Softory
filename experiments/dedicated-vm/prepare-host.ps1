#requires -Version 5.1
[CmdletBinding()]
param([switch]$Prepare, [switch]$CheckPrepared)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if ($env:OS -cne 'Windows_NT') { throw 'Windows host required.' }

# The documented default install path. Never execute a PATH alias or install
# Multipass automatically. If this path is absent, use the official installer.
function Confirm-PlainPath([string]$Path) {
    $item = Get-Item -LiteralPath $Path -Force -ErrorAction Stop
    for ($node = $item; $null -ne $node; ) {
        if ($node.Attributes -band [IO.FileAttributes]::ReparsePoint) {
            throw 'Reparse-point path refused.'
        }
        if ($node -is [IO.FileInfo]) { $node = $node.Directory } else { $node = $node.Parent }
    }
    return $item
}
try {
    $programFiles = [Environment]::GetFolderPath([Environment+SpecialFolder]::ProgramFiles)
    if ([string]::IsNullOrWhiteSpace($programFiles)) { throw 'Program Files path unavailable.' }
    $exe = Join-Path $programFiles 'Multipass\bin\multipass.exe'
    $installed = Confirm-PlainPath $exe
    if ($installed -isnot [IO.FileInfo]) { throw 'Multipass executable unavailable.' }

    $policy = Confirm-PlainPath (Join-Path $PSScriptRoot 'host-policy.ps1')
    if ($policy -isnot [IO.FileInfo]) { throw 'Reviewed host policy unavailable.' }
    . $policy.FullName
    $payload = @()
    foreach ($name in $script:PayloadNames) {
        $file = Confirm-PlainPath (Join-Path (Join-Path $PSScriptRoot 'guest') $name)
        if ($file -isnot [IO.FileInfo] -or $file.Length -lt 1 -or $file.Length -gt 262144) {
            throw 'Unexpected guest payload file.'
        }
        $sha = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
        $payload += [pscustomobject]@{name=$name;sha256=$sha}
    }
    $run = {
        param([string[]]$Arguments)
        # Exact argument array; no shell eval, credentials, or remote command input.
        $output = @(& $exe @Arguments)
        $rc = $LASTEXITCODE
        if ($rc -ne 0) { throw ("Multipass command '{0}' failed: exit {1}. Do not retry blindly." -f $Arguments[0],$rc) }
        return ($output -join "`n")
    }
    Push-Location -LiteralPath $PSScriptRoot
    try {
        $result = Invoke-SoftoryPreparation -Run $run -Payload $payload -Prepare:$Prepare -CheckPrepared:$CheckPrepared
        Write-Host $result
    } finally { Pop-Location }
} catch {
    [Console]::Error.WriteLine(("Preparation stopped: {0} No automatic cleanup, retry, driver change or qualification." -f $_.Exception.Message))
    exit 2
}
