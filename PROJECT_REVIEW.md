# ผลตรวจและปรับปรุง CondoManager

ตรวจล่าสุด: 11 ตุลาคม 2026 · baseline: `db7d025e2e78a32025dcd26fbf488ea6f53e7707`

ตรวจ UI เพิ่มเติมหลังรายงานรอบแรก: ดู [UI_REVIEW.md](UI_REVIEW.md) — toast, หน้าการแจ้งเตือน, เมนูมือถือ, filter/header/form controls และการทดลองด้วยข้อมูลจำลอง; tests ล่าสุดผ่าน 34/34

## บริบทและขอบเขต

จาก README และโค้ด ผู้ใช้หลักคือเจ้าของคอนโดให้เช่า เส้นทางหลักคือเข้าสู่ระบบ → เพิ่มคอนโด → เพิ่มผู้เช่า → บันทึกค่าเช่า/แนบสลิป → ดูการเงินและรายงาน ใช้ Next.js, Supabase และ design tokens เดิม แก้เฉพาะจุด ไม่เพิ่ม dependency ไม่เปลี่ยน schema และไม่ deploy ไม่ทดสอบการเขียนหรือลบข้อมูลจริง

## ปัญหาที่แก้แล้ว ตามความสำคัญ

| ความสำคัญ | หลักฐาน/ผลต่อผู้ใช้ | การแก้ | ความยาก |
| --- | --- | --- | --- |
| สูง | profile action รับ userId จากฟอร์มแล้วใช้ admin client; test บน baseline แสดงว่าแก้บัญชีอื่นได้ | ยืนยัน session และบังคับ id ของผู้เรียกก่อนใช้ admin พร้อมตรวจชื่อ/ชนิด/ขนาดรูป | ต่ำ |
| สูง | cron ยอมทำงานเมื่อไม่ตั้ง CRON_SECRET | ไม่ตั้ง secret ตอบ 503; token ไม่ตรงตอบ 401 ก่อนสร้างแจ้งเตือน | ต่ำ |
| สูง | วันที่จ่ายยังค้างเมื่อเปลี่ยนจาก paid เป็น unpaid; server รับยอด 0/ติดลบและวันไม่ถูกต้อง | validation ฝั่ง server, ล้าง paid_date เมื่อไม่ใช่ paid, คำนวณ overdue ตามวันปฏิทินกรุงเทพฯ | กลาง |
| สูง | บันทึกค่าเช่าสำเร็จแต่ไฟล์ล้มเหลว การกดซ้ำสร้างรายการใหม่/อัปโหลดไฟล์เดิมซ้ำ | เก็บ id ที่บันทึกแล้วและ retry ด้วย update; นำไฟล์ที่สำเร็จออกจากคิว | กลาง |
| สูง | profile/condo fetch กลืน error; หลายหน้าแสดงยอดศูนย์เมื่ออ่านข้อมูลล้มเหลว | ส่ง error ถึงหน้าแสดงผล พร้อมข้อความและปุ่มลองใหม่บน 9 หน้าหลัก | กลาง |
| สูง | auth callback เรียก query ระหว่าง auth lock; โหลดผิดพลาดค้างได้ และ SIGNED_IN จาก tab focus ทำให้ MainLayout ถอดฟอร์มออก | callback synchronous และ defer query, ป้องกันผลตอบกลับเก่า, refresh บัญชีเดิมในเบื้องหลัง, แสดง error โดยรักษาหน้าปัจจุบัน | กลาง |
| กลาง | redirect หลัง login ทำ query string หาย; callback ยืนยันอีเมลผิดพลาดยังไป dashboard | ตรวจเส้นทางภายใน, รักษา query/cookies, แสดงข้อความลิงก์หมดอายุ | ต่ำ |
| กลาง | โหลดค่าเช่าทำ update สถานะทั้งตารางก่อนอ่าน และ query หลายชุดรอเรียงกัน | อ่านสถานะโดยไม่เขียน, filter เจ้าของผ่าน joined query, โหลดรายรับ/รายจ่ายพร้อมกัน; cron ตรวจ unpaid ที่เลยกำหนดได้เอง | กลาง |
| กลาง | Modal เดิมไม่มี focus trap; ตารางที่กดแถวได้รองรับเฉพาะเมาส์; pagination อาจแสดงหน้าว่างหลังกรอง | ใช้ Radix Dialog ที่มีอยู่แล้ว, คืน focus, ป้องกันปิดขณะบันทึก, Enter/Space และ clamp หน้าตาราง | กลาง |
| กลาง | browser วัดปุ่ม login ได้ 38px; contrast ข้อความปุ่ม/ข้อความ error ใน dark mode เท่ากับ 2.77:1 / 3.84:1 | ปุ่ม/ช่องกรอก/ปุ่มแสดงรหัสผ่าน 44px; ปรับ primary-foreground token โดยคงสีเขียว; error ใช้ foreground | ต่ำ |
| ต่ำ | label/loading ภาษาไม่สม่ำเสมอและ autocomplete ไม่ครบ | label ภาษาไทย, autocomplete, alert/status, skip-to-content, layout ตามความสูง viewport และพื้นที่ scroll | ต่ำ |

