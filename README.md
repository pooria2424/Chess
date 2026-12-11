# شطرنج Staunton — Cloudflare Pages

این مخزن نسخهٔ آمادهٔ اتصال به Cloudflare Pages را در پوشهٔ `site/` دارد. فایل `_worker.js` در همان پوشه، Pages Advanced Mode را فعال می‌کند؛ فایل‌های بازی و Three.js نیز محلی هستند. برای اجرا نیازی به Wrangler، GitHub Actions، نصب بسته یا CDN خارجی نیست.

## اتصال مخزن به Cloudflare Pages

1. در Cloudflare Dashboard به **Workers & Pages → Create application → Pages → Connect to Git** بروید و مخزن عمومی `pooria2424/Chess` را انتخاب کنید.
2. شاخهٔ Production را `main` بگذارید. Framework را **None** انتخاب کنید و تنظیمات build را این‌طور وارد کنید:
   - **Build command:** خالی / None (بدون دستور build)
   - **Build output directory:** `site`
   - **Root directory:** ریشهٔ مخزن (پیش‌فرض)
3. Deploy را اجرا کنید. Pages فایل‌های `site/` را به‌عنوان Advanced Mode منتشر می‌کند.
4. یک D1 database خالی از داشبورد بسازید. در پروژهٔ Pages به **Settings → Functions → D1 database bindings** بروید و آن را با **Variable name** دقیق `CHESS_DB` متصل کنید.
5. پس از ذخیرهٔ binding، از بخش Deployments یک deployment جدید بسازید تا Worker به D1 دسترسی داشته باشد.

نیازی به اجرای SQL نیست؛ برنامه جدول اتاق‌ها را در نخستین درخواست آنلاین ایجاد می‌کند.

## بازی

بازی شامل حالت هوش مصنوعی، بازی آنلاین دونفره با کد اتاق ۱۰رقمی، چت، و انتخاب محلی تم و نمای ۲بعدی/۳بعدی است. حرکت‌ها در Worker با موتور شطرنج اعتبارسنجی می‌شوند. همگام‌سازی آنلاین با polling حدود ۱٫۱ ثانیه‌ای انجام می‌شود، نه WebSocket؛ این روش با انتشار پنلی Pages + D1 سازگار است. چت آخرین ۸۰ پیام را نگه می‌دارد و هر اتاق پس از ۱۲ ساعت بی‌فعالیتی منقضی می‌شود.

Cloudflare account binding یا deployment واقعی در این مخزن تنظیم نشده است؛ مراحل افزودن D1 و Deploy را در داشبورد همان حساب انجام دهید.
