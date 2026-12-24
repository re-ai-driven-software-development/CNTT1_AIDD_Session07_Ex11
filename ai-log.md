# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào |
|---|---|---|---|
| 1 | `Đọc docs/specs/weekly-booking.md, AGENTS.md và kiểm thử ứng dụng ex11/app hiện tại cho từng câu trong spec lẫn tình huống ngoài spec (ngày đã qua, đổi giờ buổi trong chuỗi, trùng toàn bộ tuần...). Chưa sửa code, liệt kê và phân loại mọi chỗ lệch.` | Trả về danh sách các chỗ lệch (`code sai` và `spec không nói`), đối chiếu dòng code cụ thể ở `BookingForm.jsx`, `MyBookings.jsx` và `server/index.js`. | Chạy `npm run server`, `npm run dev`, bấm thử trực tiếp trên Chrome (`http://localhost:5190`), chạy `npm run show:bookings` xem bảng SQLite và lưu ảnh chụp gốc `evidence/01..04`. |
| 2 | `Ghi bảng phân loại, xếp thứ tự sửa theo mức nguy hiểm vào answers.md; bổ sung các tình huống "spec không nói" vào docs/specs/weekly-booking.md; sau đó lập docs/plans/weekly-booking.md chia task nhỏ từ dưới lên. Chưa sửa code.` | Tạo `answers.md`, cập nhật `docs/specs/weekly-booking.md` (thêm hành vi & tiêu chí 4–7) và tạo `docs/plans/weekly-booking.md` gồm 7 task. | Đọc duyệt từng cột trong `answers.md`, rà lại tiêu chí nghiệm thu mới trong spec để chắc chắn không có câu nước đôi và giữ nguyên nguyên tắc `AGENTS.md`. |
| 3 | `Thực hiện sửa lần lượt theo docs/plans/weekly-booking.md (ưu tiên mức nguy hiểm cao trước), chạy npm run build và kiểm tra lại toàn bộ 7 tiêu chí trên web cùng npm run show:bookings.` | Cập nhật `server/index.js`, `src/BookingForm.jsx`, `src/MyBookings.jsx`, `src/styles.css` và báo `vite build` sạch. | Xóa `server/data.db` để test từ dữ liệu sạch, bấm thử đủ 7 tiêu chí trên Chrome headless, kiểm tra `npm run show:bookings` thấy dữ liệu DB khớp và chụp ảnh `evidence/05..10`. |

## 2. Quyết định đã chốt

| Tình huống | Bạn chọn | Lý do |
|---|---|---|
| Hủy các buổi còn lại từ một buổi trong chuỗi | Chỉ hủy các buổi có `date >= buổi đang chọn`, giữ nguyên các buổi trước đó | Đúng spec và tránh mất dữ liệu các buổi đã họp trước đó như chị Linh phản ánh. |
| Trùng một vài tuần khi đặt chuỗi | Chưa đặt gì, liệt kê ngày trùng dạng `Thứ ..., DD/MM/YYYY` và hiện 2 nút `"Đặt các tuần còn trống"` / `"Thôi"` | Đúng tiêu chí nghiệm thu số 2 của spec; nếu chỉ còn 1 tuần trống thì tạo buổi đơn (`series_id = null`), còn >= 2 tuần trống thì gắn `series_id`. |
| Trùng tất cả các tuần trong chuỗi | Chưa đặt gì, liệt kê ngày trùng và chỉ hiện nút `"Thôi"` | Không còn tuần trống nào nên không thể hiện nút `"Đặt các tuần còn trống"`. |
| Đổi giờ 1 buổi thuộc chuỗi lặp | Cho đổi giờ buổi đơn lẻ (từ hôm nay trở đi) và giữ nguyên `series_id` | Bảo toàn nhãn `"Lặp hằng tuần"` và liên kết chuỗi khi cần hủy các buổi còn lại sau này, không làm mất cấu trúc chuỗi. |
| Đặt lịch hoặc đổi giờ cho ngày đã qua | Chặn đặt ngày `< hôm nay` và khóa/ẩn nút `"Đổi giờ"` cho buổi `< hôm nay` (API trả `400`) | Ngăn phát sinh dữ liệu giả trong quá khứ và bảo vệ lịch sử cuộc họp đã diễn ra. |

## 3. Một chỗ agent làm lệch, làm thiếu hoặc tự đoán

- Lệch gì: Ở sản phẩm ban đầu `ex11/app` (do agent trước thực hiện), có 3 lỗi lệch trực tiếp so với `docs/specs/weekly-booking.md`: (1) `Hủy các buổi còn lại` hủy luôn các buổi trước đó vì thiếu điều kiện `date >= current.date`, (2) trùng 1 phần tuần trả lỗi `409` chặn cả chuỗi thay vì cho chọn `"Đặt các tuần còn trống"` / `"Thôi"`, (3) cho đặt tới `52` tuần thay vì giới hạn `2–12` tuần; ngoài ra khi đổi giờ 1 buổi trong chuỗi bị mất `series_id`.
- Phát hiện bằng cách nào: Bấm thử từng tiêu chí trên trình duyệt (`http://localhost:5190`), đối chiếu kết quả bảng `bookings` qua `npm run show:bookings` và đọc mã nguồn `server/index.js`, `src/BookingForm.jsx`, `src/MyBookings.jsx`.
- Đã xử lý và kiểm lại ra sao: Phân loại toàn bộ vào `answers.md`, bổ sung spec và lập plan trước khi sửa; sửa backend + frontend theo plan, chạy `npm run build` thành công, test lại toàn bộ 7 tiêu chí nghiệm thu trên Chrome (`evidence/05..10`) và kiểm tra DB bằng `npm run show:bookings` (tất cả đều khớp spec, không mất buổi trước khi hủy tiếp, giữ nguyên `series_id` khi đổi giờ).
