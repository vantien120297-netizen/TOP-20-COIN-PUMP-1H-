# Phiên bản V2.5 – EARLY ENTRY PRO (PWA + Cloudflare)

Phiên bản mới được đặt trong thư mục riêng để không ghi đè PWA 2.4 hiện tại.

- Mã nguồn PWA: [v2.5-cloudflare](./v2.5-cloudflare/)
- Hướng dẫn cài đặt: [README tiếng Việt](./v2.5-cloudflare/README_VI.md)
- Cloudflare Worker + D1: [cloudflare-worker](./v2.5-cloudflare/cloudflare-worker/)

## Mô hình triển khai
- Frontend: GitHub Pages.
- Quét nền và Web Push: Cloudflare Workers Cron.
- Lưu tín hiệu: Cloudflare D1.
- Không sử dụng VPS.

## Trạng thái
Đã đưa mã nguồn V2.5 lên repository. Chưa cấu hình tài khoản Cloudflare, D1, VAPID hoặc URL Worker trong config.js; vì vậy chưa bật quét nền và Web Push thực tế. Cần hoàn tất các bước trong README trước khi sử dụng.
