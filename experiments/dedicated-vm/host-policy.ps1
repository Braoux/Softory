# Internal policy, deliberately no top-level execution or actual host access.
# The production wrapper supplies only the exact Multipass application.
Set-StrictMode -Version Latest
$script:VmName = 'softory-isolation-lab'
$script:GuestDirectory = '/home/ubuntu/softory-vm-qualification'
$script:PayloadNames = @('bootstrap.sh', 'qualify.py', 'probe.c', 'extract.py')
# Exact reviewed guest candidate #74 977210a3. The bootstrap hashes the same
# pinned source after root-owned installation, not merely after transfer.
$script:GuestPinnedSources = @{
    'qualify.py'='bfae02a2fb17e4b241ea67e74598ec5788a4eb5d20a8185d19e8ec13844193f6'
    'probe.c'='c1a540907bf4c799f5500fce39c969ec96550a22d4bb2db15bbbd2ad0d29424d'
    'extract.py'='1fb6dab28d94be74e9b1d8c7f7b4e82a86e23fdfd03053bd6a298d827d794710'
}

function Convert-StrictObject([string]$Json) {
    if ([string]::IsNullOrWhiteSpace($Json) -or $Json.Length -gt 262144) {
        throw 'Empty or oversized Multipass JSON.'
    }
    $trimmed = $Json.Trim()
    if (-not $trimmed.StartsWith('{') -or -not $trimmed.EndsWith('}')) { throw 'Expected Multipass JSON object.' }
    $value = ConvertFrom-Json -InputObject $trimmed -ErrorAction Stop
    if ($null -eq $value -or $value -isnot [pscustomobject]) {
        throw 'Invalid Multipass JSON object.'
    }
    return $value
}

function Get-Property($Object, [string]$Name) {
    if ($null -eq $Object -or $Object -isnot [pscustomobject]) {
        throw 'Invalid Multipass object.'
    }
    $property = $Object.PSObject.Properties[$Name]
    if ($null -eq $property -or $property.Name -cne $Name) { throw "Missing Multipass property: $Name." }
    return ,$property.Value
}

function Confirm-Version([scriptblock]$Run) {
    $version = Convert-StrictObject (& $Run -Arguments @('version','--format','json'))
    $client = Get-Property $version 'multipass'
    $daemon = Get-Property $version 'multipassd'
    foreach ($v in @($client,$daemon)) {
        if ($v -isnot [string]) { throw 'Invalid Multipass version.' }
        $parsed = [regex]::Match($v, '^([0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3})(?:\+[A-Za-z0-9._-]+)?$')
        if (-not $parsed.Success -or [version]($parsed.Groups[1].Value) -lt [version]'1.17.0') {
            throw 'Multipass 1.17.0 or later (stable HCS release) required.'
        }
    }
    if ($client -cne $daemon) { throw 'Multipass client and daemon versions differ.' }
    return $client
}

function Confirm-HostSettings([scriptblock]$Run) {
    $driver = & $Run -Arguments @('get','local.driver')
    if ($driver -isnot [string] -or $driver.Trim() -cne 'hcs') {
        throw 'The current driver must already be hcs. No driver change is attempted.'
    }
    $mounts = & $Run -Arguments @('get','local.privileged-mounts')
    if ($mounts -isnot [string] -or $mounts.Trim() -cne 'false') {
        throw 'Privileged host mounts must already be disabled. No setting change is attempted.'
    }
    $primary = & $Run -Arguments @('get','client.primary-name')
    if ($primary -isnot [string] -or
        ($primary -cne '' -and $primary -cnotmatch '^[A-Za-z0-9][A-Za-z0-9-]{0,62}$') -or
        $primary -ieq $script:VmName) {
        throw 'Dedicated VM must not be the configured primary instance.'
    }
}

function Confirm-NameAbsent([scriptblock]$Run) {
    $data = Convert-StrictObject (& $Run -Arguments @('list','--format','json'))
    $rows = Get-Property $data 'list'
    if ($null -eq $rows -or $rows -isnot [array]) { throw 'Invalid Multipass instance list.' }
    $seen = @{}
    foreach ($row in $rows) {
        $name = Get-Property $row 'name'
        $state = Get-Property $row 'state'
        if ($name -isnot [string] -or $name -cnotmatch '^[A-Za-z0-9][A-Za-z0-9-]{0,62}$' -or
            $state -isnot [string] -or [string]::IsNullOrWhiteSpace($state) -or $seen.ContainsKey($name)) {
            throw 'Ambiguous Multipass instance list.'
        }
        $seen[$name] = $true
        if ($name -ieq $script:VmName) {
            throw 'Dedicated VM name already exists (any state, including deleted). No reuse, start or removal.'
        }
    }
}

