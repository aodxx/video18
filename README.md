# X Media Downloader

Mobile-first PWA สำหรับวิเคราะห์โพสต์สาธารณะจาก `x.com` / `twitter.com` และแสดงตัวเลือกดาวน์โหลดวิดีโอ รูปภาพ และ animated media ตาม PRD v1.0

## สถานะปัจจุบัน

- หน้า Home, Loading/Cancel, Result, Multi-media และ Error state
- URL validation + normalization สำหรับโดเมน X/Twitter ที่รองรับ
- Media Resolver Adapter ผ่าน API กลาง `POST /api/resolve`
- Official X API v2 adapter (เปิดใช้เมื่อมี `X_BEARER_TOKEN`)
- เลือก Video quality variant
- เลือกหลายสื่อและสร้าง ZIP ฝั่งอุปกรณ์
- PWA manifest, offline shell, install prompt และ Android Share Target
- Health endpoint `GET /api/health`
- Rate limit ขั้นต้น 30 resolve requests / นาที / IP
- โหมดตัวอย่างสำหรับทดสอบ flow โดยไม่ต้องมี token
- Cloud Run API source พร้อม FFmpeg, conversion jobs, temporary downloads และ ZIP
- ปุ่มแปลง MP3 เชื่อมกับ job polling แล้ว และทดสอบได้ในโหมดตัวอย่าง

## การตั้งค่า Resolver จริง

คัดลอก `.env.example` เป็น `.env.local` แล้วใส่ Application Bearer Token จาก X Developer Console:

```env
X_BEARER_TOKEN=your_server_side_token
```

Token ต้องอยู่ฝั่ง server เท่านั้น ห้ามใส่ใน browser, source code หรือ commit ขึ้น repository

Official X API request ใช้:

- `GET /2/tweets/:id`
- `expansions=author_id,attachments.media_keys`
- `media.fields=media_key,type,url,preview_image_url,width,height,duration_ms,variants`

## เริ่มพัฒนา

```bash
npm install
npm run dev
```

ตรวจคุณภาพ:

```bash
npm run lint
npm test
```

## ข้อจำกัดที่ทราบ

- การ Resolve ลิงก์จริงต้องใช้ X API Bearer Token และขึ้นกับสิทธิ์/โควตาของบัญชี X Developer
- Source ของ MP3/FFmpeg backend อยู่ที่ `services/api`; ต้อง deploy ไป Cloud Run และตั้ง `BACKEND_API_URL` เพื่อเปิดใช้กับลิงก์จริง
- ZIP ฝั่ง browser ต้องให้ media host อนุญาต CORS; production Cloud Run backend ควรรับหน้าที่ bundle เมื่อ media host ไม่อนุญาต
- PWA Share Target ต้องติดตั้งแอปและทดสอบบน Android Chrome จริง

## ความเป็นส่วนตัว

ไม่มีบัญชีผู้ใช้ ไม่มีฐานข้อมูล ไม่เก็บประวัติการดาวน์โหลด และไม่มี media library ถาวร
