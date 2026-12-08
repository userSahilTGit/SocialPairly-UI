<#
.SYNOPSIS
  Mark resolved New defects as Resolved in Azure Boards and upload test screenshots as comments.

.DESCRIPTION
  Uses screenshots from Downloads\defectnew1-resolved-ss\{id}.png
  Auth: set $env:AZURE_DEVOPS_EXT_PAT (or ADO_PAT) to a PAT with Work Items (Read & Write).

.EXAMPLE
  $env:AZURE_DEVOPS_EXT_PAT = '<pat>'
  powershell -File scripts/ado-resolve-with-screenshots.ps1
#>
$ErrorActionPreference = 'Stop'
$org = 'https://dev.azure.com/ARAAAH'
$project = 'socialPairly'
$shotDir = Join-Path $env:USERPROFILE 'Downloads\defectnew1-resolved-ss'
$ids = @(1648, 1645, 1642, 1641, 1636, 1634, 1632, 1629, 1626, 1622, 1621, 1620, 1574)

$token = $env:AZURE_DEVOPS_EXT_PAT
if (-not $token) { $token = $env:ADO_PAT }
if (-not $token) { throw 'Set AZURE_DEVOPS_EXT_PAT (or ADO_PAT) to a PAT with Work Items read/write.' }

$auth = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes(':' + $token))
$jsonHeaders = @{
  Authorization = "Basic $auth"
  Accept        = 'application/json'
  'Content-Type' = 'application/json'
}
$binHeaders = @{
  Authorization  = "Basic $auth"
  Accept         = 'application/json'
  'Content-Type' = 'application/octet-stream'
}
$patchHeaders = @{
  Authorization  = "Basic $auth"
  Accept         = 'application/json'
  'Content-Type' = 'application/json-patch+json'
}

$probe = Invoke-RestMethod -Uri "$org/$project/_apis/wit/workitems/1648?api-version=7.1" -Headers $jsonHeaders
Write-Host ("Auth OK. WI 1648 current state=" + $probe.fields.'System.State')

$results = @()
foreach ($id in $ids) {
  $png = Join-Path $shotDir "$id.png"
  if (-not (Test-Path $png)) {
    $results += [pscustomobject]@{ id = $id; ok = $false; error = 'missing png' }
    continue
  }
  try {
    $bytes = [System.IO.File]::ReadAllBytes($png)
    $attach = Invoke-RestMethod -Uri "$org/$project/_apis/wit/attachments?fileName=$id.png&api-version=7.1" `
      -Method Post -Headers $binHeaders -Body $bytes
    $attachUrl = $attach.url
    Write-Host "Uploaded $id.png"

    $commentText = @"
Verified fixed on feature/defectnew1 (live test $((Get-Date).ToString('yyyy-MM-dd'))).

Test evidence screenshot: $id.png

![test evidence]($attachUrl)
"@
    $commentBody = @{ text = $commentText } | ConvertTo-Json -Depth 5
    Invoke-RestMethod -Uri "$org/$project/_apis/wit/workItems/$id/comments?api-version=7.1-preview.4" `
      -Method Post -Headers $jsonHeaders -Body $commentBody | Out-Null

    $patch = @(
      @{ op = 'add'; path = '/fields/System.State'; value = 'Resolved' }
      @{ op = 'add'; path = '/fields/System.History'; value = "Marked Resolved after live verification. Test screenshot $id.png uploaded." }
      @{
        op    = 'add'
        path  = '/relations/-'
        value = @{
          rel        = 'AttachedFile'
          url        = $attachUrl
          attributes = @{ comment = "Live test evidence $id.png" }
        }
      }
    ) | ConvertTo-Json -Depth 8

    try {
      Invoke-RestMethod -Uri "$org/$project/_apis/wit/workitems/${id}?api-version=7.1" `
        -Method Patch -Headers $patchHeaders -Body $patch | Out-Null
    } catch {
      $patch2 = @(
        @{ op = 'add'; path = '/fields/System.State'; value = 'Resolved' }
        @{ op = 'add'; path = '/fields/System.History'; value = "Marked Resolved after live verification. Test screenshot $id.png uploaded." }
      ) | ConvertTo-Json -Depth 6
      Invoke-RestMethod -Uri "$org/$project/_apis/wit/workitems/${id}?api-version=7.1" `
        -Method Patch -Headers $patchHeaders -Body $patch2 | Out-Null
    }

    $wi = Invoke-RestMethod -Uri "$org/$project/_apis/wit/workitems/${id}?api-version=7.1" -Headers $jsonHeaders
    $results += [pscustomobject]@{ id = $id; ok = $true; state = $wi.fields.'System.State' }
    Write-Host ("OK $id -> " + $wi.fields.'System.State')
  } catch {
    $results += [pscustomobject]@{ id = $id; ok = $false; error = $_.Exception.Message }
    Write-Host ("FAIL $id : " + $_.Exception.Message)
  }
}

$results | Format-Table -AutoSize
Write-Host ("DONE ok=$($results.Where({ $_.ok }).Count) fail=$($results.Where({ -not $_.ok }).Count)")
