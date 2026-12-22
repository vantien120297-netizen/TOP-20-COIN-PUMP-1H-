# V2.2 – PUMP Performance & Signal History

## Chức năng
- Lưu tự động mỗi tín hiệu PUMP (điều kiện gốc: tăng >= 5%/1H và Volume Spike >= 2x).
- Lưu cặp giao dịch, thời điểm, giá ghi nhận, Change 1H/24H, Volume Spike, Radar Score, Confidence Score và trạng thái Breakout.
- Theo dõi các mốc 15, 30 và 60 phút; ghi giá quan sát và % thay đổi tại từng mốc.
- Theo dõi MFE/MAE theo các lần quét khi ứng dụng đang hoạt động.
- Bảng thống kê tổng tín hiệu, thắng, thua, đang theo dõi và tỷ lệ thành công.
- Xuất lịch sử CSV để lưu trữ/phân tích.

## Quy tắc đánh giá mặc định
- Thành công: giá quan sát tăng ít nhất +3% trước khi giá quan sát giảm -2%.
- Thất bại: giá quan sát giảm ít nhất -2% trước khi giá quan sát tăng +3%.
- Hết hạn: sau 60 phút chưa chạm ngưỡng; không đưa vào mẫu số tỷ lệ thành công.
- Tỷ lệ thành công = số tín hiệu thành công / (thành công + thất bại) x 100%.
- Đây là thống kê theo giá được quan sát mỗi chu kỳ quét 60 giây, không phải tick-by-tick; không thể xác định thứ tự biến động bên trong khoảng giữa hai lần quét.
- Confidence Score vẫn là heuristic, không phải xác suất thắng.

## Cơ sở dữ liệu
- Dùng IndexedDB trên trình duyệt/thiết bị, database: radar-pump-history, object store: signals.
- Dữ liệu tồn tại qua các lần mở ứng dụng và cập nhật PWA trên cùng trình duyệt.
- Không tự đồng bộ giữa iPhone, máy tính hoặc các thiết bị khác. Muốn đồng bộ cloud nhiều thiết bị cần cấu hình backend (ví dụ Supabase) riêng.
- Lịch sử bắt đầu được ghi từ lần quét sau khi cài bản V2.2; không thể tạo dữ liệu lịch sử cho tín hiệu đã xảy ra trước đó.
- Nên xuất CSV định kỳ để sao lưu. Xóa dữ liệu website/trình duyệt có thể làm mất cơ sở dữ liệu cục bộ.

## Kiểm thử
- JavaScript syntax check: PASS.
- Đã xác nhận các phần tử giao diện bắt buộc có trong index.html.
- Cần kiểm thử thực tế trên Safari/iPhone và xác nhận IndexedDB/CSV trên thiết bị.
