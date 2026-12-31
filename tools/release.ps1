#requires -Version 7.0
param([string]$Notes='Instalador de Windows, activación sin conexión y actualizaciones verificadas.')
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $config=Get-Content -Raw src-tauri/tauri.conf.json | ConvertFrom-Json
 $version=$config.version
 $cargo=Get-Content -Raw src-tauri/Cargo.toml
 if ($version -ne (Get-Content -Raw package.json|ConvertFrom-Json).version -or !$cargo.Contains(('version="'+$version+'"'))) {throw 'Comprueba las versiones en Cargo, Tauri y npm'}
 if ($env:TAURI_SIGNING_PRIVATE_KEY -or $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD) {throw 'Usa una sesión sin variables TAURI_SIGNING_PRIVATE_KEY ni TAURI_SIGNING_PRIVATE_KEY_PASSWORD'}
 $store=Join-Path $env:LOCALAPPDATA 'PowerGymPublisher'
 $key=Join-Path $store 'updater.dpapi'
 if (!(Test-Path -LiteralPath $key)) {throw 'Perfil sin clave privada de publicación'}
 if ((Get-Content -Raw src-tauri/updater.pub).Trim() -cne $config.plugins.updater.pubkey) {throw 'Revisa la clave pública del actualizador'}
 npm.cmd run installer
 if ($LASTEXITCODE){throw 'Falló la compilación'}
 $file="src-tauri/target/release/bundle/nsis/PowerGym_${version}_x64-setup.exe"
 $entries=& 7z l -ba -slt $file
 if ($LASTEXITCODE) {throw 'No se pudo inspeccionar el instalador con 7-Zip'}
 $executables=@($entries | Where-Object { $_ -match '^Path = .+\.exe$' })
 if ($executables.Count -ne 1 -or $executables[0] -ne 'Path = powergym.exe') {throw 'El paquete contiene ejecutables inesperados. Publicación detenida.'}
 if ($entries -match '^Path = .*\.(sqlite|sqlite3|db|dpapi|pglic|pgbak|pem|key)$') {throw 'El paquete contiene archivos privados. Publicación detenida.'}
 $secret=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($key),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
 try {
  $env:TAURI_SIGNING_PRIVATE_KEY=[Text.Encoding]::UTF8.GetString($secret)
  $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD=''
  & .\node_modules\.bin\tauri.cmd signer sign --app-version $version $file | Out-Null
  if ($LASTEXITCODE){throw 'Falló la firma'}
 } finally {
  $env:TAURI_SIGNING_PRIVATE_KEY=$null
  $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD=$null
  [Array]::Clear($secret)
 }
 $url='https://raw.githubusercontent.com/saepear/PowerGym/develop/updates/PowerGym-Setup.exe'
 $signature=(Get-Content -Raw -LiteralPath "$file.sig").Trim()
 $manifest=@{version=$version;notes=$Notes;pub_date=[DateTime]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ");platforms=@{'windows-x86_64'=@{signature=$signature;url=$url}}}
 [IO.Directory]::CreateDirectory((Join-Path (Get-Location) 'updates')) | Out-Null
 Copy-Item -LiteralPath $file -Destination updates/PowerGym-Setup.exe -Force
 Copy-Item -LiteralPath src-tauri/target/release/powergym.exe -Destination PowerGym.exe -Force
 $manifest|ConvertTo-Json -Depth 5|Set-Content -Encoding utf8NoBOM updates/latest.json
 cargo test --manifest-path src-tauri/Cargo.toml --bin powergym signed_package
 if ($LASTEXITCODE){throw 'Firma o versión incorrecta. No publiques los archivos.'}
 Get-FileHash updates/PowerGym-Setup.exe
} finally {Pop-Location}
