@echo off
setlocal
title School ERP: put back a backup
cd /d "%~dp0"

echo.
echo   Put back a backup
echo   =================

docker compose exec -T supabase-db pg_isready -q >nul 2>&1
if errorlevel 1 (
    echo.
    echo   The server is not running. Run start-school-server.bat first, then this file again.
    goto failed
)

docker compose run --rm --no-deps restore choose
if errorlevel 1 goto failed

echo.
echo   Closing the portal...
docker compose stop tunnel-controller nextjs backup supabase-studio supabase-meta supabase-kong supabase-realtime supabase-storage supabase-rest supabase-auth
docker compose run --rm --no-deps restore apply
set "RESULT=%errorlevel%"

echo.
echo   Opening the portal...
docker compose up -d --no-build
if errorlevel 1 (
    echo   The portal did not open. Run start-school-server.bat.
    goto failed
)
if not "%RESULT%"=="0" goto failed

echo.
echo   Done. Sign in with the accounts and passwords from the time of the backup.
echo   Internet access is off. Turn it on again under Internet gateway.
echo.
pause
exit /b 0

:failed
echo.
pause
exit /b 1
