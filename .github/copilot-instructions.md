# Local Backup Instructions

- The local backup directory is `C:\Users\wdoman\Desktop\apdf-app-backups`.
- When the user says "احفظ نسخة احتياطية" or "خذ نسخة احتياطية", immediately run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\backup-local.ps1` from the project root and report the created folder path.
- When the user says "اعرض النسخ الاحتياطية", list the `backup-*` folders in the backup directory and show each folder's date and description from `backup-info.txt`.
- When the user says "استعد نسخة احتياطية", first show the available backups with their dates and descriptions. Ask which backup to restore and require explicit confirmation before overwriting any current project files. Never overwrite files before that confirmation.