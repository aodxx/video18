# Cloud Run Media API

Backend แบบ stateless สำหรับ Resolve สื่อจาก X, สร้าง ZIP ชั่วคราว และแปลงวิดีโอเป็น MP3 ด้วย FFmpeg

## Endpoint

- `GET /api/health`
- `POST /api/resolve`
- `POST /api/convert/audio`
- `GET /api/jobs/:jobId`
- `GET /api/download/:jobId`
- `POST /api/download/bundle`

## ทดสอบในเครื่อง

```bash
npm install
npm test
npm run dev
```

FFmpeg ต้องอยู่ใน `PATH` เมื่อตรวจ integration test

## Deploy ไป Cloud Run

1. สร้าง Secret Manager secret ชื่อ `x-media-x-bearer-token` และใส่ X API Bearer Token
2. ให้ Cloud Run service account มีสิทธิ์ Secret Manager Secret Accessor สำหรับ secret นี้
3. ตั้งค่าตัวแปรแล้วรัน:

```bash
export GOOGLE_CLOUD_PROJECT="your-project-id"
export APP_ORIGIN="https://your-pwa.example"
chmod +x deploy.sh
./deploy.sh
```

4. นำ URL ของ Cloud Run ที่ได้ไปตั้งเป็น `BACKEND_API_URL` ของหน้า PWA แล้วเผยแพร่ Site revision ใหม่

## Security

- รับเฉพาะ media URL ที่มาจาก registry หลัง Resolve สำเร็จ
- อนุญาต remote media เฉพาะ `video.twimg.com` และ `pbs.twimg.com`
- จำกัด redirect, timeout, file size, rate และจำนวน concurrent conversions
- ตั้งชื่อไฟล์แบบ sanitize และใช้ temporary directory เท่านั้น
- ลบไฟล์และ job ตาม TTL โดยไม่มีฐานข้อมูลหรือประวัติถาวร
