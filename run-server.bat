@echo off
chcp 65001 >nul
title حارس الطلبات - خادم التأكيد
cd /d "%~dp0"
echo.
echo  حارس الطلبات — خادم التأكيد (رابط الزبون)
echo  افتح:  http://127.0.0.1:8787
echo  اترك هذه النافذة مفتوحة. للرابط العام استعمل نفق Serveo/Cloudflare
echo  أو انشر مجلد server على أي استضافة Node (Render/Railway/Fly).
echo.
node server\server.js
pause
