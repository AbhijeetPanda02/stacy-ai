# Creates (or updates) the weekly Windows task that backs up Stacy's data. No admin rights needed.
# Run: powershell -ExecutionPolicy Bypass -File scripts\schedule-backup.ps1      Remove: Unregister-ScheduledTask "Stacy weekly backup"
$root = Split-Path $PSScriptRoot -Parent
$node = (Get-Command node).Source
$action = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\conhost.exe" -WorkingDirectory $root `
  -Argument "--headless `"$node`" --env-file=.env.local scripts\backup-data.mjs --auto"
$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 12:00
# If the laptop was off on Sunday, it runs as soon as it's on and online again.
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 15)
Register-ScheduledTask -TaskName "Stacy weekly backup" -Description "Saves Stacy's memories to Documents\Stacy-backups" -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Get-ScheduledTaskInfo "Stacy weekly backup" | Select-Object TaskName, NextRunTime