Server actions ของคอนโด ผู้เช่า ค่าเช่า การเงิน เอกสาร และการเงินส่วนตัวตรวจ authentication ก่อนเรียกฐานข้อมูล การอนุญาตระดับแถวของ actions เหล่านี้ยังอาศัย RLS; ไม่อ้างว่าทดสอบการแยกข้อมูลหลายบัญชีครบแล้ว

## Performance ก่อน/หลัง

รันใน session เดียวกันด้วย Node 26.8.1 บนเครื่องนี้: 10 รอบต่อฟังก์ชัน, latency จำลอง 20ms ต่อ request, ผลลัพธ์ว่างและคอนโดหนึ่งรายการเหมือนกัน ใช้ source จริงผ่าน TypeScript transpiler และ mock ฐานข้อมูล เฉพาะ baseline อ่าน source จาก Git revision ข้างต้น

| ฟังก์ชัน | median ก่อน | median หลัง | requests ก่อน → หลัง | writes ก่อน → หลัง |
| --- | ---: | ---: | ---: | ---: |
| ผู้เช่า | 58.1 ms | 25.0 ms | 2 → 1 | 0 → 0 |
| ค่าเช่า | 92.5 ms | 28.4 ms | 3 → 1 | 1 → 0 |
| การเงิน | 58.4 ms | 29.0 ms | 3 → 2 (พร้อมกัน) | 0 → 0 |

ตัวเลขนี้วัด waterfall และจำนวน request ภายใต้แบบจำลอง ไม่ใช่ latency ของ Supabase จริง, LCP, INP หรือประสิทธิภาพเมื่อมีข้อมูลจำนวนมาก ไม่อ้างว่าเวลา build ดีขึ้นจากการรันครั้งเดียว

รันซ้ำด้วย `npm run benchmark`; baseline ตั้ง `TEST_BASELINE` เป็น revision ข้างต้นแล้วรันคำสั่งเดียวกัน จากนั้นลบ environment variable ก่อนวัดโค้ดปัจจุบัน

## ผลตรวจสอบ

