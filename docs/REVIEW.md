# دليل المراجعة: تشغيل التطبيقين (mock و dev)

كل الأوامر تُنسخ كما هي. المسار الجذر: `/Users/basimabusnaimeh/niche-ecommerce`.
المتطلبات: Node (النسخة في `niche-backend/.nvmrc`)، و pnpm، و npm.

## 0. التثبيت (مرة واحدة)

```bash
cd /Users/basimabusnaimeh/niche-ecommerce
pnpm install --fetch-timeout 600000
```

## 1. وضع mock (بدون backend، بيانات وهمية)

يعرض كل الشاشات والحالات (عادي، فارغ، خطأ، بطيء) بدون أي اتصال بالخادم.

### متجر الزبون: http://localhost:3000/ar

```bash
cd /Users/basimabusnaimeh/niche-ecommerce/niche-customer
pnpm dev:mock
```

### لوحة الأدمن: http://localhost:3200/ar

```bash
cd /Users/basimabusnaimeh/niche-ecommerce/niche-admin
pnpm dev:mock
```

- دخول الأدمن في mock: البريد `owner@example.test` وكلمة المرور `mock-password`. يمكن التبديل إلى `/en`.
- دخول الزبون في mock: أي رقم أردني صالح (رقم جديد يفتح التسجيل)، والرمز `123456`. رقم ينتهي بـ `0000` يُظهر حالة تجاوز حد الرموز.
- للتبديل بين اللغة والثيم استخدم أدوات الترويسة.
- لتجربة نسخة الإنتاج من mock: `pnpm build:mock` ثم `pnpm start` داخل المجلد نفسه.

## 2. وضع dev (backend حقيقي ببيانات تجريبية)

### 2.1 تشغيل البنية التحتية (MongoDB وRedis وTypesense)

```bash
cd /Users/basimabusnaimeh/niche-ecommerce/niche-backend
npm install
npm run infra:start
npm run infra:status
```

### 2.2 تشغيل نسختين من الـ backend ببيانات تجريبية

```bash
cd /Users/basimabusnaimeh/niche-ecommerce/niche-backend
npm run dev:seeded -- customer
npm run dev:seeded -- admin
```

- نسخة الزبون: http://localhost:3110/api/v1 (قاعدة `niche_dev_seeded_customer`).
- نسخة الأدمن: http://localhost:3111/api/v1 (قاعدة `niche_dev_seeded_admin`).
- التحقق: `curl -s http://localhost:3110/api/v1/health` و `curl -s http://localhost:3111/api/v1/health`.
- حالة/إيقاف/إعادة تعبئة: `npm run dev:seeded:status -- customer`، `npm run dev:seeded:stop -- customer`، `npm run dev:seeded:reseed -- customer` (وكذلك `admin`).
- ملاحظة: يحتاج الأمر ملف `niche-backend/.env` (انسخه من `.env.example` وعدّل القيم المحلية). حساب الأدمن مأخوذ من `ADMIN_SEED_EMAIL` و `ADMIN_SEED_PASSWORD` فيه.

### 2.3 تشغيل متجر الزبون على الـ backend الحقيقي

```bash
cd /Users/basimabusnaimeh/niche-ecommerce/niche-customer
cp .env.dev.example .env.dev
```

افتح `.env.dev` وغيّر السطر `NEXT_PUBLIC_API_BASE_URL` إلى:

```
NEXT_PUBLIC_API_BASE_URL=http://localhost:3110
```

ثم:

```bash
pnpm dev
```

افتح http://localhost:3000/ar . تسجيل الدخول: الهاتف `+962799000001` (حتى `+962799000005`) والرمز `123456`. اطلب الرمز قبل كل محاولة دخول (الرمز لمرة واحدة).

### 2.4 تشغيل لوحة الأدمن على الـ backend الحقيقي

```bash
cd /Users/basimabusnaimeh/niche-ecommerce/niche-admin
cp .env.dev.example .env.dev
```

افتح `.env.dev` وغيّر السطر `NEXT_PUBLIC_API_BASE_URL` إلى:

```
NEXT_PUBLIC_API_BASE_URL=http://localhost:3111
```

ثم:

```bash
pnpm dev
```

افتح http://localhost:3200/ar وسجّل الدخول بـ `ADMIN_SEED_EMAIL` و `ADMIN_SEED_PASSWORD` من `niche-backend/.env`.

## 3. الاختبارات

```bash
cd /Users/basimabusnaimeh/niche-ecommerce
pnpm lint && pnpm typecheck
pnpm --filter "./niche-*" test                 # وحدات + تغطية 100%
pnpm -r build:mock                              # مطلوب قبل Playwright
pnpm --filter "./niche-*" exec playwright test  # واجهات (ar/en، جوال/سطح مكتب، فاتح/داكن)
pnpm test:mock-exclusion                        # يفشل لو دخل mock إلى build الإنتاج
pnpm test:secrets                               # فحص الأسرار
```

اختبارات التكامل على الـ backend الحقيقي (تتطلب الخطوة 2.2):

```bash
cd /Users/basimabusnaimeh/niche-ecommerce/niche-customer
BACKEND_URL=http://localhost:3110 pnpm test:integration
cd ../niche-admin
BACKEND_URL=http://localhost:3111 ADMIN_SEED_EMAIL=<البريد> ADMIN_SEED_PASSWORD=<كلمة المرور> pnpm test:integration
```


الأداء: `pnpm test:perf` داخل كل تطبيق.

## 4. البناء

```bash
cd /Users/basimabusnaimeh/niche-ecommerce/niche-customer   # أو niche-admin
cp .env.prod.example .env.prod      # عدّل القيم الحقيقية، ولا ترفع الملف
pnpm build:node                      # خادم Node القياسي
pnpm cf:build                        # Cloudflare (OpenNext)
rm .env.prod
```

لا يوجد نشر في هذا الدليل. النشر يحتاج موافقتك (انظر `docs/deployment.md`).
