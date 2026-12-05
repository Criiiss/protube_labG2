param(
    [string]$Maven = 'mvn',
    [switch]$Offline
)

$ErrorActionPreference = 'Stop'
$repository = Split-Path $PSScriptRoot -Parent
if (-not (Get-Command $Maven -ErrorAction SilentlyContinue)) {
    $bundled = 'C:\Program Files\JetBrains\IntelliJ IDEA 2024.1\plugins\maven\lib\maven3\bin\mvn.cmd'
    if (-not (Test-Path -LiteralPath $bundled)) { throw 'Indica la ruta de Maven con -Maven.' }
    $Maven = $bundled
}
$arguments = @('-B', '-f', (Join-Path $repository 'backend/pom.xml'),
    '-Dtest=com.tecnocampus.LS2.protube_back.auth.*Test', '-Djacoco.append=false',
    '-Dpro_tube.store.dir=target/auth-test-media',
    'test-compile', 'surefire:test', 'jacoco:report')
if ($Offline) { $arguments = @('-o') + $arguments }
& $Maven @arguments
if ($LASTEXITCODE -ne 0) { throw "Las pruebas de autenticacion han fallado (codigo $LASTEXITCODE)." }

[xml]$report = Get-Content -LiteralPath (Join-Path $repository 'backend/target/site/jacoco/jacoco.xml') -Raw
$auth = $report.report.package | Where-Object name -eq 'com/tecnocampus/LS2/protube_back/auth'
if (-not $auth) { throw 'No se ha encontrado el paquete auth en el informe JaCoCo.' }
$failed = @()
foreach ($metric in 'INSTRUCTION', 'LINE', 'BRANCH', 'METHOD') {
    $counter = $auth.counter | Where-Object type -eq $metric
    if (-not $counter) { throw "Falta la metrica $metric en el informe." }
    $total = [int]$counter.covered + [int]$counter.missed
    $ratio = if ($total -eq 0) { 1.0 } else { [int]$counter.covered / $total }
    Write-Output ('Auth {0}: {1:N2}%' -f $metric, (100 * $ratio))
    if ($ratio -lt 0.9) { $failed += $metric }
}
foreach ($class in $auth.class) {
    foreach ($metric in 'INSTRUCTION', 'LINE', 'BRANCH', 'METHOD') {
        $counter = $class.counter | Where-Object type -eq $metric
        if (-not $counter) { continue } # Interfaces have no executable code.
        $total = [int]$counter.covered + [int]$counter.missed
        if ($total -gt 0 -and ([int]$counter.covered / $total) -lt 0.9) {
            $failed += "$($class.name):$metric"
        }
    }
}
if ($failed.Count -gt 0) { throw "Auth no llega al 90% en: $($failed -join ', ')." }
Write-Output 'Autenticacion supera el 90% en las cuatro metricas. El informe mide este paquete, no todo el backend.'
