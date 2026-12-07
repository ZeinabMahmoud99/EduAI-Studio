# EduAI Studio

مشروع تعليمي بسيط باستخدام HTML وCSS وJavaScript وTailwind CSS.

## المميزات
- إنشاء اختبارات MCQ وصح/خطأ من موضوع دراسي.
- تصحيح تلقائي وحساب النتيجة وعرض التفسير.
- إنشاء أنشطة توصيل المصطلحات بالتعريفات.
- إنشاء أنشطة ترتيب الخطوات.
- إنشاء Flashcards تفاعلية.
- اختيار Google Gemini أو OpenRouter والموديل المستخدم.

## التشغيل
1. فك ضغط المشروع.
2. افتح مجلد المشروع في VS Code.
3. شغّل `index.html` باستخدام إضافة Live Server أو أي خادم محلي.
4. اختر مزود الخدمة.
5. أنشئ API Key من أحد الروابط:
   - Gemini: https://aistudio.google.com/apikey
   - OpenRouter: https://openrouter.ai/settings/keys
6. ضع المفتاح واضغط "حفظ المفتاح لهذه الجلسة".
7. اكتب موضوع الدرس وابدأ التوليد.

## الموديلات
- Gemini: `gemini-3.5-flash-lite` و `gemini-3.8-flash` (قد تختلف إتاحة النماذج المجانية وحدودها حسب الحساب والمنطقة).
- OpenRouter: `openrouter/free` أو موديلات مجانية محددة تنتهي بـ `:free`. قد تتغير قائمة الموديلات المجانية.

## ملاحظة أمنية مهمة
هذا Frontend demo فقط، ويستدعي APIs مباشرة من المتصفح. المفتاح ليس آمنًا في تطبيق منشور، حتى عند تخزينه في Session Storage. لا تضع مفتاحًا مهمًا أو مدفوعًا هنا ولا ترفع المفتاح إلى GitHub.

لتحويل المشروع إلى تطبيق قابل للنشر:
- أنشئ Backend صغيرًا (مثل Node.js + Express).
- خزّن المفاتيح في متغيرات بيئة على الخادم.
- اجعل المتصفح يرسل الطلب إلى Backend بدلًا من الاتصال بالمزود مباشرة.
- أضف rate limiting والتحقق من المدخلات وحدود الاستخدام.

## التقنيات
- HTML5
- CSS3
- Vanilla JavaScript
- Tailwind CSS CDN
- Gemini REST API
- OpenRouter Chat Completions API