function Confirm-PreparedVm([scriptblock]$Run) {
    Confirm-HostSettings $Run
    $data = Convert-StrictObject (& $Run -Arguments @('info',$script:VmName,'--format','json'))
    $errors = Get-Property $data 'errors'
    if ($null -eq $errors -or $errors -isnot [array] -or $errors.Count -ne 0) { throw 'Multipass info reported errors.' }
    $info = Get-Property $data 'info'
    if ($info -isnot [pscustomobject] -or @($info.PSObject.Properties).Count -ne 1) {
        throw 'Unexpected Multipass info scope.'
    }
    $vm = Get-Property $info $script:VmName
    $mounts = Get-Property $vm 'mounts'
    if ((Get-Property $vm 'state') -cne 'Running' -or
        [string](Get-Property $vm 'cpu_count') -cne '4' -or
        $mounts -isnot [pscustomobject] -or @($mounts.PSObject.Properties).Count -ne 0) {
        throw 'New VM must be running, have 4 CPUs and no host mounts.'
    }
    $hashProperty = $vm.PSObject.Properties['image_hash']
    if ($null -ne $hashProperty -and $hashProperty.Value -is [string] -and
        $hashProperty.Value -cmatch '^[0-9a-f]{12,64}$') {
        Write-Host ("image-hash-reported=" + $hashProperty.Value)
    } else {
        Write-Host 'image-hash-reported=unavailable'
    }
}

function Confirm-Payload($Payload) {
    if ($Payload -isnot [array] -or $Payload.Count -ne $script:PayloadNames.Count) {
        throw 'Incomplete guest payload.'
    }
    for ($i=0; $i -lt $script:PayloadNames.Count; $i++) {
        $item = $Payload[$i]
        $name = Get-Property $item 'name'
        $hash = Get-Property $item 'sha256'
        if ($name -cne $script:PayloadNames[$i] -or $hash -isnot [string] -or $hash -cnotmatch '^[a-f0-9]{64}$') {
            throw 'Unexpected guest payload name or hash.'
        }
        if ($script:GuestPinnedSources.ContainsKey($name) -and $hash -cne $script:GuestPinnedSources[$name]) {
            throw 'Guest payload does not match the reviewed candidate pin.'
        }
    }
}

function Invoke-SoftoryPreparation {
    param([Parameter(Mandatory=$true)][scriptblock]$Run,
          [Parameter(Mandatory=$true)][object[]]$Payload,
          [switch]$Prepare,
          [switch]$CheckPrepared)
    if ($Prepare -and $CheckPrepared) { throw 'Choose only one explicit mode.' }
    Confirm-Payload $Payload
    $version = Confirm-Version $Run
    if ($CheckPrepared) {
        Confirm-PreparedVm $Run
        return 'status=prepared-vm-settings-confirmed qualification=not-run operational=false'
    }
    Confirm-HostSettings $Run
    Confirm-NameAbsent $Run
    Write-Host "multipass=$version driver=hcs vm-name=$script:VmName"
    if (-not $Prepare) {
        return 'status=check-ready vm-created=false qualification=not-run'
    }

    # Recheck just before the only launch. Multipass itself must reject a
    # name race. Exclusive human operation of this dedicated target is required.
    Confirm-HostSettings $Run
    Confirm-NameAbsent $Run
    [void](& $Run -Arguments @('launch','24.04','--name',$script:VmName,'--cpus','4','--memory','6G','--disk','24G','--timeout','600'))
    Confirm-PreparedVm $Run
    [void](& $Run -Arguments @('exec',$script:VmName,'--','mkdir','-m','0700','--',$script:GuestDirectory))
    foreach ($item in $Payload) {
        $name = $item.name
        $remote = "$script:GuestDirectory/$name"
        [void](& $Run -Arguments @('transfer',"guest/$name",("${script:VmName}:$remote")))
        $actual = & $Run -Arguments @('exec',$script:VmName,'--','sha256sum','--',$remote)
        if ($actual -isnot [string] -or $actual.Trim() -cne ($item.sha256 + '  ' + $remote)) {
            throw 'Transferred guest file digest not confirmed; no bootstrap.'
        }
    }
    Confirm-PreparedVm $Run
    $bootstrap = & $Run -Arguments @('exec',$script:VmName,'--','bash','--',"$script:GuestDirectory/bootstrap.sh")
    Write-Host $bootstrap
    if ($bootstrap -isnot [string] -or $bootstrap -cnotmatch '(?m)^status=guest-prepared qualification=not-run\r?$') {
        throw 'Guest preparation marker not confirmed.'
    }
    Confirm-PreparedVm $Run
    return 'status=prepared qualification=not-run operational=false'
}