- `npm test`: ผ่าน 30/30 ครอบคลุม validation, ownership ของ profile, query scoping/error, auth transitions, retry หลังอัปโหลดล้มเหลว, callback/cron, error state ของ 9 หน้า และ loading/empty/success ของตารางร่วม
- ยืนยัน regression 5 กรณีกับ source baseline: tests ล้มเหลวตามปัญหาเดิม และผ่านหลังแก้; tests retry/auth ใหม่ตรวจ failure ก่อนแก้เช่นกัน
- `npm run typecheck`: ผ่าน
- `npm run build`: ผ่าน รวม 16 routes; `git diff --check`: ผ่าน (มีเพียงคำเตือน LF/CRLF)
- Supabase แบบอ่านอย่างเดียวด้วย anon client, owner UUID ที่ไม่มีข้อมูล และ `limit(0)`: joined queries ของ tenants, rent_payments, income_records, expense_records, tenant_history ได้ HTTP 200 ทั้งหมด ยืนยันรูปแบบ relation/filter ได้ ไม่ใช่การทดสอบ RLS ด้วยบัญชีจริง
- HTTP ของ production build บน localhost:3100: login/register 200; dashboard และ rent พร้อม query redirect 307 ไป login อย่างถูกต้อง; callback code ผิด redirect ไป error; cron/backup ไม่มีสิทธิ์ตอบ 401 โดยไม่เรียกงานจริง
- Browser: login/register ที่ 320px และ 375px ไม่ล้นแนวนอน; ตรวจหน้า login ที่ 1280px; ช่องบังคับกรอก focus ไป email, Tab ไป password, toggle รหัสผ่านและลิงก์เปลี่ยนหน้าทำงาน, แสดง error ของ confirmation; ไม่พบ console error ในการตรวจนี้
- Browser หลังแก้: ปุ่ม login 44px; contrast ปุ่ม 6.31:1 และข้อความ error 14.87:1 ใน dark mode จาก computed RGB ของหน้าจริง
- [ภาพมือถือหลังแก้](review-artifacts/login-mobile.png)

Tests ของ hook ใช้ runner จำลอง state scheduling และ tests ของหน้าใช้ React server render จึงไม่แทนการทดสอบ DOM events, screen reader หรือ Supabase end-to-end

## สิ่งที่ยังเหลือและขั้นตอนต่อไป

1. **สูง — สิ้นสุดสัญญาไม่ atomic:** `endTenantContractAction` สร้าง history และปิด tenant คนละคำสั่ง หากคำสั่งหลังล้มเหลวอาจมีประวัติซ้ำเมื่อ retry และยังรับ snapshot ผู้เช่าจาก client ควรใช้ transaction/RPC ที่อ่าน tenant ฝั่ง server และตรวจ owner; เตรียมและ review migration ก่อนขออนุมัติเปลี่ยนฐานข้อมูลจริง
2. **สูง — ตรวจ RLS/storage ต่อใน staging:** ยังไม่ยืนยันทุก policy ด้วยสองบัญชี เอกสารใช้ `getPublicUrl` ต้องตรวจว่า bucket/policy เปิดเผยเอกสารส่วนตัวหรือไม่ ก่อนพิจารณา private bucket/signed URLs ไม่ได้เปลี่ยน policy ในงานนี้
3. **ตรวจไม่ได้:** ไม่มีบัญชีทดสอบและชุดข้อมูลที่ระบุว่าลบทิ้งได้ จึงยังไม่ได้ทดลอง CRUD/แนบไฟล์/สิ้นสุดสัญญาจริงหลัง login, visual/responsive ของหน้าภายในครบทุกหน้า, screen reader และการส่งอีเมลจริง รอบ UI เพิ่มเติมตรวจ focus trap/คืน focus และ light theme ของหน้าแจ้งเตือนด้วย component จริงและข้อมูลจำลองแล้ว ตาม UI_REVIEW.md
4. **Performance จริง:** วัด LCP/INP และโหลดข้อมูลขนาดจริงบน staging ต่อ; benchmark ที่รายงานจำลอง network เท่านั้น
5. **Tooling เดิม:** `npm run lint` ยังล้มเหลวเพราะเรียก `next lint` บน Next 16 และไม่มี ESLint config/dependency; ต้องเลือกการตั้งค่า lint ภายหลัง `deploy` ยังชี้ gh-pages/dist ซึ่งไม่รองรับ server actions ของแอปนี้ ไม่ได้เรียก deploy
6. ผู้ตรวจอิสระให้ feedback เรื่อง auth tab focus ซึ่งแก้พร้อม regression แล้ว แต่ review รอบนั้นไม่จบเพราะ usage limit; ผลรายงานนี้อาศัยการตรวจ diff และ verification ของผู้ลงมือแก้ด้วย

