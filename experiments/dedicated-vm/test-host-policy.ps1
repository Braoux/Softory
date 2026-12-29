# No real Multipass binary or VM: all side effects are intercepted by the mock.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
foreach ($name in @('prepare-host.ps1','host-policy.ps1','test-host-policy.ps1')) {
    $tokens = $null; $errors = $null
    [void][System.Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot $name),[ref]$tokens,[ref]$errors)
    if ($errors.Count -ne 0) { throw "PowerShell parse errors in $name." }
}
. (Join-Path $PSScriptRoot 'host-policy.ps1')

function Assert-Equal($Actual,$Expected,[string]$Label) {
    if ($Actual -cne $Expected) { throw "Assertion failed: $Label (actual=$Actual; expected=$Expected)" }
}
function Assert-True([bool]$Value,[string]$Label) {
    if (-not $Value) { throw "Assertion failed: $Label" }
}
function Make-Payload {
    @('bootstrap.sh','qualify.py','probe.c','extract.py') | ForEach-Object {
        $hash = if ($script:GuestPinnedSources.ContainsKey($_)) { $script:GuestPinnedSources[$_] } else { 'a'*64 }
        [pscustomobject]@{name=$_;sha256=$hash}
    }
}
function New-Scenario {
    @{
        Calls=[System.Collections.Generic.List[string]]::new()
        Version='{"multipass":"1.17.0","multipassd":"1.17.0"}'
        Driver='hcs'
        PrivilegedMounts='false'
        Primary='primary'
        List='{"list":[]}'
        SecondList=$null
        ListCalls=0
        Info='{"errors":[],"info":{"softory-isolation-lab":{"state":"Running","cpu_count":"4","mounts":{},"image_hash":"0123456789ab"}}}'
        FailLaunch=$false
        FailTransfer=$false
        FailDigest=$false
        Bootstrap='status=guest-prepared qualification=not-run'
        Pins=@{'bootstrap.sh'=('a'*64); 'qualify.py'=$script:GuestPinnedSources['qualify.py']; 'probe.c'=$script:GuestPinnedSources['probe.c']; 'extract.py'=$script:GuestPinnedSources['extract.py']}
    }
}
function Make-Run($State) {
    $runner = {
        param([string[]]$Arguments)
        $State.Calls.Add(($Arguments -join '|'))
        switch ($Arguments[0]) {
            'version' { return $State.Version }
            'get' {
                switch ($Arguments[1]) {
                    'local.driver' { return $State.Driver }
                    'local.privileged-mounts' { return $State.PrivilegedMounts }
                    'client.primary-name' { return $State.Primary }
                    default { throw 'unexpected mock setting' }
                }
            }
            'list' {
                $State.ListCalls++
                if ($State.ListCalls -gt 1 -and $null -ne $State.SecondList) { return $State.SecondList }
                return $State.List
            }
            'launch' {
                if ($State.FailLaunch) { throw 'mock launch refusal' }
                return ''
            }
            'info' { return $State.Info }
            'transfer' {
                if ($State.FailTransfer) { throw 'mock transfer refusal' }
                return ''
            }
            'exec' {
                if ($Arguments[3] -ceq 'mkdir') { return '' }
                if ($Arguments[3] -ceq 'sha256sum') {
                    $name = ($Arguments[5] -split '/')[-1]
                    $digest = if ($State.FailDigest) { 'b'*64 } else { $State.Pins[$name] }
                    return ($digest + '  ' + $Arguments[5])
                }
                if ($Arguments[3] -ceq 'bash') { return $State.Bootstrap }
                throw 'unexpected mock exec'
            }
            default { throw 'unexpected mock command' }
        }
    }.GetNewClosure()
    return $runner
}
function Assert-Refused($State,$Payload,[string]$Label) {
    $failed = $false
    try { [void](Invoke-SoftoryPreparation -Run (Make-Run $State) -Payload $Payload -Prepare) }
    catch { $failed = $true }
    Assert-True $failed $Label
}
function Assert-NoLaunch($State,[string]$Label) {
    Assert-True (-not ($State.Calls -match '^launch\|')) $Label
}
function Assert-NoBootstrap($State,[string]$Label) {
    Assert-True (-not ($State.Calls -match 'exec\|softory-isolation-lab\|--\|bash\|')) $Label
}
$payload = @(Make-Payload)

