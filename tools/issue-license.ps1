#requires -Version 7.0
[CmdletBinding(DefaultParameterSetName='Dated')]
param(
 [Parameter(Mandatory)][ValidatePattern('^[0-9A-F]{8}(-[0-9A-F]{8}){3}$')][string]$Device,
 [Parameter(Mandatory)][ValidateLength(1,100)][string]$Customer,
 [Parameter(Mandatory,ParameterSetName='Dated')][ValidatePattern('^\d{4}-\d{2}-\d{2}$')][string]$Expires,
 [Parameter(Mandatory,ParameterSetName='Forever')][switch]$Permanent
)
$ErrorActionPreference='Stop'
$store=Join-Path $env:LOCALAPPDATA 'PowerGymPublisher'
$today=[DateTime]::Today
if (!$Permanent -and [datetime]::ParseExact($Expires,'yyyy-MM-dd',[cultureinfo]::InvariantCulture) -lt $today) { throw 'La fecha debe ser hoy o posterior' }
if (!$Customer.Trim()) { throw 'Indica el titular de la licencia' }
$serial=[guid]::NewGuid().ToString('N')
$grant=@{
 product='PowerGym'
 customer=$Customer.Trim()
 device=$Device.ToUpperInvariant()
 issued=$today.ToString('yyyy-MM-dd')
 expires=if ($Permanent){$null}else{$Expires}
 serial=$serial
}
$secret=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes((Join-Path $store 'issuer.dpapi')),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
try {
 $inputData=@{grant=$grant;key=[Convert]::ToBase64String($secret);issuer=(Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot '../src-tauri/issuer.pub')).Trim()} | ConvertTo-Json -Compress
 $code=$inputData | node --input-type=module -e "
 import {readFileSync} from 'node:fs';
 import {createPrivateKey,createPublicKey,sign} from 'node:crypto';
 const {grant,key,issuer}=JSON.parse(readFileSync(0,'utf8'));
 const privateKey=createPrivateKey({key:Buffer.from(Buffer.from(key,'base64').toString(),'base64'),type:'pkcs8',format:'der'});
 if(createPublicKey(privateKey).export({format:'jwk'}).x!==issuer) throw Error('Emisor incorrecto');
 const body=Buffer.from(JSON.stringify(grant)).toString('base64url');
 console.log(body+'.'+sign(null,Buffer.from(body),privateKey).toString('base64url'));"
 if($LASTEXITCODE -or !$code){throw 'No se pudo emitir la licencia'}
 $dir=Join-Path $store 'licenses'
 [IO.Directory]::CreateDirectory($dir) | Out-Null
 $file=Join-Path $dir "$serial.pglic"
 Set-Content -LiteralPath $file -Value $code -Encoding ascii -NoNewline
 Write-Output $file
} finally {[Array]::Clear($secret);$inputData=$null}