## คำสั่งตรวจในเครื่อง

```powershell
npm run typecheck
npm test
npm run benchmark
npm run build
npm run start -- --port 3100
```

Tests ใช้ Node test runner, TypeScript และ dependency เดิม ไม่มีการติดต่อฐานข้อมูลจริง สำหรับเครื่องที่ sandbox จำกัด child process ใช้ `node --test --test-isolation=none tests/core.test.cjs tests/error-states.test.cjs` บน Node ที่รองรับตัวเลือกนี้

Cron ต้องตั้ง `CRON_SECRET` และส่ง `Authorization: Bearer <secret>` อย่าใส่ secret ในรายงานหรือ repository

## Production performance pass — 23 October 2026

This pass profiles the existing working tree, including its earlier uncommitted
changes. Its baseline is the production build at the start of this pass, not Git
HEAD or the earlier synthetic benchmark above. Existing unrelated work was
preserved. The selected test account was accessed read-only; it has one condo
and no payment, income or expense records.

### Measurement conditions and artifacts

- Windows kernel 10.0.26200, Intel Core i5-11400F (12 logical processors), 32 GiB RAM;
  Node 26.8.1, Next 16.1.1, Playwright 1.62.1, Chromium 151.0.7922.34.
- Local `next build` / `next start` at `127.0.0.1:3100`, no CPU/network
  throttling, desktop 1280×900 and mobile 375×812, Bangkok timezone, Thai locale,
  reduced motion. Builds, tests and other browser checks run outside profiling.
  Mobile measurements use a viewport on this desktop Chromium, not a physical
  phone. Real Supabase latency and remaining system activity appear in the ranges.
- Each phase covers 520 cases: ten repetitions in 52 route/device/data/cache
  groups, plus 60 first sidebar transitions and 80 independent settled-startup
  network samples. Login, dashboard, rent, financials and reports are covered,
  including filters, pagination, tabs, and opening/closing forms without saving.
- Isolated fixtures contain five condos/tenants and 100 or 1,000 rows **per**
  payment, income and expense table. REST fixture responses have 20 ms artificial
  latency; authentication and profile requests remain real. These runs exercise
  the production client without populating the database.
- Readiness means the heading is visible, displayed skeletons have disappeared,
  fonts are ready and two animation frames have elapsed. Slow auxiliary
  filter-option requests can finish later. Main-matrix request counts and bytes
  include requests completed by that point. Separate fresh-context startup
  measurements through 500 ms of network quiet provide total observed startup
  transfer; their requests are not intercepted.
- Captured metrics include FCP/LCP on cold loads, unexpected layout-shift sum,
  long tasks, initial scripting/layout time, heap at readiness, request timing and
  encoded bytes. The shift metric sums observations through readiness; it does
  not implement the official CLS session-window calculation. Action wall times
  include automation; Event Timing uses a 16 ms threshold and is **not field
  INP**. Interaction scripting/heap are not separately attributed.
- Full medians, minimums, maximums, sample counts and absolute differences are
  in [measurements.json](review-artifacts/performance/measurements.json).
  Reproduction commands and metric definitions are in
  [tests/PERFORMANCE.md](tests/PERFORMANCE.md). Raw Chrome traces stay local at
  `.performance/baseline-v2/*.trace.json` and `.performance/optimized-v2/*.trace.json`
  (26 per phase); they can contain private request URLs. Session state is ignored
  by Git and removed after verification.

### Ranked findings and retained changes

