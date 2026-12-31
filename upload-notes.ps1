# CTET Paper 1 Notes private upload.
# Pehle Vercel dashboard -> Storage -> Blob -> BLOB_READ_WRITE_TOKEN copy karo,
# fir is file ka naam PowerShell me HAATH SE type karke chalao: .\upload-notes.ps1
# (Command copy karoge to clipboard ka token ud jayega.)
$token = (Get-Clipboard -Raw).Trim()
if (-not $token -or $token.Length -lt 20) {
  Write-Host "Clipboard me token nahi hai. Pehle Vercel se BLOB_READ_WRITE_TOKEN copy karo."
  exit 1
}
$env:BLOB_READ_WRITE_TOKEN = $token
node scripts/uploadNotesToBlob.mjs
Remove-Item Env:BLOB_READ_WRITE_TOKEN -ErrorAction SilentlyContinue
