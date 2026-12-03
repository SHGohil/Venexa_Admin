# Runs the end-to-end tests against a THROWAWAY copy of the local database, so no test record ever touches the real one.
#
#   powershell -File e2e-pw\run-e2e.ps1            # all tests
#   powershell -File e2e-pw\run-e2e.ps1 pages      # only files/tests matching "pages"
#   powershell -File e2e-pw\run-e2e.ps1 -AppPort 4300   # when something else already uses port 4200
#
# It: copies the local database, builds the API and the app (the plain build targets the local API, never the live one), starts both,
# runs Playwright in the installed Chrome, then stops everything and drops the copy. The API is started with the simulated payment
# gateway and the simulated assistant, so no money moves and nothing leaves the machine.
param([string]$Filter = '', [int]$AppPort = 4200)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$api = Join-Path (Split-Path -Parent $root) 'Venexa_API'
$sql = 'localhost\SQLEXPRESS'
$source = 'VenexaConventionDB'
$copy = 'VenexaE2E'
$bak = 'C:\Users\Public\VenexaE2E_copy.bak'
$started = @()

function Run-Sql([string]$query) { sqlcmd -S $sql -E -C -b -Q $query | Out-Null; if ($LASTEXITCODE -ne 0) { throw "SQL failed: $query" } }

try {
  # Another app already listening on the port would be tested instead of this one, and every test would fail for no visible reason.
  if (Get-NetTCPConnection -LocalPort $AppPort -State Listen -ErrorAction SilentlyContinue) { throw "Port $AppPort is already in use by another program. Run again with -AppPort <a free port>." }
  if (Get-NetTCPConnection -LocalPort 5096 -State Listen -ErrorAction SilentlyContinue) { throw 'Port 5096 (the API) is already in use by another program.' }

  Write-Host '== copying the database'
  $names = @(sqlcmd -S $sql -E -C -h -1 -W -Q "SET NOCOUNT ON; SELECT name FROM sys.master_files WHERE database_id = DB_ID('$source') ORDER BY type, file_id" | Where-Object { $_ -and $_.Trim() })
  $data = $names[0].Trim(); $log = $names[1].Trim()
  $folder = @(sqlcmd -S $sql -E -C -h -1 -W -Q "SET NOCOUNT ON; SELECT CONVERT(nvarchar(260), SERVERPROPERTY('InstanceDefaultDataPath'))" | Where-Object { $_ -and $_.Trim() })[0].Trim()
  Run-Sql "IF DB_ID('$copy') IS NOT NULL BEGIN ALTER DATABASE [$copy] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$copy]; END"
  Run-Sql "BACKUP DATABASE [$source] TO DISK = N'$bak' WITH COPY_ONLY, INIT"
  Run-Sql "RESTORE DATABASE [$copy] FROM DISK = N'$bak' WITH MOVE N'$data' TO N'$($folder)$copy.mdf', MOVE N'$log' TO N'$($folder)$copy.ldf', REPLACE"

  Write-Host '== building the API and the app'
  Push-Location $api; dotnet build -v q | Out-Null; if ($LASTEXITCODE -ne 0) { throw 'API build failed' }; Pop-Location
  Push-Location $root; npx ng build | Out-Null; if ($LASTEXITCODE -ne 0) { throw 'app build failed' }; Pop-Location

  # the copy is the local database as it is today; bring it up to the schema this build expects (the real database is not touched)
  $env:ConnectionStrings__DefaultConnection = "Server=$sql;Database=$copy;Trusted_Connection=True;TrustServerCertificate=True"
  $env:Jwt__key = 'e2e-throwaway-signing-key-0123456789-abcdef'
  Push-Location $api; dotnet ef database update --no-build | Out-Null; if ($LASTEXITCODE -ne 0) { throw 'migrating the copy failed' }; Pop-Location
  Write-Host '== starting the API and the app'
  $env:ConnectionStrings__DefaultConnection = "Server=$sql;Database=$copy;Trusted_Connection=True;TrustServerCertificate=True"
  $env:Jwt__key = 'e2e-throwaway-signing-key-0123456789-abcdef'
  $env:ASPNETCORE_ENVIRONMENT = 'Development'
  $env:ASPNETCORE_URLS = 'http://localhost:5096'
  $env:Payments__Gateway = 'simulated'
  $env:Ai__Provider = 'simulated'
  $env:RateLimiting__LoginPermitPerMinute = '1000'
  # the app's address: allowed by the API (its sign-in cookie needs an allowed origin) and used by Playwright as its base address
  $env:E2E_APP_URL = "http://localhost:$AppPort"
  $env:Cors__AllowedOrigins__0 = $env:E2E_APP_URL
  # the address a portal link sent to a customer points at (T18)
  $env:Portal__BaseUrl = $env:E2E_APP_URL
  # each response says how many database commands it ran and how long they took (QueryCounter, T37; perf.spec.ts reads them)
  $env:Diagnostics__CountQueries = 'true'
  $started += Start-Process dotnet -ArgumentList "`"$api\bin\Debug\net10.0\VenexaConventionAPI.dll`"" -WorkingDirectory $api -PassThru -WindowStyle Hidden -RedirectStandardOutput "$env:TEMP\e2e-api.log" -RedirectStandardError "$env:TEMP\e2e-api.err"
  $started += Start-Process node -ArgumentList "e2e-pw\static-server.js dist\cuba $AppPort" -WorkingDirectory $root -PassThru -WindowStyle Hidden
  for ($i = 0; $i -lt 60; $i++) { try { if ((Invoke-WebRequest http://localhost:5096/health/live -UseBasicParsing).StatusCode -eq 200) { break } } catch { Start-Sleep 1 } }

  Write-Host '== running the tests'
  Push-Location $root
  if ($Filter) { npx playwright test -c e2e-pw $Filter } else { npx playwright test -c e2e-pw }
  $code = $LASTEXITCODE
  Pop-Location
}
finally {
  foreach ($p in $started) { if ($p -and -not $p.HasExited) { Stop-Process -Id $p.Id -Force } }
  try { Run-Sql "IF DB_ID('$copy') IS NOT NULL BEGIN ALTER DATABASE [$copy] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$copy]; END" } catch { }
  Remove-Item $bak -ErrorAction SilentlyContinue
}
exit $code
