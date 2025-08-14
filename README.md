# WhatsApp Baileys Server

خادم WhatsApp متكامل باستخدام مكتبة Baileys مع واجهة ويب جميلة وAPI كامل لإدارة الجلسات.

## المميزات

- ✅ إدارة جلسات متعددة للواتساب
- ✅ واجهة ويب جميلة بتصميم شبيه للواتساب
- ✅ API كامل مع نظام التوكن
- ✅ إعادة الاتصال التلقائي
- ✅ تحديثات مباشرة باستخدام Socket.IO
- ✅ نظام حماية بكلمة مرور
- ✅ دعم إرسال الرسائل والملفات
- ✅ مصمم للعمل على الاستضافة المشتركة

## متطلبات النظام

- Node.js 16.0.0 أو أحدث
- npm أو yarn

## التثبيت

1. **تثبيت المكتبات:**
```bash
npm install
```

2. **تكوين الإعدادات:**
قم بتعديل ملف `.env` وغيّر القيم التالية:
```env
# كلمة مرور الواجهة الويب
WEB_PASSWORD=your-secure-password

# توكن API
API_TOKEN=your-secure-api-token

# مفتاح JWT
JWT_SECRET=your-jwt-secret-key

# منفذ الخادم
PORT=3000
```

3. **تشغيل الخادم:**
```bash
# للتطوير
npm run dev

# للإنتاج
npm start
```

## الاستخدام

### الواجهة الويب

1. افتح المتصفح وانتقل إلى: `http://localhost:3000`
2. أدخل كلمة المرور المحددة في `.env`
3. انقر على "إنشاء جلسة جديدة" وأدخل معرف الجلسة
4. امسح رمز QR بتطبيق الواتساب
5. ستصبح الجلسة متصلة ومتاحة للاستخدام

### API Endpoints

جميع طلبات API تتطلب إضافة التوكن في الهيدر:
```
Authorization: Bearer YOUR_API_TOKEN
```

#### إدارة الجلسات

**الحصول على جميع الجلسات:**
```http
GET /api/sessions
```

**إنشاء جلسة جديدة:**
```http
POST /api/sessions
Content-Type: application/json

{
  "sessionId": "session1"
}
```

**الحصول على حالة جلسة:**
```http
GET /api/sessions/{sessionId}
```

**الحصول على رمز QR:**
```http
GET /api/sessions/{sessionId}/qr
```

**حذف جلسة:**
```http
DELETE /api/sessions/{sessionId}
```

#### إرسال الرسائل

**إرسال رسالة نصية:**
```http
POST /api/sessions/{sessionId}/send
Content-Type: application/json

{
  "to": "201234567890",
  "message": "مرحبا!",
  "type": "text"
}
```

**إرسال صورة:**
```http
POST /api/sessions/{sessionId}/send
Content-Type: application/json

{
  "to": "201234567890",
  "message": "https://example.com/image.jpg",
  "type": "image",
  "caption": "وصف الصورة"
}
```

**إرسال ملف:**
```http
POST /api/sessions/{sessionId}/send-media
Content-Type: multipart/form-data

to: 201234567890
file: [FILE]
caption: وصف الملف
```



## أمثلة الاستخدام

### JavaScript/Node.js

```javascript
const axios = require('axios');

const API_BASE = 'http://localhost:3000/api';
const API_TOKEN = 'your-api-token';

const headers = {
  'Authorization': `Bearer ${API_TOKEN}`,
  'Content-Type': 'application/json'
};

// إنشاء جلسة
async function createSession(sessionId) {
  const response = await axios.post(`${API_BASE}/sessions`, 
    { sessionId }, 
    { headers }
  );
  return response.data;
}

// إرسال رسالة
async function sendMessage(sessionId, to, message) {
  const response = await axios.post(`${API_BASE}/sessions/${sessionId}/send`, 
    { to, message, type: 'text' }, 
    { headers }
  );
  return response.data;
}

// استخدام
createSession('my-session')
  .then(() => console.log('تم إنشاء الجلسة'))
  .catch(console.error);

sendMessage('my-session', '201234567890', 'مرحبا من API!')
  .then(() => console.log('تم إرسال الرسالة'))
  .catch(console.error);
```

### Python

