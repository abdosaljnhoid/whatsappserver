# WhatsApp Baileys Server - API Documentation

## نظرة عامة
هذا التوثيق يوضح جميع API endpoints المتاحة في خادم WhatsApp Baileys مع أمثلة الاستخدام.

## المصادقة (Authentication)

### تسجيل الدخول
```http
POST /login
Content-Type: application/json

{
  "password": "your_password_here"
}
```

**الاستجابة:**
```json
{
  "success": true,
  "token": "jwt_token_here"
}
```

**رؤوس المصادقة المطلوبة:**
- للواجهة الويب: `Authorization: Bearer <token>`
- لـ API: `X-API-Key: <api_key>`

---

## إدارة الجلسات (Session Management)

### 1. الحصول على جميع الجلسات
```http
GET /api/sessions
Authorization: Bearer <token>
```

**الاستجابة:**
```json
{
  "success": true,
  "sessions": {
    "session1": {
      "id": "session1",
      "state": "connected",
      "lastSeen": "2024-01-15T10:30:00.000Z",
      "user": {
        "id": "966501234567@s.whatsapp.net",
        "name": "اسم المستخدم"
      }
    }
  }
}
```

### 2. إنشاء جلسة جديدة
```http
POST /api/sessions
Authorization: Bearer <token>
Content-Type: application/json

{
  "sessionId": "session_name"
}
```

**الاستجابة:**
```json
{
  "success": true,
  "message": "Session created successfully",
  "sessionId": "session_name"
}
```

### 3. الحصول على معلومات جلسة محددة
```http
GET /api/sessions/{sessionId}
Authorization: Bearer <token>
```

**الاستجابة:**
```json
{
  "success": true,
  "session": {
    "id": "session1",
    "state": "connected",
    "info": {},
    "lastSeen": "2024-01-15T10:30:00.000Z",
    "user": {
      "id": "966501234567@s.whatsapp.net",
      "name": "اسم المستخدم"
    }
  }
}
```

### 4. حذف جلسة
```http
DELETE /api/sessions/{sessionId}
Authorization: Bearer <token>
```

**الاستجابة:**
```json
{
  "success": true,
  "message": "Session deleted successfully"
}
```

### 5. الحصول على QR Code
```http
GET /api/sessions/{sessionId}/qr
Authorization: Bearer <token>
```

**الاستجابة:**
```json
{
  "success": true,
  "qrCode": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA..."
}
```

---

## إرسال الرسائل (Message Sending)

### 1. إرسال رسالة نصية بسيطة
```http
POST /api/sessions/{sessionId}/send-message
Authorization: Bearer <token>
Content-Type: application/json

{
  "phoneNumber": "966501234567@s.whatsapp.net",
  "message": "مرحبا! هذه رسالة تجريبية"
}
```

**الاستجابة:**
```json
{
  "success": true,
  "messageId": "3EB0C767D26A1B4F5C6E",
  "timestamp": 1642234567
}
```

### 2. إرسال رسالة متقدمة
```http
POST /api/sessions/{sessionId}/send
Authorization: Bearer <token>
Content-Type: application/json

{
  "to": "966501234567@s.whatsapp.net",
  "message": "نص الرسالة",
  "type": "text"
}
```

**أنواع الرسائل المدعومة:**
- `text`: رسالة نصية
- `image`: صورة
- `video`: فيديو
- `audio`: صوت
- `document`: مستند

**مثال إرسال صورة:**
```json
{
  "to": "966501234567@s.whatsapp.net",
  "message": "https://example.com/image.jpg",
  "type": "image",
  "caption": "وصف الصورة"
}
```

### 3. إرسال ملف وسائط
```http
POST /api/sessions/{sessionId}/send-media
Authorization: Bearer <token>
Content-Type: multipart/form-data

file: [binary file data]
to: 966501234567@s.whatsapp.net
caption: وصف الملف (اختياري)
```

**الاستجابة:**
```json
{
  "success": true,
  "messageId": "3EB0C767D26A1B4F5C6E",
  "fileUrl": "https://example.com/uploads/file.jpg"
}
```



---

## حالات الجلسة (Session States)

| الحالة | الوصف |
|--------|--------|
| `connecting` | الجلسة في حالة الاتصال، في انتظار مسح QR |
| `connected` | الجلسة متصلة وجاهزة للاستخدام |
| `disconnected` | الجلسة منقطعة |
| `reconnecting` | الجلسة تحاول إعادة الاتصال |
| `error` | حدث خطأ في الجلسة |

