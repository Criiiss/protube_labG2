param([string]$Maven = 'mvn', [switch]$Offline, [switch]$Integration)
$ErrorActionPreference = 'Stop'
$repository = Split-Path $PSScriptRoot -Parent
if (-not (Get-Command $Maven -ErrorAction SilentlyContinue)) {
    $bundled = 'C:\Program Files\JetBrains\IntelliJ IDEA 2024.1\plugins\maven\lib\maven3\bin\mvn.cmd'
    if (-not (Test-Path -LiteralPath $bundled)) { throw 'Indica la ruta de Maven con -Maven.' }
    $Maven = $bundled
}
# The PostgreSQL/Testcontainers suite is available through -Integration and is not modified or disabled.
$tests = 'com.tecnocampus.LS2.protube_back.studio.*Test'
if (-not $Integration) {
    $tests += ',!com.tecnocampus.LS2.protube_back.studio.StudioIntegrationTest'
}
$arguments = @('-B', '-f', (Join-Path $repository 'backend/pom.xml'),
    "-Dtest=$tests",
    '-Djacoco.append=false', '-Dpro_tube.store.dir=target/studio-test-media',
    'test-compile', 'surefire:test', 'jacoco:report')
if ($Offline) { $arguments = @('-o') + $arguments }
& $Maven @arguments
if ($LASTEXITCODE -ne 0) { throw "Las pruebas de Studio han fallado (codigo $LASTEXITCODE)." }
[xml]$report = Get-Content -LiteralPath (Join-Path $repository 'backend/target/site/jacoco/jacoco.xml') -Raw
$studio = $report.report.package | Where-Object name -eq 'com/tecnocampus/LS2/protube_back/studio'
if (-not $studio) { throw 'No se ha encontrado el paquete studio en el informe JaCoCo.' }
$failed = @()
foreach ($metric in 'INSTRUCTION', 'LINE', 'BRANCH', 'METHOD') {
    $counter = $studio.counter | Where-Object type -eq $metric
    if (-not $counter) { throw "Falta la metrica $metric en el informe." }
    $total = [int]$counter.covered + [int]$counter.missed
    $ratio = if ($total -eq 0) { 1.0 } else { [int]$counter.covered / $total }
    Write-Output ('Studio {0}: {1:N2}%' -f $metric, (100 * $ratio))
    if ($ratio -lt 0.9) { $failed += $metric }
}
foreach ($class in $studio.class) {
    foreach ($metric in 'INSTRUCTION', 'LINE', 'BRANCH', 'METHOD') {
        $counter = $class.counter | Where-Object type -eq $metric
        if (-not $counter) { continue }
        $total = [int]$counter.covered + [int]$counter.missed
        if ($total -gt 0 -and ([int]$counter.covered / $total) -lt 0.9) { $failed += "$($class.name):$metric" }
    }
}
if ($failed.Count -gt 0) { throw "Studio no llega al 90% en: $($failed -join ', ')." }
Write-Output 'Studio supera el 90% en las cuatro metricas, por clase y paquete. Esto no sustituye la integracion con PostgreSQL.'
