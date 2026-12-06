# ملف التصوير — Dentera Imaging

نظام ملف حالات التقويم داخل موقع دنتيرا: صور كل زيارة، والأشعة، والمسح ثلاثي الأبعاد، والنماذج الدراسية، ومنشورات قبل وبعد، وتقرير الحالة PDF. كل الملفات تُحفظ في Google Drive دنتيرا المربوط بالموقع.

## الإعداد (مرة واحدة) — لوحة التحكم ← ملف التصوير

1. **المجلد**: أنشئ مجلداً في Drive الحساب المربوط بالموقع (مثل «Dentera Imaging») والصق رابطه ← «ربط المجلد». داخله يُنشأ مجلد «المرضى» تلقائياً.
2. **الأطباء والمساعدون**: أضف كل شخص باسمه ودوره ← «إضافة وإنشاء رمز». الرمز يظهر **مرة واحدة**؛ انسخه وسلّمه للشخص بنفسك. نسي رمزه؟ «رمز جديد» (القديم يتوقف فوراً). إلغاء «مفعّل» يوقف دخوله.
3. **الرابط السري**: `dentera.com.sa/imaging/<مفتاح>` — لا يظهر في الموقع ولا في محركات البحث، وأي رابط آخر يعطي «الصفحة غير موجودة». «تجديد الرابط» يوقف الرابط القديم وكل الجلسات.
4. **حفظ الأصل** (اختياري): يُبقي ملفات المسح الأصلية بجانب المضغوطة.

## الاستخدام

- **المرضى**: تبويبا «علاج» و«استشارات» (ينتقل المريض إلى العلاج مع أول زيارة «سجلات»)، بحث، تصفية بالحالة والفرع، ترتيب، أنواع الحالات (تصفية + وسم + إضافة نوع)، و«استيراد» قائمة مرضى من Excel/CSV (رقم الملف والاسم، واختيارياً الطبيب والفرع والجنس).
- **ملف المريض**: الحالة وتاريخها (اضغط لتغييرها)، تعديل، حذف (بكتابة رقم الملف؛ يذهب إلى سلة Drive 30 يوماً)، «تصدير ملف المريض» (zip)، و«إخفاء التفاصيل» عند مشاركة الشاشة.
- **الزيارات**: إضافة، التنقل بين الزيارات، تعديل، حذف، وطي القائمة.
- **الرفع بالسحب والإفلات**: أفلت عدة ملفات على الزيارة فتُفرز تلقائياً: الأشعة (رمادية؛ العريضة بانوراما) إلى خانتيها، والصور في الخانات الفارغة بترتيب التصوير (حسب وقت الالتقاط أو الاسم)، والمسح إلى تبويب المسح، والباقي «غير مصنف». أفلت صورة على خانة لتضعها فيها، واسحب صورة إلى خانة أخرى للتبديل. على الجهاز اللوحي: قائمة «نقل إلى خانة…».
- **الخانة**: عرض بالحجم الكامل (تكبير/تحريك/أسهم)، استبدال، تدوير 90°، قلب أفقي، حذف.
- **المسح ثلاثي الأبعاد**: STL / PLY / OBJ، يُضغط في المتصفح (Draco) قبل الرفع؛ عارض بزوايا جاهزة، ألوان الماسح أو جبس، تصدير صورة، تنزيل STL.
- **النماذج الدراسية**: فور وجود مسح علوي وسفلي (مسجلين في وضع الإطباق) تُبنى تلقائياً على قواعد تقويمية ـ مغلقة وصالحة للطباعة ـ وتُنزّل STL.
- **إنشاء منشور**: قبل وبعد أو صورة واحدة، محاذاة بالسحب، مقاسات منشور/ستوري/موقع، إطار وشعار دنتيرا، ولا يُصدَّر إلا بعد تأكيد موافقة المريض الكتابية.
- **تقرير PDF**: معاينة الصفحات ثم التنزيل، ويُحفظ نسخة في مجلد «تقارير» للزيارة.
- **من يرى ماذا**: الطبيب يرى مرضاه فقط (والمريض الجديد يُسجَّل باسمه)، والمساعد يرى مرضى الأطباء المحددين له في لوحة التحكم، و«المدير» يرى الجميع. قائمة «الطبيب» تأتي من الأشخاص في لوحة التحكم. التحقق في الخادم، فلا يصل أحد إلى مريض أو ملف خارج صلاحيته ولو بالرابط المباشر.
- **الاسم بالإنجليزية**: لكل شخص في لوحة التحكم خانة اختيارية للاسم بالإنجليزية، تظهر في الصفحات والتقارير الإنجليزية مكان الاسم العربي.
- **English**: نفس الرابط بالإنجليزية على `/en/imaging/<key>` (أو زر اللغة في الشريط الجانبي). المنشورات والتقارير تخرج بلغة الواجهة، وأسماء المجلدات في Drive تبقى بالعربية.

