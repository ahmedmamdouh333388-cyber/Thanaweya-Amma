# Thanaweya Amma C++ Project

## ملفات مطلوبة قبل التجميع (Compile)
للتجميع مباشرة باستخدام `g++` بدون تثبيت مكتبات خارجية معقدة، ضع الملفين التاليين في نفس مجلد المشروع:
1. `crow.h` (من مستودع Crow C++ microframework).
2. `json.hpp` (من مستودع `nlohmann/json` single-header).

## أمر التجميع والتشغيل
```bash
g++ main.cpp -o thanaweya_server -std=c++17 -pthread
./thanaweya_server
```
ثم افتح المتصفح على: `http://localhost:8080`