1. **Payment batch repeats Bangkok date formatting for every row.** The actual
   `fetchPayments` transformation with 1,000 synthetic rows took 50.4492 ms
   median (49.8625–52.5892, 15 runs) in the timer-free Node probe. Calculating
   today's Bangkok date once after the response reduced that to 0.0891 ms
   (0.0745–0.1718), an absolute reduction of 50.3601 ms. All rows in a response
   now also use the same date across Bangkok midnight. Paid status, ownership
   filtering, fields, error propagation and query invalidation remain intact.
   The 100-row probe fell from 5.1748 to 0.0643 ms. Empty responses add one date
   calculation (0.0030 to 0.1155 ms); no extra branch was added for that tiny cost.

2. **Empty pages load chart code they never render.** A production trace showed
   51.3 ms evaluating the 426,029-byte Recharts chunk. The HTML-referenced script
   set measured 436,707 gzip bytes on dashboard and 441,088 on reports. Moving
   the existing chart JSX into conditional imports reduced those sets to
   325,381 and 326,108 bytes: 111,326 and 114,980 bytes less. These gzip totals
   are offline sums, distinct from the observed network transfers below.
   Browser checks confirm empty dashboard/reports do not request the heavy
   chart library, while populated pages load it and finish rendering charts.
   Chart containers, labels and legends retain their original dimensions.

3. **Loaded condo names resize filters and move surrounding content.** The rent
   condo selector grew from 88 to 192 px after its options arrived. Reserving
   the existing responsive widths on rent, financials and reports prevents
   that movement. A delayed-response browser regression reproduces the original
   movement and passes with the fix. No table totals, pagination or query scope
   changed.

The chart split uses one shared dependency graph. An intermediate version with
separate monthly/category chart imports delivered two roughly 100 KB chart
chunks on populated reports, versus one roughly 113 KB chunk before splitting.
The final shared module avoids that duplication; its delivered bytes and visible
chart readiness are checked below. A small conditional module hook exposes
readiness directly and preserves cancellation/error propagation, avoiding the
installed renderer's 300 ms Suspense fallback retry throttle.

Sidebar prefetch experiments did not establish a reliable navigation gain, so
the original Next Link behavior was restored. A diagnostic also caught locator
retry backoff exaggerating some readiness times: a heading observed at 389 ms
by browser animation frames was reported at 826 ms by the automation wait. Both
builds were rebuilt from preserved sources and remeasured with frame-based
readiness (`animation-frame-v2`). Earlier polling measurements are excluded from
the final comparison. A delayed-content self-check verifies that the corrected
wait adds less than 200 ms, including two paint frames. Measurements stop during
substantial unrelated CPU contention. No new dependencies, cache layers,
database indexes or server query changes were introduced.

### Final browser comparison and verification

All timing cells are **median [minimum–maximum] in ms**, ten runs per cell. Difference is after minus before. Ranges retain outliers; overlapping ranges do not establish a latency improvement.

| Readiness scenario | Before | After | Difference |
| --- | ---: | ---: | ---: |
| Login desktop, cold (control) | 152.0 [146.1–185.7] | 159.5 [144.1–194.9] | +7.4 |
| Login mobile viewport, cold (control) | 151.6 [147.3–181.8] | 152.6 [148.2–167.2] | +1.0 |
| Rent 1,000 rows, desktop cold | 406.2 [377.3–651.7] | 358.0 [343.1–374.9] | -48.2 |
| Rent 1,000 rows, mobile viewport cold | 400.8 [386.5–467.0] | 370.1 [349.3–658.3] | -30.7 |
| Rent 1,000 rows, desktop warm | 97.3 [91.5–99.5] | 97.8 [95.8–98.7] | +0.5 |
| Rent 1,000 rows, mobile viewport warm | 216.6 [149.6–247.8] | 214.2 [148.6–231.0] | -2.5 |
| Dashboard 1,000 rows, desktop cold | 499.4 [457.6–528.8] | 439.5 [422.3–579.6] | -59.9 |
| Dashboard 1,000 rows, mobile viewport cold | 468.4 [440.7–527.4] | 462.1 [426.5–580.3] | -6.3 |
| Dashboard 100 rows, mobile viewport cold | 414.3 [397.0–459.5] | 484.1 [407.8–1,983.9] | +69.9 |
| Reports 1,000 rows, desktop cold | 468.7 [454.3–649.5] | 421.9 [402.3–462.7] | -46.8 |
| Reports 1,000 rows, mobile viewport cold | 463.9 [459.2–754.2] | 437.4 [417.9–554.1] | -26.5 |

