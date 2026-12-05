param(
    [string]$Maven = 'mvn',
    [switch]$Offline
)

$ErrorActionPreference = 'Stop'
$repository = Split-Path $PSScriptRoot -Parent
if (-not (Get-Command $Maven -ErrorAction SilentlyContinue)) {
    $bundledMaven = 'C:\Program Files\JetBrains\IntelliJ IDEA 2024.1\plugins\maven\lib\maven3\bin\mvn.cmd'
    if (Test-Path -LiteralPath $bundledMaven) {
        $Maven = $bundledMaven
    } else {
        throw 'No se encuentra Maven. Indica su ruta con -Maven.'
    }
}

$arguments = @(
    '-B', '-f', (Join-Path $repository 'backend/pom.xml'),
    '-Dtest=**/profile/**/*Test',
    '-Djacoco.append=false',
    'test-compile', 'surefire:test', 'jacoco:report'
)
if ($Offline) { $arguments = @('-o') + $arguments }
& $Maven @arguments
if ($LASTEXITCODE -ne 0) { throw 'Han fallado las pruebas de perfil.' }

[xml]$report = Get-Content -LiteralPath (Join-Path $repository 'backend/target/site/jacoco/jacoco.xml') -Raw
$packages = @($report.report.package | Where-Object {
    $_.name -eq 'com/tecnocampus/LS2/protube_back/profile' -or
    $_.name -like 'com/tecnocampus/LS2/protube_back/profile/*'
})
if ($packages.Count -eq 0) { throw 'No se encuentran las clases de perfil en el informe.' }
$metrics = @('INSTRUCTION', 'LINE', 'BRANCH', 'METHOD')
$failures = @()

foreach ($metric in $metrics) {
    $covered = 0
    $missed = 0
    foreach ($package in $packages) {
        foreach ($counter in @($package.counter | Where-Object { $_.type -eq $metric })) {
            $covered += [int]$counter.covered
            $missed += [int]$counter.missed
        }
    }
    if ($covered + $missed -eq 0) { continue }
    $ratio = $covered / ($covered + $missed)
    Write-Output ('Profile {0}: {1:P2} ({2}/{3})' -f $metric, $ratio, $covered, ($covered + $missed))
    if ($ratio -lt 0.9) { $failures += "Profile: $metric" }
}

foreach ($package in $packages) {
    foreach ($class in $package.class) {
        foreach ($counter in $class.counter) {
            if ($counter.type -notin $metrics) { continue }
            $total = [int]$counter.covered + [int]$counter.missed
            if ($total -gt 0 -and ([int]$counter.covered / $total) -lt 0.9) {
                $failures += "$($class.name): $($counter.type)"
            }
        }
    }
}
if ($failures.Count -gt 0) {
    throw ('Cobertura inferior al 90%: ' + ($failures -join ', '))
}
Write-Output 'Todas las clases de perfil alcanzan al menos el 90% en las metricas aplicables.'
