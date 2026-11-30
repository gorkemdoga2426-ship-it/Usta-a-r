@echo off
chcp 65001 >nul
color 0A
title Usta Cagir - Tum Uygulamalar Baslatiliyor

echo ============================================
echo    USTA CAGIR - TUM SITEM BASLATILIYOR
echo ============================================
echo.

REM Kendi klasorune gec
cd /d "%~dp0"

REM ============================================
REM 1. PostgreSQL Servisini Baslat
REM ============================================
echo [1/5] PostgreSQL servisi kontrol ediliyor...
net start | findstr /i "postgres" >nul
if %errorlevel%==0 (
    echo    OK! PostgreSQL zaten calisiyor.
) else (
    echo    PostgreSQL kapali, baslatiliyor...
    net start postgresql-x64-16 2>nul
    if %errorlevel% neq 0 (
        net start postgresql-x64-15 2>nul
        if %errorlevel% neq 0 (
            net start postgresql-x64-14 2>nul
        )
    )
)
echo.

REM ============================================
REM 2. Backend (Port 5000)
REM ============================================
echo [2/5] Backend baslatiliyor (Port 5000)...
start "BACKEND - Port 5000" cmd /k "color 0B && cd /d "%~dp0backend" && npm run dev"
timeout /t 3 /nobreak >nul
echo    OK!
echo.

REM ============================================
REM 3. Musteri App (Port 3000)
REM ============================================
echo [3/5] Musteri App baslatiliyor (Port 3000)...
start "MUSTERI APP - Port 3000" cmd /k "color 0E && cd /d "%~dp0musteri-app" && npm start"
timeout /t 2 /nobreak >nul
echo    OK!
echo.

REM ============================================
REM 4. Usta App (Port 3002)
REM ============================================
echo [4/5] Usta App baslatiliyor (Port 3002)...
start "USTA APP - Port 3002" cmd /k "color 0C && cd /d "%~dp0usta-app" && npm start"
timeout /t 2 /nobreak >nul
echo    OK!
echo.

REM ============================================
REM 5. Admin App (Port 3003)
REM ============================================
echo [5/5] Admin App baslatiliyor (Port 3003)...
start "ADMIN APP - Port 3003" cmd /k "color 0D && cd /d "%~dp0admin-app" && npm start"
timeout /t 2 /nobreak >nul
echo    OK!
echo.

echo ============================================
echo    TUM SITEM CALISIYOR!
echo ============================================
echo.
echo    Uygulamalar:
echo    [BACKEND]    http://localhost:5000
echo    [MUSTERI]    http://localhost:3000
echo    [USTA]       http://localhost:3002
echo    [ADMIN]      http://localhost:3003
echo.
echo    Tarayicini ac ve dene knk!
echo.
echo    Durdurmak icin:
echo    - Her pencereyi ayri ayri kapat
echo    - VEYA bu ana pencerede CTRL+C bas
echo.
pause