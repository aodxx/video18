const statusByCode: Record<string, number> = {
  INVALID_URL: 400,
  UNSUPPORTED_PLATFORM: 400,
  POST_NOT_FOUND: 404,
  POST_PRIVATE: 403,
  NO_MEDIA_FOUND: 404,
  RESOLVER_NOT_CONFIGURED: 503,
  MEDIA_EXPIRED: 410,
  FILE_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  REQUEST_TIMEOUT: 504,
};

const messages: Record<string, string> = {
  INVALID_URL: "รูปแบบลิงก์ไม่ถูกต้อง",
  UNSUPPORTED_PLATFORM: "รองรับเฉพาะ x.com และ twitter.com",
  POST_NOT_FOUND: "ไม่พบโพสต์นี้",
  POST_PRIVATE: "โพสต์นี้ไม่สามารถเข้าถึงแบบสาธารณะได้",
  NO_MEDIA_FOUND: "ไม่พบสื่อในโพสต์นี้",
  RESOLVER_NOT_CONFIGURED: "ยังไม่ได้ตั้งค่า X_BEARER_TOKEN",
  MEDIA_EXPIRED: "ลิงก์สื่อนี้หมดอายุแล้ว กรุณาวิเคราะห์โพสต์ใหม่",
  FILE_TOO_LARGE: "ไฟล์มีขนาดใหญ่เกินกำหนด",
  RATE_LIMITED: "มีคำขอมากเกินไป กรุณาลองใหม่ภายหลัง",
  REQUEST_TIMEOUT: "การประมวลผลใช้เวลานานเกินกำหนด",
  CONVERSION_FAILED: "แปลงไฟล์เสียงไม่สำเร็จ",
  DOWNLOAD_FAILED: "ดาวน์โหลดสื่อต้นทางไม่สำเร็จ",
  INTERNAL_ERROR: "เกิดข้อผิดพลาดภายในระบบ",
};

export function normalizeError(error: unknown) {
  const code = error instanceof Error && messages[error.message] ? error.message : "INTERNAL_ERROR";
  return { code, message: messages[code], status: statusByCode[code] ?? 500 };
}
