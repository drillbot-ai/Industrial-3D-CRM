<#!
.SYNOPSIS
  Valida que la carpeta 'release' esté lista antes de compilar el instalador.

.DESCRIPTION
  Verifica presencia de dependencias, archivos clave (server.cjs, start-server.bat), assets frontend,
  Node portátil opcional y Chromium de Puppeteer. Devuelve resumen y código de salida 0 (ok) o 1 (errores).

.PARAMETER Portable
  Exigir runtime/node/node.exe para variante portable.

.EXAMPLE
  pwsh scripts/validate_release.ps1 -Portable

.NOTES
  Ejecutar después de build_release y antes de abrir el .iss en Inno Setup.
#>
param(
  [switch]$Portable,
  [switch]$VerboseList,
  [switch]$RequireChromium
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Fail($msg){
  New-Object psobject -Property @{ Type='ERROR'; Message=$msg }
}
function Warn($msg){
  New-Object psobject -Property @{ Type='WARN'; Message=$msg }
}
function Info($msg){
  New-Object psobject -Property @{ Type='INFO'; Message=$msg }
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$releasePath = Resolve-Path -ErrorAction SilentlyContinue (Join-Path $scriptDir '..' 'release')
if(-not $releasePath){ Write-Host "[validate_release] ERROR: No se encontró carpeta 'release'" -ForegroundColor Red; exit 1 }
$releasePath = $releasePath.ProviderPath

$findings = @()

function Test-PathAndReport($path, [string]$desc){
  if(Test-Path $path){ $findings += Info("OK: $desc ($path)") ; return $true }
  else { $findings += Fail("FALTA: $desc ($path)"); return $false }
}

Write-Host '--- Validando estructura release ---'
Write-Host "Release: $releasePath"

Test-PathAndReport (Join-Path $releasePath 'node_modules') 'node_modules' | Out-Null
Test-PathAndReport (Join-Path $releasePath 'server.cjs')   'server.cjs'   | Out-Null
Test-PathAndReport (Join-Path $releasePath 'start-server.bat') 'start-server.bat' | Out-Null
Test-PathAndReport (Join-Path $releasePath 'src' 'index.js') 'src/index.js' | Out-Null
$publicDir     = Join-Path $releasePath 'src' 'public'
$okPublic      = Test-PathAndReport $publicDir 'Frontend public assets'

if($okPublic){
  $assetCount = (Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue $publicDir | Measure-Object).Count
  $findings += Info("Assets front total: $assetCount")
  if($assetCount -lt 5){ $findings += Warn('Pocos assets detectados (<5). ¿Se ejecutó build del frontend?') }
}

if($Portable){
  $portableNode = Join-Path $releasePath 'runtime' 'node' 'node.exe'
  if(Test-Path $portableNode){ $findings += Info("OK: node portátil ($portableNode)") } else { $findings += Fail("FALTA node portátil: $portableNode") }
}

# Puppeteer Chromium (opcional)
$chromiumExe = Get-ChildItem -ErrorAction SilentlyContinue -Path (Join-Path $releasePath 'node_modules' 'puppeteer' '.local-chromium') -Recurse -Filter chrome.exe | Select-Object -First 1
if($chromiumExe){
  $findings += Info("Chromium encontrado: $($chromiumExe.FullName)")
} else {
  if($RequireChromium){ $findings += Fail('FALTA Chromium; ejecute: node scripts/prewarm_chromium.mjs') }
  else { $findings += Warn('Chromium de Puppeteer no localizado; primer PDF puede tardar descargando.') }
}

# Modo (si existe config.json)
$configJson = Join-Path $releasePath 'config.json'
if(Test-Path $configJson){
  try {
    $cfg = Get-Content $configJson -Raw | ConvertFrom-Json
    $findings += Info("config.json mode=" + ($cfg.mode ?? 'server') + ' dataDir=' + ($cfg.dataDir ?? '(default)'))
  } catch { $findings += Warn('config.json inválido: ' + $_.Exception.Message) }
} else { $findings += Warn('No config.json (se generará por defecto en instalación).') }

# Node version (si disponible en PATH)
try {
  $nodeVer = node -v 2>$null
  if($nodeVer){ $findings += Info("Node en PATH: $nodeVer") }
} catch {}

$errors = @($findings | Where-Object { $_.Type -eq 'ERROR' })
$warns  = @($findings | Where-Object { $_.Type -eq 'WARN' })

Write-Host '--- Resultados ---'
foreach($f in $findings){
  switch($f.Type){
    'ERROR' { Write-Host $f.Message -ForegroundColor Red }
    'WARN'  { Write-Host $f.Message -ForegroundColor Yellow }
    default { Write-Host $f.Message -ForegroundColor Green }
  }
}

Write-Host '-------------------'
Write-Host ("Errores: {0}  Warnings: {1}" -f $errors.Count, $warns.Count)

if($errors.Count -gt 0){
  Write-Host '[validate_release] FALLÓ validación.' -ForegroundColor Red
  exit 1
} else {
  Write-Host '[validate_release] OK para compilar instalador.' -ForegroundColor Green
  exit 0
}
