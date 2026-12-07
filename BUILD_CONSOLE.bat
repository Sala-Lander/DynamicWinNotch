@echo off
rem Builds only the dev console (devconsole.exe), not the app.
rem It talks to the running notch-island.exe, so start the app first.
cd /d "%~dp0"
cargo build --release --target x86_64-pc-windows-msvc --bin devconsole
echo.
echo devconsole.exe is in target\x86_64-pc-windows-msvc\release\
pause
