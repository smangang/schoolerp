@echo off
setlocal enabledelayedexpansion
title School ERP Local Server Launcher (Windows)
color 0A

echo ============================================================================
echo   SCHOOL MANAGEMENT ERP - LOCAL WINDOWS SERVER LAUNCHER
echo ============================================================================
echo.

:: 1. Check if Docker Desktop is running
docker info >nul 2>&1
if %errorlevel% neq 0 (
    echo [INFO] Docker Desktop is not running. Starting Docker Desktop...
    start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    echo [WAIT] Waiting for Docker engine to initialize (this may take 20-40 seconds)...
    :wait_docker
    timeout /t 5 /nobreak >nul
    docker info >nul 2>&1
    if %errorlevel% neq 0 goto wait_docker
)
echo [OK] Docker engine is ready.
echo.

:: 2. Create required folders if missing
if not exist "supabase\migrations" mkdir "supabase\migrations"
if not exist "backups" mkdir "backups"

:: 3. Detect Windows LAN IPv4 Address for School Wi-Fi access
set "LAN_IP=localhost"
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4 Address"') do (
    set "TEMP_IP=%%a"
    set "TEMP_IP=!TEMP_IP: =!"
    if not "!TEMP_IP!"=="127.0.0.1" (
        set "LAN_IP=!TEMP_IP!"
        goto ip_found
    )
)
:ip_found

:: 4. Start all containers (Next.js + Self-Hosted Supabase + Cloudflare Tunnel)
echo [INFO] Starting School ERP & Local Supabase containers...
docker compose up -d --build

if %errorlevel% neq 0 (
    color 0C
    echo.
    echo [ERROR] Failed to start containers. Check Docker Desktop logs.
    pause
    exit /b 1
)

echo.
echo [WAIT] Waiting 8 seconds for Cloudflare Quick Tunnel to assign temporary URL...
timeout /t 8 /nobreak >nul

:: 5. Extract temporary *.trycloudflare.com URL from container logs if active
set "PUBLIC_URL=Not active yet (check Admin -> Internet Gateway)"
for /f "tokens=*" %%u in ('docker logs school-cloudflared 2^>^&1 ^| findstr /r "https://[a-z0-9-]*\.trycloudflare\.com"') do (
    for %%w in (%%u) do (
        echo %%w | findstr /c:"trycloudflare.com" >nul && set "PUBLIC_URL=%%w"
    )
)

echo ============================================================================
echo   SERVER IS LIVE!
echo ============================================================================
echo   1. Local PC Access      : http://localhost:3000
echo   2. School Wi-Fi (LAN)   : http://!LAN_IP!:3000
echo   3. Supabase Studio (DB) : http://localhost:3001
echo   4. Public Temp URL      : !PUBLIC_URL!
echo ============================================================================
echo.
echo Opening School ERP Admin Portal in your browser...
start http://localhost:3000

echo Press any key to view live server logs (or close this window; server stays running in background).
pause >nul
docker compose logs -f nextjs cloudflared-supervisor
