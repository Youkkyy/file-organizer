param([Parameter(Mandatory = $true)][string]$Dir)

$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path (Join-Path $Dir 'Cible dossier') | Out-Null

$shell = New-Object -ComObject WScript.Shell
$notepad = Join-Path $env:SystemRoot 'System32\notepad.exe'
$whoami = Join-Path $env:SystemRoot 'System32\whoami.exe'

function New-Lnk([string]$Name, [string]$Target) {
  $link = $shell.CreateShortcut((Join-Path $Dir $Name))
  $link.TargetPath = $Target
  $link.Save()
}

New-Lnk 'Vers fichier.lnk' $notepad
New-Lnk 'Vers dossier.lnk' (Join-Path $Dir 'Cible dossier')
New-Lnk 'Cible absente.lnk' (Join-Path $Dir 'nexiste-pas.exe')
New-Lnk 'Lecture seule.lnk' $notepad
New-Lnk 'Nom.avec.points v1.2.lnk' $notepad
New-Lnk 'Cache.lnk' $notepad
New-Lnk 'Majuscules.lnk' $notepad
Rename-Item -LiteralPath (Join-Path $Dir 'Majuscules.lnk') -NewName 'MAJUSCULES.LNK'

(Get-Item -LiteralPath (Join-Path $Dir 'Lecture seule.lnk')).IsReadOnly = $true
(Get-Item -LiteralPath (Join-Path $Dir 'Cache.lnk') -Force).Attributes = 'Hidden'

Copy-Item -LiteralPath $whoami -Destination (Join-Path $Dir 'outil.exe')
Copy-Item -LiteralPath $whoami -Destination (Join-Path $Dir 'SETUP.EXE')
Copy-Item -LiteralPath $whoami -Destination (Join-Path $Dir 'lecture-seule.exe')
(Get-Item -LiteralPath (Join-Path $Dir 'lecture-seule.exe')).IsReadOnly = $true
