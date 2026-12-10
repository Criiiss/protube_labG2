param([string]$Maven = 'mvn', [switch]$Offline)
$ErrorActionPreference = 'Stop'
$repository = Split-Path $PSScriptRoot -Parent
if (-not (Get-Command $Maven -ErrorAction SilentlyContinue)) {
    $bundled = 'C:\Program Files\JetBrains\IntelliJ IDEA 2024.1\plugins\maven\lib\maven3\bin\mvn.cmd'
    if (-not (Test-Path -LiteralPath $bundled)) { throw 'Indica la ruta de Maven con -Maven.' }
    $Maven = $bundled
}
$arguments = @('-B', '-f', (Join-Path $repository 'backend/pom.xml'),
    '-Dtest=com.tecnocampus.LS2.protube_back.controller.CatalogCategoriesTest,com.tecnocampus.LS2.protube_back.auth.CatalogTest',
    '-Djacoco.append=false', 'test-compile', 'surefire:test', 'jacoco:report')
if ($Offline) { $arguments = @('-o') + $arguments }
& $Maven @arguments
if ($LASTEXITCODE -ne 0) { throw 'Han fallado las pruebas de categorias del catalogo.' }
[xml]$report = Get-Content -LiteralPath (Join-Path $repository 'backend/target/site/jacoco/jacoco.xml') -Raw
$classes = @($report.report.package.class | Where-Object name -like 'com/tecnocampus/LS2/protube_back/controller/CatalogController*')
if ($classes.Count -eq 0) { throw 'No se encuentra CatalogController en el informe.' }
$failed = @()
foreach ($class in $classes) {
    foreach ($counter in $class.counter) {
        if ($counter.type -notin @('INSTRUCTION', 'LINE', 'BRANCH', 'METHOD')) { continue }
        $total = [int]$counter.covered + [int]$counter.missed
        if ($total -eq 0) { continue }
        $ratio = [int]$counter.covered / $total
        Write-Output ('{0} {1}: {2:N2}%' -f $class.name, $counter.type, (100 * $ratio))
        if ($ratio -lt 0.9) { $failed += "$($class.name)/$($counter.type)" }
    }
}
if ($failed.Count -gt 0) { throw "Cobertura inferior al 90%: $($failed -join ', ')" }
Write-Output 'Catalogo y categorias superan el 90% por clase en todas las metricas.'
