param(
  [string]$Message = "savepoint",
  [string]$SnapshotDir = "snapshots",
  [switch]$NoPush
)

$ErrorActionPreference = "Stop"

# --- Chequeos básicos ---
try { git --version | Out-Null } catch {
  Write-Error "❌ Git no está en PATH. Instálalo o abre 'Git Bash / PowerShell' con Git instalado."
  exit 1
}
try {
  $repoRoot = (git rev-parse --show-toplevel).Trim()
} catch {
  Write-Error "❌ Aquí no hay repo Git. Ejecuta dentro de tu proyecto (el que tiene .git)."
  exit 1
}
Set-Location $repoRoot

# --- Datos del savepoint ---
$stamp      = Get-Date -Format "yyyyMMdd-HHmmss"
$tag        = "sp-$stamp"
$branch     = (git rev-parse --abbrev-ref HEAD).Trim()
$commitBefore = (git rev-parse --short HEAD).Trim()

# --- Commit si hay cambios ---
$hasChanges = (git status --porcelain)
if ($hasChanges) {
  git add -A
  git commit -m $Message
} else {
  Write-Host "ℹ️  No hay cambios para commit. Etiquetando HEAD actual..." -ForegroundColor Yellow
}

# --- Tag + push opcional ---
git tag -a $tag -m $Message

if (-not $NoPush) {
  try { git push }         catch { Write-Warning "⚠️  Push de rama falló: $_" }
  try { git push --tags }  catch { Write-Warning "⚠️  Push de tags falló:  $_" }
}

# --- Carpeta snapshots ---
$absSnap = Join-Path $repoRoot $SnapshotDir
New-Item -ItemType Directory -Force -Path $absSnap | Out-Null

# --- ZIP de código (estado exacto de HEAD) ---
$codeZip = Join-Path $absSnap "code-$stamp.zip"
git archive --format=zip -o $codeZip HEAD

# --- ZIP de data (db, files, settings) ---
$dataZip = Join-Path $absSnap "data-$stamp.zip"
$toZip = @()

$maybe = @(
  "backend\db",           # carpeta db (si existe)
  "backend\db.json",      # base JSON (si existe)
  "backend\files",        # uploads
  "backend\settings.json",
  "backend\settings.js"
)
foreach ($p in $maybe) {
  if (Test-Path $p) { $toZip += $p }
}

if ($toZip.Count -gt 0) {
  if (Test-Path $dataZip) { Remove-Item $dataZip -Force }
  Compress-Archive -Path $toZip -DestinationPath $dataZip -Force
} else {
  Write-Host "ℹ️  No se encontraron carpetas/archivos de datos para comprimir (backend/db*, backend/files, backend/settings.*)." -ForegroundColor Yellow
}

# --- Metadata del savepoint ---
$commitAfter = (git rev-parse --short HEAD).Trim()
$meta = @"
savepoint_message: $Message
tag: $tag
branch: $branch
commit_before: $commitBefore
commit_after: $commitAfter
timestamp: $stamp
code_zip: $codeZip
data_zip: $dataZip
"@
$metaPath = Join-Path $absSnap "savepoint-$stamp.txt"
$meta | Out-File -FilePath $metaPath -Encoding UTF8

Write-Host ""
Write-Host "✅ Savepoint creado correctamente" -ForegroundColor Green
Write-Host "   Tag:     $tag"
Write-Host "   Branch:  $branch"
Write-Host "   Commit:  $commitAfter"
Write-Host "   Code:    $codeZip"
Write-Host "   Data:    $dataZip"
Write-Host "   Meta:    $metaPath"
Write-Host ""
