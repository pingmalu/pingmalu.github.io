@echo off
cd /d "%~dp0"
ruby _preview.rb
if errorlevel 1 pause
