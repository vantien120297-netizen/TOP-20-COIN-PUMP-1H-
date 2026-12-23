# TOP 20 COIN PUMP 1H – RADAR SERVER V2.3

Máy chủ trung gian chạy độc lập với GitHub Pages/PWA. Scanner tự chạy ngay khi server khởi động và lặp theo `SCAN_INTERVAL_MS` (mặc định 60 giây).

## Chức năng hiện có
- Lấy dữ liệu Binance Spot USDT; phân tích nhóm 100 coin tăng 24H và 80 coin có quote volume cao nhất, giống logic V2.2.
- Tính Radar Score, Confidence Score, PUMP, EARLY và BREAKOUT theo công thức V2.2.
- Theo dõi tín hiệu PENDING từ toàn bộ ticker 24h mỗi chu kỳ, kể cả khi coin rời khỏi nhóm phân tích.
- Lưu lịch sử tập trung bằng SQLite trong Docker volume `radar_data`.
- Đánh giá WIN +3% trước LOSS -2%; hết 60 phút là EXPIRED.
- API: `/health`, `/api/status`, `/api/market`, `/api/signals`, `/api/performance`.
- `POST /api/scan` được bảo vệ bằng ADMIN_TOKEN.

## Cấu trúc
```
server/
├── src/
│   ├── index.js
│   ├── scanner.js
│   └── database.js
├── Dockerfile
├── docker-compose.yml
├── package.json
├── .env.example
└── README_VI.md
```

## Triển khai trên Ubuntu VPS
Yêu cầu đề xuất: Ubuntu 24.04 LTS, 2 vCPU, 4 GB RAM, SSD 40 GB; Docker Engine và Docker Compose plugin.

1. Clone repository và chuyển vào thư mục server:
   `git clone https://github.com/vantien120297-netizen/TOP-20-COIN-PUMP-1H-.git`
   `cd TOP-20-COIN-PUMP-1H-/server`
2. Tạo cấu hình:
   `cp .env.example .env`
3. Đổi ADMIN_TOKEN thành chuỗi bí mật dài, ngẫu nhiên. Không commit file .env.
4. Cài và chạy:
   `docker compose up -d --build`
5. Kiểm tra:
   `docker compose ps`
   `curl http://127.0.0.1:8080/health`
   `curl http://127.0.0.1:8080/api/status`
6. Xem log:
   `docker compose logs -f --tail=100 radar-server`

Container tự khởi động lại sau reboot nhờ `restart: unless-stopped`. Database nằm trong Docker volume, không nằm trong container.

## API
- `GET /health`: kiểm tra tiến trình.
- `GET /api/status`: trạng thái server, lần quét cuối, cấu hình.
- `GET /api/market`: TOP 20 và EARLY mới nhất.
- `GET /api/signals?limit=100`: lịch sử tín hiệu.
- `GET /api/performance`: tổng tín hiệu, WIN, LOSS, PENDING, EXPIRED và win rate.
- `POST /api/scan`: quét thủ công; header `Authorization: Bearer <ADMIN_TOKEN>`.

## Quan trọng trước khi sử dụng
- Đây là service backend độc lập; frontend GitHub Pages V2.2 chưa được chuyển sang đọc API server trong commit này. Cần bước tích hợp frontend sau khi VPS có URL HTTPS.
- Chưa tích hợp Firebase FCM/Web Push. Máy chủ hiện quét và lưu dữ liệu; chưa gửi push notification tới iPhone.
- Đánh giá kết quả dựa trên snapshot mỗi chu kỳ quét, không phải tick-by-tick; nếu trong khoảng giữa hai snapshot giá chạm cả hai ngưỡng thì không xác định được thứ tự chính xác.
- Dữ liệu lịch sử mới bắt đầu khi server chạy; không có dữ liệu hồi tố.
- Radar Score/Confidence Score giữ nguyên heuristic V2.2, chưa phải xác suất thắng/backtest.
- Cần cấu hình HTTPS reverse proxy (ví dụ Caddy) trước khi mở API cho internet. Không mở trực tiếp cổng 8080 ra internet.