## الخصوصية

- بيانات المرضى في Drive دنتيرا فقط؛ لا تُرسل لأي خدمة أخرى، ولا ذكاء اصطناعي خارجي.
- رموز الدخول محفوظة مشفّرة (scrypt) ولا يمكن قراءتها؛ الجلسة 12 ساعة؛ المحاولات الخاطئة المتكررة تُبطّأ.
- الكود في المستودع لا يحوي أي بيانات مرضى ولا مفاتيح.

## مؤجَّل

- **التحليل السيفالومتري** (بطلب العيادة): الحسابات جاهزة ومختبرة في `lib/imaging/ceph/`، والمعدلات الطبيعية تحتاج مراجعة أخصائي التقويم قبل الاستخدام السريري.
- **التحديد التلقائي لنقاط السيفالومتري** (المرحلة 9).

---

## English

Dentera Imaging is an orthodontic case record inside the Dentera site. It holds visit photos, X-rays, 3D scans, automatic study models, before/after posts and PDF case reports. Everything is stored in the clinic's connected Google Drive.

**Setup:**
1. In **Control Panel → ملف التصوير**, link a Drive folder.
2. Add each person; their access code is shown once.
3. Share the secret link `/imaging/<key>` (English: `/en/imaging/<key>`, or the language button in the side rail; same key and codes).

**Who sees which patients:** a doctor sees only their own patients (new ones are filed under them); an assistant sees the patients of the doctors ticked for them in the control panel; a manager sees everyone. The doctor list comes from the people in the control panel. It's enforced on the server for every read and write, file downloads included.

**Drive layout:**
- Folders follow `المرضى/{file no} - {name}/{date} - {visit type}/{صور|أشعة|غير مصنف|مسح|نماذج دراسية|تحليل|تقارير}`.
- Every item carries private `appProperties` labels, and the app finds things by those labels, so renaming in Drive is safe.
- Every save checks Drive's version, so another person's change is never silently overwritten.

**Development:**
- `npm test` runs Vitest: the Drive store on an in-memory Drive, Draco round trip, study models, and the ceph geometry.
- `npm run test:e2e` runs the Playwright smoke tests (Arabic and English) against the local sample record.
- English texts live in `lib/imaging/en.ts`, keyed by the Arabic text passed to `tr()` (`lib/imaging/lang.ts`).
- The empty-slot drawings are `public/imaging/slots/*.svg`: most from Servier Medical Art (CC BY 3.0, credits in `public/imaging/slots/CREDITS.txt`), recoloured with `scripts/imaging-slots/extract.cjs`; the intraoral views and the OPG are drawn for Dentera.
- Locally, `/imaging/<key>?local=1` uses `LocalRepo` (IndexedDB) and offers «بيانات تجريبية». This mode is never available on the live site.

**Postponed:**
- Ceph analysis (the math is done and tested; the norms need an orthodontist's review).
- Automatic landmarks (phase 9).
