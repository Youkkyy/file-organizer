param([Parameter(Mandatory = $true)][string]$File)

$stream = [System.IO.File]::Open($File, 'Open', 'Read', 'None')
try {
  [Console]::Out.WriteLine('locked')
  [Console]::In.ReadLine() | Out-Null
} finally {
  $stream.Close()
}
