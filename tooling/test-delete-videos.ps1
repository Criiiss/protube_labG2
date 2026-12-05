param([string]$Maven = 'mvn', [switch]$Offline, [switch]$Integration)
$ErrorActionPreference = 'Stop'
$repository = Split-Path $PSScriptRoot -Parent
if (-not (Get-Command $Maven -ErrorAction SilentlyContinue)) {
    $bundled = 'C:\Program Files\JetBrains\IntelliJ IDEA 2024.1\plugins\maven\lib\maven3\bin\mvn.cmd'
    if (-not (Test-Path -LiteralPath $bundled)) { throw 'Indica la ruta de Maven con -Maven.' }
    $Maven = $bundled
}
$tests = 'com.tecnocampus.LS2.protube_back.studio.*Test,com.tecnocampus.LS2.protube_back.subscriptions.*Test'
if (-not $Integration) { $tests += ',!com.tecnocampus.LS2.protube_back.studio.StudioIntegrationTest' }
$arguments = @('-B', '-f', (Join-Path $repository 'backend/pom.xml'), "-Dtest=$tests", '-Djacoco.append=false',
    '-Dpro_tube.store.dir=target/delete-test-media', 'test-compile', 'surefire:test', 'jacoco:report')
if ($Offline) { $arguments = @('-o') + $arguments }
& $Maven @arguments
if ($LASTEXITCODE -ne 0) { throw 'Han fallado las pruebas de eliminacion o suscripciones.' }
[xml]$report = Get-Content -LiteralPath (Join-Path $repository 'backend/target/site/jacoco/jacoco.xml') -Raw
$failed = @()
foreach ($name in 'studio', 'subscriptions') {
    $package = $report.report.package | Where-Object name -eq "com/tecnocampus/LS2/protube_back/$name"
    if (-not $package) { throw "Falta el paquete $name en el informe." }
    foreach ($metric in 'INSTRUCTION', 'LINE', 'BRANCH', 'METHOD') {
        $counter = $package.counter | Where-Object type -eq $metric
        if (-not $counter) { throw "Falta la metrica $metric en $name." }
        $total = [int]$counter.covered + [int]$counter.missed
        $ratio = if ($total -gt 0) { [int]$counter.covered / $total } else { 1 }
        Write-Output ('{0} {1}: {2:N2}%' -f $name, $metric, (100 * $ratio))
        if ($ratio -lt 0.9) { $failed += "$name/$metric" }
    }
    foreach ($class in $package.class) {
        foreach ($counter in $class.counter) {
            if ($counter.type -notin @('INSTRUCTION', 'LINE', 'BRANCH', 'METHOD')) { continue }
            $total = [int]$counter.covered + [int]$counter.missed
            if ($total -gt 0 -and ([int]$counter.covered / $total) -lt 0.9) { $failed += "$($class.name)/$($counter.type)" }
        }
    }
}
if ($failed.Count -gt 0) { throw "Cobertura inferior al 90%: $($failed -join ', ')" }
Write-Output 'Studio y suscripciones superan el 90% por clase y paquete en todas las metricas.'
