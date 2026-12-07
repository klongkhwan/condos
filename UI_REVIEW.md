# ตรวจ UI รอบเพิ่มเติม

วันที่ 11 ตุลาคม 2026 — ตรวจการแจ้งเตือน, responsive และความชัดเจนในการใช้งาน โดยคงสีและ component เดิม ไม่เพิ่ม dependency

## จุดที่แก้และผลต่อผู้ใช้

| จุดเดิม | สิ่งที่ปรับ |
| --- | --- |
| Toast ทุกประเภทหายใน 3 วินาที; ข้อความยาวไม่มีขอบเขตความกว้าง; กดปิดเล็ก | Success/info แสดง 5 วินาทีและพักเวลาขณะ hover/focus; error อยู่จนกดปิด; ปุ่มปิด 44px, ข้อความตัดบรรทัด, รองรับ safe area และลด animation เมื่อผู้ใช้ตั้ง reduced motion |
| ข้อความเดิมซ้ำไม่เริ่มเวลาใหม่; callback เปลี่ยนทำ timer เริ่มใหม่ | แต่ละ notification มี key ใหม่; ใช้ callback ล่าสุดโดยไม่ reset timer ตามการ render |
| Toast นอก modal อยู่พ้น focus trap | แสดงในพื้นที่แจ้งเตือนของ dialog/เมนูมือถือที่เปิดอยู่; ปิดแล้วรักษา focus ใน dialog; จำกัดความสูงให้ยังอ่านเนื้อหาด้านล่างได้ |
| รายการแจ้งเตือนเป็น div ที่คลิกได้ | เปลี่ยนเป็น button รองรับ Tab/Enter/Space มี pending/disabled state |
| กดอ่านทั้งหมดไม่บอกว่ากำลังบันทึกและ error หลุดจาก handler | ปุ่มระบุการทำเครื่องหมายอ่านและจำนวน, แสดงกำลังบันทึก, กันกดซ้ำ และแจ้ง success/error เป็นภาษาไทย |
| เปิดรายละเอียดแล้ว mark-read ล้มเหลวไม่แจ้งผู้ใช้ | รายละเอียดยังเปิดดูได้ พร้อมบอกว่าสถานะอ่านยังบันทึกไม่สำเร็จ |
| ปีปัจจุบันถูกเลือกไว้ ทำให้รายการเก่าหายทั้งที่มี unread count | เริ่มที่ทุกปี; รวมปีของข้อมูลจริงในตัวเลือก; แสดงปีบนวันที่ย้อนหลัง |
| Empty state เหมือนกันทั้งไม่มีข้อมูลและกรองไม่พบ | แยกข้อความ พร้อมปุ่มแสดงทั้งหมด/ล้างตัวกรอง และอธิบายว่ารายการจะปรากฏเมื่อใด |
| หัวหน้า/คำอธิบายถูก truncate และเบียดปุ่มบนแท็บเล็ต | ตัดบรรทัดได้; วางหัวเรื่องเหนือปุ่มจนถึง breakpoint เดสก์ท็อป |
| เมนูมือถือไม่มี focus trap/Escape/คืน focus | ใช้ Radix Dialog เดิม, จำกัดตาม viewport, scroll เมนูได้, มีชื่อ dialog และปุ่ม 44px |
| ตัวกรองและปุ่มท้ายฟอร์มเล็ก/เบียด; ปุ่มยกเลิกแดงเหมือนลบ | ตัวกรองจัดเป็นกลุ่มบนมือถือ มีพื้นที่กด 44px; ปุ่มท้ายฟอร์ม wrap ได้และยกเลิกใช้สีกลาง |
| เดือนในหน้าการเงินส่วนตัวถูกตัดออกจาก keyboard navigation; min-width อาจล้นจอเล็ก | native month input รับ focus/keyboard ได้ มี label, เพิ่มชื่อปุ่มก่อนหน้า/ถัดไป และปลด min-width บนมือถือ |
| คำอธิบาย modal ใช้ id ต่างจาก context ของ Radix จนเกิด warning | ใช้ id จาก Radix โดยตรง; ตรวจว่า aria-describedby ชี้ไปยัง description ที่มีอยู่จริง |
| หัวกลุ่มสำคัญสูงใน dark mode วัดได้ 4.40:1 | ใช้ foreground สำหรับข้อความเล็ก และคงสีความสำคัญที่ไอคอน พื้นหลัง และขอบ |