```python
import requests

API_BASE = 'http://localhost:3000/api'
API_TOKEN = 'your-api-token'

headers = {
    'Authorization': f'Bearer {API_TOKEN}',
    'Content-Type': 'application/json'
}

# إنشاء جلسة
def create_session(session_id):
    response = requests.post(
        f'{API_BASE}/sessions',
        json={'sessionId': session_id},
        headers=headers
    )
    return response.json()

# إرسال رسالة
def send_message(session_id, to, message):
    response = requests.post(
        f'{API_BASE}/sessions/{session_id}/send',
        json={'to': to, 'message': message, 'type': 'text'},
        headers=headers
    )
    return response.json()

# استخدام
result = create_session('my-session')
print('تم إنشاء الجلسة:', result)

result = send_message('my-session', '201234567890', 'مرحبا من Python!')
print('تم إرسال الرسالة:', result)
```

### PHP

```php
<?php
$apiBase = 'http://localhost:3000/api';
$apiToken = 'your-api-token';

$headers = [
    'Authorization: Bearer ' . $apiToken,
    'Content-Type: application/json'
];

// إنشاء جلسة
function createSession($sessionId) {
    global $apiBase, $headers;
    
    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $apiBase . '/sessions');
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode(['sessionId' => $sessionId]));
    curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    
    $response = curl_exec($ch);
    curl_close($ch);
    
    return json_decode($response, true);
}

// إرسال رسالة
function sendMessage($sessionId, $to, $message) {
    global $apiBase, $headers;
    
    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $apiBase . '/sessions/' . $sessionId . '/send');
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode([
        'to' => $to,
        'message' => $message,
        'type' => 'text'
    ]));
    curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    
    $response = curl_exec($ch);
    curl_close($ch);
    
    return json_decode($response, true);
}

// استخدام
$result = createSession('my-session');
echo 'تم إنشاء الجلسة: ' . json_encode($result) . "\n";

$result = sendMessage('my-session', '201234567890', 'مرحبا من PHP!');
echo 'تم إرسال الرسالة: ' . json_encode($result) . "\n";
?>
```

## نصائح للاستضافة المشتركة

1. **تأكد من دعم Node.js:** تحقق من أن مزود الاستضافة يدعم Node.js 16+

2. **استخدم PM2 للإدارة:**
```bash
npm install -g pm2
pm2 start server.js --name whatsapp-server
pm2 startup
pm2 save
```

3. **تكوين المتغيرات البيئية:** استخدم لوحة تحكم الاستضافة لتعيين متغيرات البيئة

4. **مراقبة الذاكرة:** راقب استخدام الذاكرة وأعد تشغيل الخادم عند الحاجة

5. **النسخ الاحتياطي:** احتفظ بنسخة احتياطية من مجلد `sessions`

## استكشاف الأخطاء

### مشاكل شائعة:

**1. خطأ في الاتصال بـ WhatsApp:**
- تأكد من استقرار الاتصال بالإنترنت
- جرب إعادة إنشاء الجلسة
- تحقق من صحة رمز QR

**2. انقطاع الجلسات:**
- سيتم إعادة الاتصال تلقائياً
- تحقق من سجلات الخادم
- تأكد من عدم تسجيل الدخول من أجهزة أخرى

**3. مشاكل الأداء:**
- راقب استخدام الذاكرة
- قلل عدد الجلسات المتزامنة
- استخدم SSD للتخزين

### سجلات الأخطاء:

يتم حفظ السجلات في `./logs/app.log`

```bash
# عرض السجلات المباشرة
tail -f logs/app.log

# البحث عن أخطاء
grep "ERROR" logs/app.log
```

## الأمان

- غيّر كلمة المرور الافتراضية
- استخدم توكن API قوي
- فعّل HTTPS في الإنتاج
- قيّد الوصول للـ API حسب IP إذا أمكن
- احتفظ بنسخ احتياطية من الجلسات

## الدعم

للمساعدة والدعم:
- راجع الوثائق الرسمية لـ Baileys
- تحقق من سجلات الأخطاء
- تأكد من تحديث المكتبات

## الترخيص

MIT License - يمكنك استخدام هذا المشروع بحرية.

---

**ملاحظة:** هذا المشروع مخصص للاستخدام التعليمي والشخصي. تأكد من الامتثال لشروط خدمة WhatsApp عند الاستخدام.