@echo off
set PATH=C:\Program Files\nodejs;%PATH%
echo ==============================================
echo       Monopoly Projesi Baslatiliyor...
echo ==============================================

echo [1/2] Backend Sunucusu Baslatiliyor (Port 3001)...
cd backend
start cmd /k "node index.js"
cd ..

echo [2/2] Frontend Sunucusu Baslatiliyor (Vite)...
cd frontend
start cmd /k "npm run dev"
cd ..

echo.
echo ==============================================
echo Oyun basariyla baslatildi! 
echo Biri sunucu (backend) digeri arayuz (frontend) olmak uzere iki adet siyah ekran (konsol) acildi.
echo Lutfen o ekranlari kapatmayin.
echo.
echo 1) Kendi bilgisayarinizdan oynamak icin tarayıcınızda su adrese gidin:
echo    http://localhost:5173
echo.
echo 2) Babanizin / Evdeki baska bir bilgisayarin veya telefonun baglanmasi icin:
echo    Acilan "npm run dev" siyah penceresinde "Network:" karsisinda yaza IP adresini
echo    (Ornegin: http://192.168.1.XX:5173 ) babanizin tarayicisina yazin!
echo ==============================================
pause