## การตรวจใน browser

ใช้ **component จริง** ของ NotificationsPage, MainLayout, Sidebar, Modal, Notification, FilterBar และ PageHeader ผ่านหน้าทดลองแยกที่ mock เฉพาะ auth/query/navigation/profile settings ใช้ฟอนต์จาก production build ในเครื่อง ไม่มี Supabase connection หรือการเขียนข้อมูลจริง

- ตรวจที่ 320×568, 375×812, 768×1024 และ 1280×800; ไม่พบ overflow แนวนอนในหน้าแจ้งเตือนที่ตรวจ รวม modal ที่มีข้อความ/URL ยาว
- ตรวจ dark/light theme ของหน้าแจ้งเตือนและ layout; ไม่อ้างว่าตรวจธีมของทุกหน้าครบ
- ลองกรองไม่พบ → แสดงทั้งหมด, ไม่มีข้อมูล, กำลังโหลด, โหลดล้มเหลว → ลองใหม่, ทำเครื่องหมายอ่านสำเร็จ/ล้มเหลว และเปิดรายละเอียดเมื่อการเขียนล้มเหลว
- เมนูมือถือ: Shift+Tab วนอยู่ใน dialog, Escape ปิดแล้วกลับปุ่มเปิดเมนู
- รายการแจ้งเตือน: Enter เปิดรายละเอียด; Escape คืน focus ไปยังรายการ; กดปิด error ใน modal แล้วยังคง focus ใน dialog
- รายละเอียดมีพื้นที่ scroll หลักเดียว; error อ่านได้โดยไม่ปิดรายละเอียดและจำนวนเงินศูนย์แสดงเป็น ฿0
- หลังแก้ description ตรวจ fresh tab ไม่พบ console error/warning ใน flow ที่ตรวจ

[ภาพหน้าแจ้งเตือนมือถือ](review-artifacts/notifications-mobile.png) · [ภาพ error ในรายละเอียด](review-artifacts/notifications-error.png)

## ผลตรวจโค้ด

- `npm test`: ผ่าน 34/34 (เพิ่ม tests สำหรับ error ไม่หายเอง, แจ้งเตือนซ้ำเริ่มเวลาใหม่, pause/resume เมื่อ focus และเปิดรายละเอียดเมื่อ mark-read ล้มเหลว)
- `npm run typecheck`: ผ่าน; production build หลังแก้ผ่าน 16 routes; `git diff --check` ผ่าน
- Tests ของ flow ใช้ hook runner จำลอง scheduling; ตรวจ DOM/focus เพิ่มด้วย browser ตามรายการข้างต้น
- ไม่ได้วัด performance ใหม่ในรอบ UI นี้ และไม่อ้างว่าโหลดเร็วขึ้นจากการปรับหน้าตา

เปิดหน้าทดลองซ้ำได้หลังมี production build:

```powershell
npm run build
node tests/ui-preview.cjs
```

เปิด `http://localhost:3101` เลือกสถานการณ์จากแถบข้อมูลจำลอง หยุดด้วย Ctrl+C ตัว preview ใช้ webpack ที่ bundled มากับ Next และ Tailwind ที่ติดตั้งแล้ว เก็บ output ใต้ `.next/ui-review`; ไม่เป็น route ของแอปจริง

## ข้อจำกัดและงานต่อไป

ยังต้องทดสอบด้วยบัญชี staging บนข้อมูล/เอกสารจริง ตรวจฟอร์มของทุกหน้าด้วยมือถือจริง, Safari/iOS, screen reader และ text zoom 200% การปรับ month input ของหน้าการเงินส่วนตัวผ่าน typecheck/build แต่ยังไม่ได้ทดสอบหน้าจริงหลัง login ใน browser รอบนี้ ปัญหา transaction/RLS/storage และ lint เดิมยังอยู่ตาม PROJECT_REVIEW.md ไม่มีการ deploy หรือเปลี่ยน schema
