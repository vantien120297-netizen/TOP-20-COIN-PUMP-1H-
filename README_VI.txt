TOP 20 COIN PUMP 1H – RADAR PRO iOS (PORT TỪ ANDROID V2.0)

MỤC TIÊU
- Bản PWA này chuyển thuật toán và các thông tin hiển thị cốt lõi từ mã nguồn TOP20_COIN_PUMP_1H_ANDROID_V2.zip.
- Không bổ sung bộ lọc/chiến lược mới; không dùng VPS.
- PWA chạy quét trực tiếp Binance Spot khi đang mở và hiển thị trên iPhone.

GIỮ NGUYÊN THEO ANDROID V2
- Binance Spot, quote USDT, trạng thái TRADING, isSpotTradingAllowed (nếu API không trả trường này thì mặc định true).
- Loại các mã kết thúc bằng UPUSDT, DOWNUSDT, BULLUSDT, BEARUSDT.
- Chỉ xét cặp có quoteVolume 24H >= 100,000 USDT.
- Universe: Top 100 theo priceChangePercent 24H + 80 cặp quoteVolume 24H cao nhất; loại trùng.
- Quét tối đa 8 tác vụ đồng thời.
- Lấy 106 nến 1m cho mỗi cặp.
- Tăng 1H = (close nến cuối / open nến tại index length-61 - 1) * 100.
- Volume Spike = tổng quote volume 5 nến cuối / trung bình 20 nhóm, mỗi nhóm 5 nến liền trước.
- Breakout = close nến cuối > high của 20 nến trước đó.
- Pump = tăng >= 5%/1H và Volume Spike >= 2x.
- Early Radar = ngoài Top 100 tăng 24H, tăng >= 2%/1H và Volume Spike >= 2x; hiển thị tối đa 10 coin theo thứ tự tăng 1H giảm dần.
- Top 20 xếp theo % tăng 1H giảm dần.
- Radar Score: min(max(change1h,0)/10,1)*35 + min(max(volumeSpike,0)/4,1)*30 + 20 nếu Breakout + 15 nếu Pump; lấy phần nguyên và giới hạn 0–100.
- Cảnh báo kiểu Android V2 kích hoạt khi change1h >= 5% (không bắt buộc Volume Spike >=2x); cảnh báo được chống lặp cho đến khi tín hiệu xuống dưới 5%.
- Tự quét mỗi 60 giây khi trang đang hiển thị; quét ngay khi mở lại.

CÀI TRÊN IPHONE
PWA cần được phục vụ qua HTTPS. Không cần VPS nhưng cần hosting web tĩnh HTTPS (ví dụ GitHub Pages hoặc Cloudflare Pages).
1. Giải nén ZIP trên Windows.
2. Đưa các file trong thư mục lên một hosting tĩnh hỗ trợ HTTPS.
3. Mở URL HTTPS bằng Safari trên iPhone.
4. Chọn Chia sẻ > Thêm vào Màn hình chính > Thêm.
5. Mở biểu tượng RADAR PRO.
6. Nhấn BẬT THÔNG BÁO nếu muốn cấp quyền thông báo khi PWA đang hoạt động, sau đó nhấn QUÉT NGAY.

GIỚI HẠN
- Không có backend/VPS: không có tiến trình quét liên tục khi PWA bị iOS đưa vào nền hoặc màn hình khóa. Không đảm bảo nhận cảnh báo khi app ở nền/đã đóng.
- Web Notifications trên iOS cần PWA được thêm vào Màn hình chính, HTTPS và người dùng cấp quyền; thời điểm hiển thị vẫn phụ thuộc trạng thái hoạt động và chính sách iOS.
- Bản Android V2 cũng ghi rõ chu kỳ 60 giây được đảm bảo ở foreground; Android có thể trì hoãn nền do Doze.
- Mã nguồn Android V2 ghi chú chưa được biên dịch/kiểm thử trên thiết bị thực. Bản PWA này đã được kiểm tra cú pháp JavaScript, chưa được kiểm thử end-to-end trên iPhone.
- Binance có thể giới hạn tần suất/API hoặc CORS/network làm một số lần quét lỗi; ứng dụng sẽ báo lỗi và có thể thử lại.
- Chỉ đọc dữ liệu thị trường, không cần API key, không đặt lệnh.