---

## رموز الأخطاء (Error Codes)

| الكود | الوصف |
|-------|--------|
| `400` | طلب غير صحيح - بيانات مفقودة أو غير صحيحة |
| `401` | غير مصرح - token غير صحيح أو مفقود |
| `404` | غير موجود - الجلسة أو المورد غير موجود |
| `500` | خطأ في الخادم |

**مثال على استجابة خطأ:**
```json
{
  "error": "Session not found"
}
```

---

## WebSocket Events

يدعم الخادم التحديثات المباشرة عبر Socket.io:

### الأحداث المرسلة من الخادم:
- `sessionCreated`: جلسة جديدة تم إنشاؤها
- `sessionConnected`: جلسة متصلة
- `sessionDisconnected`: جلسة منقطعة
- `sessionLoggedOut`: تم تسجيل الخروج من الجلسة
- `sessionRemoved`: جلسة محذوفة
- `qrCode`: QR code جديد
- `messageReceived`: رسالة واردة جديدة

### مثال الاتصال بـ Socket.io:
```javascript
const socket = io('http://localhost:3000');

socket.on('sessionConnected', (data) => {
  console.log('Session connected:', data);
});

socket.on('qrCode', (data) => {
  console.log('New QR code:', data.qrCode);
});
```

---

## أمثلة الاستخدام

### مثال كامل بـ JavaScript:
```javascript
const API_BASE = 'http://localhost:3000';
const TOKEN = 'your_jwt_token';

// إنشاء جلسة جديدة
async function createSession(sessionId) {
  const response = await fetch(`${API_BASE}/api/sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${TOKEN}`
    },
    body: JSON.stringify({ sessionId })
  });
  
  return await response.json();
}

// إرسال رسالة
async function sendMessage(sessionId, phoneNumber, message) {
  const response = await fetch(`${API_BASE}/api/sessions/${sessionId}/send-message`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${TOKEN}`
    },
    body: JSON.stringify({
      phoneNumber: phoneNumber + '@s.whatsapp.net',
      message: message
    })
  });
  
  return await response.json();
}

// استخدام الدوال
createSession('my_session')
  .then(() => sendMessage('my_session', '966501234567', 'مرحبا!'))
  .then(result => console.log('Message sent:', result));
```

### مثال بـ Python:
```python
import requests
import json

API_BASE = 'http://localhost:3000'
TOKEN = 'your_jwt_token'

headers = {
    'Content-Type': 'application/json',
    'Authorization': f'Bearer {TOKEN}'
}

# إنشاء جلسة
def create_session(session_id):
    response = requests.post(
        f'{API_BASE}/api/sessions',
        headers=headers,
        json={'sessionId': session_id}
    )
    return response.json()

# إرسال رسالة
def send_message(session_id, phone_number, message):
    response = requests.post(
        f'{API_BASE}/api/sessions/{session_id}/send-message',
        headers=headers,
        json={
            'phoneNumber': f'{phone_number}@s.whatsapp.net',
            'message': message
        }
    )
    return response.json()

# الاستخدام
result = create_session('my_session')
print('Session created:', result)

result = send_message('my_session', '966501234567', 'مرحبا من Python!')
print('Message sent:', result)
```

---

## ملاحظات مهمة

1. **تنسيق أرقام الهواتف**: يجب إضافة `@s.whatsapp.net` لأرقام الأفراد و `@g.us` للمجموعات
2. **حدود الملفات**: الحد الأقصى لحجم الملف هو 50MB
3. **معدل الطلبات**: لا توجد حدود محددة حاليًا، لكن يُنصح بعدم الإفراط
4. **الأمان**: احرص على حماية API key و JWT tokens
5. **إعادة الاتصال**: الخادم يحاول إعادة الاتصال تلقائيًا عند انقطاع الاتصال

---

## الدعم والمساعدة

للحصول على المساعدة أو الإبلاغ عن مشاكل، يرجى مراجعة:
- ملفات السجل في مجلد `logs/`
- رسائل الخطأ في وحدة التحكم
- حالة الجلسات في الواجهة الويب

**تم إنشاء هذا التوثيق في:** 2024
**إصدار API:** 1.0
**مدعوم بتقنية:** Baileys WhatsApp Library