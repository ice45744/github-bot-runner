# GitBot Runner

เว็บแผงควบคุมสำหรับรันและจัดการบอทบน **GitHub Actions** (รองรับ Discord Bot, Telegram/LINE Bot, บอทเกม, Python, Node.js และบอททุกประเภท) ทำงานแบบ Client-Side 100% โฮสต์ฟรีได้บน **GitHub Pages**

## ฟีเจอร์หลัก

- **แผงควบคุมบอท (Bot Control Center)**
  - เชื่อมต่อบัญชี GitHub ด้วย Personal Access Token (เก็บไว้เฉพาะในเบราว์เซอร์ของคุณเท่านั้น)
  - เลือก Repository ของคุณ หรือพิมพ์ `owner/repo` เองได้
  - กด **เริ่มรันบอท (`workflow_dispatch`)**, **หยุดบอท (`cancel`)**, และ **รันซ้ำ (`rerun`)** ได้ในคลิกเดียว
  - ดูประวัติการรัน พร้อมตรวจสอบรายละเอียด Jobs / Steps และเวลารันแบบเรียลไทม์ + อัปเดตอัตโนมัติทุก 15 วินาที
  - มี **โหมดทดลองใช้งาน (Demo Mode)** ทดลองกดได้ทันทีโดยไม่ต้องใส่ Token

- **ตัวช่วยสร้างไฟล์ Workflow บอท (Workflow Builder)**
  - เทมเพลตพร้อมใช้งาน: **Discord Bot (Node.js)**, **Discord Bot (Python)**, **Telegram / LINE Bot**, **บอทเกม / Minecraft**, และ **บอททั่วไป / กำหนดเอง**
  - รองรับโหมดสั่งรันเอง, ตั้งเวลา Cron Schedule, และโหมดรีสตาร์ทอัตโนมัติก่อนครบ 6 ชั่วโมง
  - แสดงตัวอย่างโค้ด YAML แบบ Highlight พร้อมปุ่ม **คัดลอก**, **ดาวน์โหลด**, และ **อัปโหลดเข้าโฟลเดอร์ `.github/workflows/` ใน Repo ทันที**

- **Secrets & คู่มือตั้งค่า**
  - แสดงรายชื่อ Actions Secrets ที่มีใน Repo พร้อมปุ่มลัดไปหน้าเพิ่ม Secret บน GitHub
  - คู่มือภาษาไทย 3 ขั้นตอนสำหรับตั้งค่า Token และ Secret อย่างปลอดภัย

## ใช้งานออนไลน์ผ่าน GitHub Pages

เว็บไซต์นี้ถูกตั้งค่าให้ Deploy อัตโนมัติผ่าน GitHub Actions (`.github/workflows/deploy-pages.yml`):
- URL: `https://ice45744.github.io/github-bot-runner/`

## รันทดสอบบนเครื่อง (Local)

```bash
npx serve .
# หรือ
python3 -m http.server 8080
```
