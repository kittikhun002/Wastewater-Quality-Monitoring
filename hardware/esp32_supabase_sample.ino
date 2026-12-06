/*
  ==============================================================================
  HydroMonitor - ESP32 Direct to Supabase REST API
  ระบบส่งข้อมูลคุณภาพน้ำเข้า Supabase Cloud Database โดยตรงผ่าน WiFi
  ==============================================================================
*/

#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>

// 1. ตั้งค่าการเชื่อมต่อ WiFi
const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";

// 2. ตั้งค่า Supabase ของคุณ (แทนที่ด้วยค่าจาก Supabase Dashboard > Project Settings > API)
const char* supabase_url = "https://YOUR_PROJECT.supabase.co/rest/v1/measurements";
const char* supabase_key = "YOUR_SUPABASE_PUBLISHABLE_KEY";

// ตั้งเวลาส่งข้อมูล (เช่น ทุก 10 วินาที = 10000 ms)
const unsigned long sendInterval = 10000;
unsigned long lastSendTime = 0;

void setup() {
  Serial.begin(115200);
  delay(1000);

  Serial.println("\nกำลังเชื่อมต่อ WiFi...");
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n✅ WiFi เชื่อมต่อสำเร็จ!");
  Serial.print("IP Address: ");
  Serial.println(WiFi.localIP());
}

void loop() {
  // ส่งข้อมูลตามรอบเวลาที่กำหนด
  if (millis() - lastSendTime >= sendInterval) {
    lastSendTime = millis();

    if (WiFi.status() == WL_CONNECTED) {
      sendSensorDataToSupabase();
    } else {
      Serial.println("❌ WiFi หลุด กำลังพยายามต่อใหม่...");
      WiFi.reconnect();
    }
  }
}

void sendSensorDataToSupabase() {
  // จำลองหรืออ่านค่าจริงจากเซ็นเซอร์ (เปลี่ยนเป็นโค้ดอ่านจาก Analog / RS485 Modbus)
  float ph = 7.30 + ((random(0, 40) - 20) / 100.0);       // ตัวอย่าง pH 7.10 - 7.50
  float do_val = 8.20 + ((random(0, 50) - 25) / 100.0);   // ออกซิเจนละลายน้ำ
  float ss = 20.0 + random(0, 8);                         // สารแขวนลอย mg/L
  float nitrite = 0.450 + (random(0, 50) / 1000.0);
  float nitrate = 11.2 + (random(0, 20) / 10.0);
  float phosphate = 1.95;
  float level_in = 80.0;
  float level_out = 75.0;

  WiFiClientSecure client;
  client.setInsecure(); // ไม่ต้องตรวจ SSL Certificate เพื่อความรวดเร็วบน ESP32

  HTTPClient http;
  http.begin(client, supabase_url);

  // ใส่ Header ที่ Supabase ต้องการ
  // หมายเหตุ: คีย์แบบใหม่ sb_publishable_... ไม่ใช่ JWT จึงส่งเฉพาะ header "apikey" เท่านั้น
  // (ห้ามส่งใน Authorization: Bearer มิฉะนั้น Supabase จะตอบกลับ 401 Invalid JWT)
  http.addHeader("Content-Type", "application/json");
  http.addHeader("apikey", supabase_key);
  http.addHeader("Prefer", "return=minimal");

  // สร้าง JSON Payload
  String payload = "{";
  payload += "\"mode\":\"after\",";
  payload += "\"ph\":" + String(ph, 2) + ",";
  payload += "\"do\":" + String(do_val, 2) + ",";
  payload += "\"ss\":" + String(ss, 1) + ",";
  payload += "\"nitrite\":" + String(nitrite, 3) + ",";
  payload += "\"nitrate\":" + String(nitrate, 2) + ",";
  payload += "\"phosphate\":" + String(phosphate, 2) + ",";
  payload += "\"level_in\":" + String(level_in, 1) + ",";
  payload += "\"level_out\":" + String(level_out, 1);
  payload += "}";

  Serial.println("\n📡 กำลังส่งข้อมูลไปยัง Supabase:");
  Serial.println(payload);

  int httpCode = http.POST(payload);

  if (httpCode >= 200 && httpCode < 300) {
    Serial.println("✅ ส่งข้อมูลสำเร็จ! Response code: " + String(httpCode));
  } else {
    Serial.println("❌ เกิดข้อผิดพลาด HTTP Code: " + String(httpCode));
    String response = http.getString();
    Serial.println("รายละเอียด: " + response);
  }

  http.end();
}