Selected initial-render metrics (ten samples; heap in bytes, layout shift unitless):

| Metric | Before | After | Difference |
| --- | ---: | ---: | ---: |
| Rent desktop: layout-shift sum | 0.228113 [0.228068–0.228113] | 0.000034 [0.000034–0.000034] | -0.228079 |
| Rent desktop: long-task ms through readiness | 65.0 [61.0–155.0] | 0.0 [0.0–0.0] | -65.0 |
| Rent desktop: FCP ms | 302.0 [276.0–484.0] | 296.0 [280.0–308.0] | -6.0 |
| Rent desktop: observed LCP ms | 302.0 [276.0–484.0] | 296.0 [280.0–308.0] | -6.0 |
| Dashboard desktop: observed LCP ms | 492.0 [316.0–520.0] | 390.0 [356.0–536.0] | -102.0 |
| Reports desktop: observed LCP ms | 420.0 [412.0–592.0] | 346.0 [332.0–376.0] | -74.0 |
| Rent desktop: JS heap bytes at readiness | 7,619,786 [7,079,828–7,660,432] | 7,281,432 [7,139,084–7,419,424] | -338,354 |
| Reports desktop: JS heap bytes at readiness | 10,725,692 [10,513,404–10,992,000] | 11,515,912 [11,269,960–11,635,872] | +790,220 |

Rent desktop, 1,000 rows, cold-load interactions (wall time includes automation). Event Timing is a separate lab measure, not INP:

| Interaction | Before ms | After ms | Difference ms |
| --- | ---: | ---: | ---: |
| filter | 31.7 [26.6–57.6] | 30.3 [24.5–35.0] | -1.3 |
| pagination | 65.2 [59.9–119.3] | 62.6 [57.9–80.1] | -2.6 |
| form-open | 153.8 [120.9–256.1] | 134.3 [132.0–147.2] | -19.5 |
| form-close | 46.4 [35.7–71.1] | 46.1 [43.4–52.2] | -0.3 |
| Maximum observed Event Timing duration | 84.0 [72.0–136.0] | 72.0 [72.0–80.0] | -12.0 |

First sidebar navigation after source/network quiet, including mobile menu opening. Each cell contains ten runs:

| Scenario | Before ms | After ms | Difference ms |
| --- | ---: | ---: | ---: |
| desktop/dashboard->rent | 93.4 [88.6–101.8] | 95.0 [86.6–102.5] | +1.6 |
| desktop/rent->financials | 184.3 [171.1–259.9] | 167.9 [153.6–196.5] | -16.4 |
| desktop/rent->reports | 202.8 [168.5–240.6] | 189.5 [155.6–216.5] | -13.3 |
| mobile/dashboard->rent | 487.8 [217.3–522.4] | 487.6 [472.7–511.2] | -0.2 |
| mobile/rent->financials | 267.2 [255.3–331.3] | 292.0 [260.1–645.9] | +24.7 |
| mobile/rent->reports | 330.0 [316.1–373.9] | 287.8 [255.0–318.2] | -42.2 |

Independent **real-account startup transfer** through 500 ms network quiet. Values below are medians; full byte/count ranges are in the JSON. REST GET excludes CORS OPTIONS. These totals include Next route prefetch:

| Scenario | Requests before→after | Total bytes before→after | Difference bytes | JS bytes before→after | REST GET before→after |
| --- | ---: | ---: | ---: | ---: | ---: |
| desktop/dashboard | 94 → 92 | 1,065,924 → 840,016 | -225,908.0 | 901,914 → 676,033 | 6 → 6 |
| desktop/rent | 90 → 88 | 1,063,980.5 → 838,110 | -225,870.5 | 901,914 → 676,033 | 4 → 4 |
| desktop/financials | 92 → 90 | 1,064,939 → 839,056.5 | -225,882.5 | 901,914 → 676,033 | 5 → 5 |
| desktop/reports | 94 → 92 | 1,065,923.5 → 840,018 | -225,905.5 | 901,914 → 676,033 | 6 → 6 |
| mobile/dashboard | 33 → 32 | 535,882 → 424,068.5 | -111,813.5 | 403,635 → 291,833 | 6 → 6 |
| mobile/rent | 29 → 29 | 451,241 → 451,270.5 | +29.5 | 320,927 → 320,945 | 4 → 4 |
| mobile/financials | 31 → 31 | 453,249 → 453,305.5 | +56.5 | 321,990 → 322,035 | 5 → 5 |
| mobile/reports | 33 → 32 | 540,262 → 424,792 | -115,470.0 | 408,016 → 292,560 | 6 → 6 |

The strongest results are payment CPU, startup bytes and stable filter geometry.
Populated mobile chart pages also deliver less JavaScript: dashboard
403,635 → 399,317 bytes and reports 408,016 → 400,044 bytes through readiness.
Warm rent readiness is effectively unchanged. Some timing estimates worsened:
the mobile 100-row dashboard rose from 414.3 to 484.1 ms median; its after-run
cohort includes a profile GET response of 1,281.8 ms and document TTFB up to
894.1 ms. Those outliers remain included. Reports' desktop heap snapshot rose
by 790,220 bytes; these snapshots do not establish retained-memory or leak
behavior. There is no claim that every route or resource metric improved.

Validation completed:

- 71/71 Node tests pass, including the midnight batch regression, null/empty/error responses, ownership filtering, chart-load cancellation/errors and harness summary checks. The sandbox-compatible command is `node --test --test-isolation=none tests/core.test.cjs tests/design-system.test.cjs tests/error-states.test.cjs tests/ui-feedback.test.cjs tests/performance-harness.test.cjs tests/chart-module.test.cjs`.
- Type checking and the final production build pass. `git diff --check` passes with existing LF/CRLF warnings. The older `next lint` tooling issue remains outside this pass.
- Production browser regressions pass: frame-based readiness, stable condo filter position, no chart library on empty pages, one chart dependency graph with all two dashboard/four report charts rendered, and fixed mobile chart/legend footprint during delayed delivery.
- All 520 route cases, 60 first navigations and 80 startup-transfer samples complete in each final phase. Filters, pagination, dashboard/report tabs and form open/close run without page exceptions or unexpected mutation attempts.
- 24 production layout checks with 1,000-row fixtures pass at 320/375/1280 px in light/dark themes, with positive chart dimensions and no unintended outer/main overflow. Sixteen isolated component state checks cover normal/loading/empty/error pages; retry recovery is checked on rent, financials and reports. Preview async chunks load successfully. Account display details are masked in the twelve saved screenshots, including four below-fold chart views.
- Read-only independent review checked the payment/date change, module lifecycle and chart extraction, and recommended the shared module; browser checks validate its delivered graph. The signed-in profiler session file is removed after checks; the application session is not signed out.

Remaining limits: populated Supabase query/server performance, field INP,
network-constrained devices and mutation workflows are not established by these
local read-only measurements. Existing React Query caching/scoping, small public
placeholder assets and self-hosted fonts had no demonstrated bottleneck that
justified changing them in this pass.