# Default invocation: read-only version, driver, list.
$s = New-Scenario
$r = Invoke-SoftoryPreparation -Run (Make-Run $s) -Payload $payload
Assert-Equal $r 'status=check-ready vm-created=false qualification=not-run' 'default status'
Assert-Equal ($s.Calls -join ';') 'version|--format|json;get|local.driver;get|local.privileged-mounts;get|client.primary-name;list|--format|json' 'exact default sequence'
Write-Host 'PASS check-only reads'

# Explicit preparation: exact target/resources; individual SHA checks and
# bootstrap last, no qualifier, any real host operation or implicit cleanup.
$s = New-Scenario
$r = Invoke-SoftoryPreparation -Run (Make-Run $s) -Payload $payload -Prepare
Assert-Equal $r 'status=prepared qualification=not-run operational=false' 'prepare status'
$expected = @(
    'version|--format|json','get|local.driver','get|local.privileged-mounts','get|client.primary-name','list|--format|json',
    'get|local.driver','get|local.privileged-mounts','get|client.primary-name','list|--format|json',
    'launch|24.04|--name|softory-isolation-lab|--cpus|4|--memory|6G|--disk|24G|--timeout|600',
    'get|local.driver','get|local.privileged-mounts','get|client.primary-name','info|softory-isolation-lab|--format|json',
    'exec|softory-isolation-lab|--|mkdir|-m|0700|--|/home/ubuntu/softory-vm-qualification'
)
foreach ($name in @('bootstrap.sh','qualify.py','probe.c','extract.py')) {
    $expected += "transfer|guest/$name|softory-isolation-lab:/home/ubuntu/softory-vm-qualification/$name"
    $expected += "exec|softory-isolation-lab|--|sha256sum|--|/home/ubuntu/softory-vm-qualification/$name"
}
$expected += 'get|local.driver','get|local.privileged-mounts','get|client.primary-name','info|softory-isolation-lab|--format|json',
    'exec|softory-isolation-lab|--|bash|--|/home/ubuntu/softory-vm-qualification/bootstrap.sh',
    'get|local.driver','get|local.privileged-mounts','get|client.primary-name','info|softory-isolation-lab|--format|json'
Assert-Equal ($s.Calls -join ';') ($expected -join ';') 'exact prepare command allowlist'
Write-Host 'PASS explicit prepare exact allowlist'
$s=New-Scenario
$r=Invoke-SoftoryPreparation -Run (Make-Run $s) -Payload $payload -CheckPrepared
Assert-Equal $r 'status=prepared-vm-settings-confirmed qualification=not-run operational=false' 'prepared read-only status'
Assert-Equal ($s.Calls -join ';') 'version|--format|json;get|local.driver;get|local.privileged-mounts;get|client.primary-name;info|softory-isolation-lab|--format|json' 'prepared read-only exact sequence'
$s=New-Scenario; $failed=$false
try { [void](Invoke-SoftoryPreparation -Run (Make-Run $s) -Payload $payload -Prepare -CheckPrepared) }
catch { $failed=$true }
Assert-True $failed 'conflicting explicit modes refused'
Assert-Equal $s.Calls.Count 0 'no calls for conflicting modes'
Write-Host 'PASS prepared check reads'

foreach ($bad in @('', 'null', '[]', '[{"list":[]}]', '{"list":null}', '{"list":{}}',
                     '{"wrong":[]}', '{"list":[{}]}', '{broken', '{"list":[{"name":"x","state":""}]}')) {
    $s = New-Scenario; $s.List = $bad
    Assert-Refused $s $payload 'malformed instance list'
    Assert-NoLaunch $s 'no launch on malformed list'
}
Write-Host 'PASS malformed list refused'

