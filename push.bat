@echo off
chcp 65001 >nul
setlocal

rem ===========================================================================
rem  Monopoly - GitHub'a gonderme betigi
rem
rem  Kullanim:
rem     push.bat "commit mesaji"     mesaji dogrudan verir
rem     push.bat                     mesaji sorar
rem
rem  Gonderdikten sonra sunucu yeni surumu kendisi alip yayina alir.
rem ===========================================================================

cd /d "%~dp0"
set "PATH=C:\Program Files\Git\cmd;%PATH%"

set "MESAJ=%~1"
if not defined MESAJ set /p "MESAJ=Commit mesaji: "
if not defined MESAJ (
  echo HATA: Commit mesaji bos olamaz.
  exit /b 1
)

echo.
echo === Degisen dosyalar ===
git status --short
echo.

git add -A
if errorlevel 1 goto :hata

rem git diff --cached --quiet : fark VARSA 1, yoksa 0 dondurur.
rem Yeni degisiklik yoksa commit atlanir ama islem DURMAZ: daha once
rem commit'lenip gonderilememis bir sey olabilir, o da bu kosuda gitsin.
git diff --cached --quiet
if errorlevel 1 (
  git commit -m "%MESAJ%"
  if errorlevel 1 goto :hata
) else (
  echo Yeni bir degisiklik yok - varsa bekleyen commit'ler gonderilecek.
)

echo.
echo === Uzak depodaki degisiklikler aliniyor ===
git pull --rebase origin main
if errorlevel 1 goto :hata

echo.
echo === GitHub'a gonderiliyor ===
git push origin main
if errorlevel 1 goto :hata

echo.
echo TAMAM. Sunucu en gec 5 dakika icinde yeni surumu yayina alir.
echo Oyun: https://dev1a.ixirhost.com/~mehmetdo/
goto :son

:hata
echo.
echo ISLEM BASARISIZ - yukaridaki hata mesajina bakin.
pause
endlocal
exit /b 1

:son
pause
endlocal
exit /b 0
