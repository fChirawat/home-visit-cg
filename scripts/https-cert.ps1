# Makes a self-signed certificate for the dev HTTPS proxy (scripts/https-proxy.mjs) so phones on the same Wi-Fi
# can open the app over https — browsers only allow GPS (navigator.geolocation) on https or localhost.
# Covers localhost + every IPv4 address of this PC. Re-run it when the Wi-Fi IP changes.
# Writes .cert/dev.pfx (+ .cert/pass.txt); the certificate is removed from the Windows store right after export.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root '.cert'
New-Item -ItemType Directory -Force $dir | Out-Null
$ips = Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '169.254.*' } | ForEach-Object { $_.IPAddress }
$san = (@('DNS=localhost') + ($ips | ForEach-Object { "IPAddress=$_" })) -join '&'
$cert = New-SelfSignedCertificate -Subject 'CN=home-visit-dev' -CertStoreLocation 'Cert:\CurrentUser\My' `
  -KeyExportPolicy Exportable -NotAfter (Get-Date).AddYears(1) `
  -TextExtension @("2.5.29.17={text}$san", '2.5.29.37={text}1.3.6.1.5.5.7.3.1')
$pass = [guid]::NewGuid().ToString('N')
Export-PfxCertificate -Cert $cert -FilePath (Join-Path $dir 'dev.pfx') -Password (ConvertTo-SecureString $pass -AsPlainText -Force) | Out-Null
Set-Content -Path (Join-Path $dir 'pass.txt') -Value $pass -NoNewline -Encoding ascii
Remove-Item "Cert:\CurrentUser\My\$($cert.Thumbprint)"
Write-Output ("certificate for: localhost, " + ($ips -join ', '))