foreach ($state in @('Running','Stopped','Deleted','Unknown')) {
    $s = New-Scenario
    $s.List = ('{"list":[{"name":"SOFTORY-ISOLATION-LAB","state":"' + $state + '"}]}')
    Assert-Refused $s $payload 'existing target'
    Assert-NoLaunch $s 'no launch on existing target'
}
$s = New-Scenario
$s.SecondList='{"list":[{"name":"softory-isolation-lab","state":"Running"}]}'
Assert-Refused $s $payload 'target appeared before launch'
Assert-NoLaunch $s 'no launch on appeared target'
Write-Host 'PASS existing and concurrent target refused'

foreach ($driver in @('','hyperv','virtualbox','qemu')) {
    $s = New-Scenario; $s.Driver = $driver
    Assert-Refused $s $payload 'wrong or missing driver'
    Assert-NoLaunch $s 'no launch on driver refusal'
}
foreach ($version in @('', '{"multipass":"1.17.0"}', '{"multipass":"1.16.0","multipassd":"1.16.0"}',
                          '{"multipass":"1.17.0","multipassd":"1.18.0"}')) {
    $s = New-Scenario; $s.Version=$version
    Assert-Refused $s $payload 'unsupported version'
    Assert-NoLaunch $s 'no launch on version refusal'
}
foreach ($enabled in @('','true','yes')) {
    $s=New-Scenario; $s.PrivilegedMounts=$enabled
    Assert-Refused $s $payload 'privileged mounts enabled or unknown'
    Assert-NoLaunch $s 'no launch on mounts setting refusal'
}
$s=New-Scenario; $s.Primary='softory-isolation-lab'
Assert-Refused $s $payload 'target configured primary'
Assert-NoLaunch $s 'no launch on primary conflict'
Write-Host 'PASS driver, version, mounts and primary refused'

$s = New-Scenario; $s.FailLaunch=$true
Assert-Refused $s $payload 'launch failure'
Assert-NoBootstrap $s 'no bootstrap after failure'
Assert-True (-not ($s.Calls -match '^transfer\|')) 'no transfer after launch failure'
foreach ($state in @(
    '{"errors":[],"info":{"softory-isolation-lab":{"state":"Running","cpu_count":"4","mounts":{"shared":{}}}}}',
    '{"errors":[],"info":{"softory-isolation-lab":{"state":"Running","cpu_count":"2","mounts":{}}}}',
    '{"errors":[],"info":{"softory-isolation-lab":{"state":"Stopped","cpu_count":"4","mounts":{}}}}'
)) {
    $s=New-Scenario; $s.Info=$state
    Assert-Refused $s $payload 'unexpected VM properties'
    Assert-True (-not ($s.Calls -match '^transfer\|')) 'no transfer on wrong VM'
}
Write-Host 'PASS launch/info failures stopped'
foreach ($failure in @('FailTransfer','FailDigest')) {
    $s=New-Scenario; $s[$failure]=$true
    Assert-Refused $s $payload 'transfer or digest refusal'
    Assert-NoBootstrap $s 'no bootstrap after transfer or digest refusal'
}
$s=New-Scenario; $s.Bootstrap='not-prepared'
Assert-Refused $s $payload 'no guest preparation sentinel'
Write-Host 'PASS transfer, digest and bootstrap refusal'
$s=New-Scenario
$badPayload=@(Make-Payload); $badPayload[0].name='untrusted-file'
Assert-Refused $s $badPayload 'payload allowlist mismatch'
Assert-Equal $s.Calls.Count 0 'no calls before payload validation'
$s=New-Scenario; $badPayload=@(Make-Payload); $badPayload[1].sha256='f'*64
Assert-Refused $s $badPayload 'payload reviewed pin mismatch'
Assert-Equal $s.Calls.Count 0 'no calls before payload pin validation'
Write-Host 'PASS payload allowlist'
Write-Host '9 mock groups passed; no actual Multipass, administrator, VM, bootstrap or qualification.'
