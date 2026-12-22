TOP 20 COIN PUMP 1H – RADAR PRO iOS PWA
PHIÊN BẢN: V2.1 SIGNAL FILTER

TÍNH NĂNG
- Binance Spot USDT, chỉ đọc dữ liệu công khai, không cần API key.
- Universe: Top 100 cặp tăng 24H + 80 cặp USDT có quote volume 24H cao nhất; quote volume tối thiểu 100.000 USDT.
- Quét tối đa 8 tác vụ đồng thời, phân tích 106 nến 1 phút.
- TOP 20 xếp theo % tăng 1H.
- PUMP: tăng >= 5%/1H và Volume Spike >= 2x.
- EARLY: ngoài Top 100 tăng 24H, tăng >= 2%/1H và Volume Spike >= 2x.
- BREAKOUT: giá hiện tại vượt đỉnh 20 nến 1 phút đã đóng.
- Tự quét 60 giây khi trang đang hiển thị; quét lại khi quay lại ứng dụng.

BỘ LỌC V2.1
- Độ mạnh dựa trên Radar Score: RẤT MẠNH >=80; MẠNH 65–79; TRUNG BÌNH 50–64; YẾU <50.
- Độ tin cậy: lọc từ 60, 70 hoặc 80 điểm.
- Hai bộ lọc kết hợp đồng thời (AND), áp dụng cho TOP 20 và EARLY RADAR.
- Radar Score: Momentum tối đa 35; Volume tối đa 30; Breakout 20; Pump 15.
- Confidence heuristic: Momentum tối đa 30 (chuẩn hóa +8%/1H); Volume tối đa 30 (chuẩn hóa 3x); Breakout 20; xu hướng 24H tối đa 10 (chuẩn hóa +20%); thanh khoản 1H tối đa 10 (chuẩn hóa 500.000 USDT).
- Điểm tin cậy chỉ là thang đánh giá kỹ thuật heuristic, KHÔNG phải xác suất thắng hoặc độ chính xác đã kiểm chứng. Chưa backtest.

CÀI ĐẶT IPHONE
1. Hosting PWA qua HTTPS (có thể dùng GitHub Pages).
2. Mở website bằng Safari.
3. Chọn Chia sẻ > Thêm vào Màn hình chính.
4. Mở biểu tượng RADAR PRO, cấp quyền thông báo nếu muốn.

GIỚI HẠN
- Bản PWA không có backend/VPS: iOS có thể tạm dừng quét khi ứng dụng ở nền hoặc màn hình khóa; không đảm bảo cảnh báo khi đã đóng.
- Notifications trên iOS yêu cầu PWA được thêm vào Màn hình chính, HTTPS và người dùng cấp quyền.
- Binance có thể giới hạn API hoặc gặp lỗi mạng/CORS.
- Không kết nối tài khoản, không đặt lệnh, không cung cấp tín hiệu bảo đảm lợi nhuận.

MÃ NGUỒN
- index.html, app.js, style.css, manifest.webmanifest, sw.js, icons/icon.svg.
