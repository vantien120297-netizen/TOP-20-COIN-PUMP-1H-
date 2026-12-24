# TOP-20 COIN PUMP 1H – EARLY ENTRY PRO V2.5

## Mô hình
- PWA tĩnh tại GitHub Pages: thư mục `v2.5-cloudflare/`.
- Quét định kỳ bằng Cloudflare Workers Cron, không VPS.
- Lịch sử và subscription lưu Cloudflare D1.
- Giá thị trường từ Binance Spot Public API.
- Không cần API key Binance, không đặt lệnh tự động.

## Tính năng
- EARLY ENTRY: Change 24H <= 12%, Confidence <= 65, Change 1H từ 1% đến dưới 5%, Volume Spike 2x–20x.
- EARLY SCORE 0–100.
- Entry zone: -0,3% đến +0,2% quanh giá tín hiệu.
- SL: -2,5%; TP1: +3%; TP2: +5%.
- Cron mỗi 2 phút; tối đa 22 cặp phân tích mỗi lần.
- D1 lưu lịch sử; Web Push khi có tín hiệu mới.
- Các tham số là giả thuyết thử nghiệm, chưa chứng minh lợi nhuận.

## Deploy Cloudflare
1. Cài Node.js LTS.
2. Mở terminal trong `cloudflare-worker`, chạy `npm install`.
3. `npx wrangler login`.
4. `npx wrangler d1 create top20-radar-db`; sao chép database_id vào wrangler.toml.
5. `npx wrangler d1 execute top20-radar-db --remote --file=./schema.sql`.
6. Tạo VAPID key pair bằng công cụ web-push trên máy tính.
7. Chạy `npx wrangler secret put VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
8. Chạy `npx wrangler deploy`; lưu URL workers.dev.
9. Điền URL Worker và VAPID public key vào `../config.js`, commit lại GitHub.
10. Kiểm tra `/health`, `/api/status`, `/api/market`.

## GitHub Pages
URL dự kiến: https://vantien120297-netizen.github.io/TOP-20-COIN-PUMP-1H-/v2.5-cloudflare/
Giữ nguyên thư mục gốc 2.4; bản 2.5 nằm trong thư mục riêng.

## iPhone
Mở URL bằng Safari > Chia sẻ > Thêm vào Màn hình chính > mở PWA > Bật Web Push.
Push cần iOS/iPadOS 16.4+, HTTPS và quyền thông báo. Giao nhận phụ thuộc trình duyệt và dịch vụ push.

## Giới hạn
- Gói miễn phí có quota; chỉ phân tích 22 cặp/chu kỳ.
- Kết quả được quan sát theo chu kỳ 2 phút, không phải tick-by-tick.
- Nếu giá chạm TP và SL giữa hai lần quét, không biết thứ tự chạm.
- Không thể đảm bảo thông báo giao nhận tức thời.
- Kiểm thử paper trading trước khi dùng vốn thật.
