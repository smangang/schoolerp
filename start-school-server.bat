@echo off
setlocal
title School ERP server
cd /d "%~dp0"

echo.
echo   School ERP server
echo   =================
echo.

rem --- 1. Docker Desktop ------------------------------------------------------
where docker >nul 2>&1
if errorlevel 1 (
    echo   Docker Desktop is not installed.
    echo   Install it from https://www.docker.com/products/docker-desktop/ and run this file again.
    goto failed
)

docker info >nul 2>&1
if not errorlevel 1 goto docker_ready

echo   Starting Docker Desktop. This can take a minute or two...
rem Docker Desktop can be installed for everyone or for one Windows user.
set "DOCKER_APP=%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
if not exist "%DOCKER_APP%" set "DOCKER_APP=%LOCALAPPDATA%\Programs\DockerDesktop\Docker Desktop.exe"
start "" "%DOCKER_APP%"
set /a TRIES=0

:wait_docker
timeout /t 5 /nobreak >nul
docker info >nul 2>&1
if not errorlevel 1 goto docker_ready
set /a TRIES+=1
if %TRIES% lss 48 goto wait_docker
echo   Docker Desktop did not start within 4 minutes. Open it from the Start menu,
echo   follow anything it asks, and run this file again.
goto failed

:docker_ready
echo   [OK] Docker is running

rem --- 2. Secrets for this school, first run only ------------------------------
if exist ".env" goto env_ready
echo   First run: creating secret keys for this school...
docker run --rm -v "%cd%:/work" -w /work node:22-alpine node scripts/init-env.mjs
if errorlevel 1 (
    echo   The keys could not be created. The first run needs an internet connection.
    goto failed
)
echo   Keep a copy of the .env file somewhere safe. The database cannot be opened without it.

:env_ready

rem --- 3. Start ---------------------------------------------------------------
echo   Starting the server. The first run downloads about 1.5 GB and can take a while...
docker compose build --quiet
if not errorlevel 1 goto start_containers

rem With no internet the build cannot check for updates. Use the last version built.
docker image inspect school-erp-web school-erp-tunnel-controller school-erp-backup >nul 2>&1
if errorlevel 1 (
    echo   The server could not be built. The first run needs an internet connection.
    goto failed
)
echo   Could not check for updates, so the version already on this PC is used.

:start_containers
docker compose up -d --no-build
if errorlevel 1 (
    echo.
    echo   The server did not start. The messages above say which part failed.
    echo   For details run:  docker compose logs
    goto failed
)

rem --- 4. Addresses -------------------------------------------------------------
rem The adapter that has a gateway is the real network, not a WSL or Docker one.
set "LAN_IP="
for /f "usebackq delims=" %%a in (`powershell -NoProfile -Command "(Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | Select-Object -First 1).IPv4Address.IPAddress"`) do if not defined LAN_IP set "LAN_IP=%%a"

set "PUBLIC_URL="
for /f "usebackq delims=" %%u in (`docker compose exec -T supabase-db psql -U postgres -tAc "select active_public_url from system_settings where online_access_enabled"`) do set "PUBLIC_URL=%%u"

echo.
echo   The server is running. You can close this window.
echo.
echo   On this PC          http://localhost:3000
if defined LAN_IP echo   On school Wi-Fi     http://%LAN_IP%:3000
if defined PUBLIC_URL (
    echo   On the internet     %PUBLIC_URL%
) else (
    echo   On the internet     See Internet gateway in the portal
)
echo   Database admin      http://localhost:3001  (this PC only)
echo.
start "" http://localhost:3000
pause
exit /b 0

:failed
echo.
pause
exit /b 1
