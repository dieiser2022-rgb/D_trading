# Cria um atalho que inicia o D_Trading e seu servidor com um clique.
$launcher = Join-Path $PSScriptRoot 'ABRIR_D_TRADING.vbs'
if (-not (Test-Path -LiteralPath $launcher)) { throw 'Arquivo ABRIR_D_TRADING.vbs nao encontrado.' }
$desktop = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktop 'D_Trading.lnk'
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcutPath)
$shortcut.TargetPath = Join-Path $env:SystemRoot 'System32\wscript.exe'
$shortcut.Arguments = '"' + $launcher + '"'
$shortcut.WorkingDirectory = $PSScriptRoot
$shortcut.Description = 'D_Trading - inicia o diario e abre no navegador com um clique'
$shortcut.IconLocation = "$env:SystemRoot\System32\shell32.dll,21"
$shortcut.Save()
Write-Output "Atalho criado: $shortcutPath"
Write-Output 'Clique no atalho para iniciar o D_Trading. Clique com o botao direito e fixe na barra de tarefas.'
