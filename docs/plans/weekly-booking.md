# Plan: Sửa các chỗ lệch spec & bổ sung trường hợp biên cho Đặt lịch lặp hằng tuần

Thứ tự thực hiện đi từ dưới lên (**Database/Validation helper → API → Giao diện → Kiểm thử & Nghiệm thu**) và ưu tiên các hạng mục mức nguy hiểm **cao** trước.

## Task 1: Helper ngày và kiểm tra dữ liệu đầu vào dùng chung
- **File sẽ sửa:** `server/index.js`
- **Kết quả mong đợi:**
  - Có helper lấy ngày hôm nay theo giờ địa phương (`YYYY-MM-DD`) để kiểm tra `date < today`.
  - Có helper định dạng ngày trùng theo quy ước `Thứ ..., DD/MM/YYYY` (hoặc `Thứ ..., DD/MM`).
  - Giới hạn `repeatWeeks` là số nguyên trong khoảng `1..12`; sai khoảng trả `400` với thông báo `"Số tuần phải là số nguyên từ 1 đến 12 (1 là không lặp)"`.
- **Cách kiểm:** Gửi thử request tạo lịch với `repeatWeeks = 0`, `13`, ngày quá khứ `2025-01-06` và kiểm tra HTTP `400` cùng thông báo tiếng Việt, DB không thêm dòng.

## Task 2: Sửa API `PATCH /api/bookings/:id/cancel` cho `scope=following` (Mức cao - STT 1)
- **File sẽ sửa:** `server/index.js`
- **Kết quả mong đợi:**
  - Khi `scope=following` và dòng đang chọn có `series_id`: lấy `date` của dòng đang chọn (`id`), chỉ cập nhật `cancelled_at` cho các dòng có `series_id = ? AND date >= ? AND cancelled_at IS NULL`.
  - Các buổi trước đó (`date < current.date`) giữ nguyên `cancelled_at IS NULL`.
- **Cách kiểm:** Tạo chuỗi 3 tuần, gọi hủy `scope=following` từ buổi tuần 2, chạy `npm run show:bookings` xác nhận tuần 1 còn `cancelled_at = null`, tuần 2 và 3 có `cancelled_at`.

## Task 3: Sửa API `POST /api/bookings` cho trùng một phần / toàn bộ tuần & ngày quá khứ (Mức cao - STT 2, 3, 5, 7, 8, 9)
- **File sẽ sửa:** `server/index.js`
- **Kết quả mong đợi:**
  - Chặn ngày quá khứ (`date < today`) trả `400` `"Không thể đặt lịch cho ngày đã qua"`.
  - Kiểm tra trùng theo từng ngày trong danh sách `dates`.
  - Nếu có ngày trùng và client chưa gửi cờ `skipConflicts: true`: trả `409` kèm `{ error, conflicts, availableDates, allConflicted }` (chưa ghi DB).
  - Nếu có ngày trùng và client gửi `skipConflicts: true`:
    - Nếu `availableDates.length === 0`: trả `409` báo tất cả các tuần đều đã có người đặt.
    - Nếu `availableDates.length >= 1`: chỉ tạo các buổi ở `availableDates`; gắn `series_id` khi số buổi được tạo `>= 2`, để `series_id = null` khi chỉ có `1` buổi.
- **Cách kiểm:** Thử đặt 3 tuần trùng tuần 2 (lần 1 không `skipConflicts` → trả `409` với `conflicts` & `availableDates`; lần 2 có `skipConflicts: true` → tạo 2 buổi); thử đặt 2 tuần trùng cả 2 → `allConflicted: true`.

## Task 4: Sửa API `PATCH /api/bookings/:id/reschedule` (Mức cao/thấp - STT 4, 6)
- **File sẽ sửa:** `server/index.js`
- **Kết quả mong đợi:**
  - Chặn đổi giờ buổi có `existing.date < today` (trả `400` `"Không thể đổi giờ buổi đã qua"`).
  - Khi tạo dòng mới thay thế dòng cũ, chép nguyên `existing.series_id` sang dòng mới và trả về `booking` có `seriesId`.
- **Cách kiểm:** Đổi giờ tuần 1 của chuỗi 2 tuần (ngày tương lai), kiểm tra `npm run show:bookings` thấy dòng mới giữ nguyên `series_id`; thử đổi giờ buổi quá khứ trả `400`.

## Task 5: Cập nhật UI `BookingForm.jsx` (Mức cao/thấp - STT 2, 3, 5, 7, 8, 9, 10)
- **File sẽ sửa:** `src/BookingForm.jsx`, `src/styles.css`
- **Kết quả mong đợi:**
  - Giới hạn `repeatWeeks` ở `1..12`, dùng `noValidate` (hoặc kiểm tra trong submit) để luôn hiển thị thông báo lỗi tiếng Việt rõ ràng khi nhập `13` hay `0`, ngày quá khứ (`date < today`).
  - Khi API trả `409` có `conflicts`:
    - Hiển thị danh sách ngày trùng dễ đọc.
    - Nếu `availableDates.length > 0`: hiển thị 2 nút **"Đặt các tuần còn trống"** (gửi lại với `skipConflicts: true`) và **"Thôi"** (đóng hộp lựa chọn, không đặt gì).
    - Nếu `availableDates.length === 0`: thông báo tất cả các tuần đều đã có người đặt và chỉ hiện nút **"Thôi"**.
  - Khi sửa lại dữ liệu form thì xóa trạng thái lựa chọn trùng cũ.
- **Cách kiểm:** Bấm thử trên trình duyệt các case: đặt 13 tuần, đặt ngày quá khứ, đặt 3 tuần trùng tuần 2 rồi bấm "Thôi" và "Đặt các tuần còn trống", đặt 2 tuần trùng cả 2.

## Task 6: Cập nhật UI `MyBookings.jsx` (Mức cao/thấp - STT 1, 4, 6)
- **File sẽ sửa:** `src/MyBookings.jsx`
- **Kết quả mong đợi:**
  - Khi bấm **"Hủy các buổi còn lại"** trên một thẻ: chỉ loại bỏ khỏi state các thẻ có `item.seriesId === target.seriesId && item.date >= target.date` (giữ nguyên các buổi trước đó).
  - Với buổi có `date < today`: ẩn hoặc vô hiệu hóa nút **"Đổi giờ"** để không sửa lịch sử cuộc họp đã diễn ra.
  - Khi đổi giờ thành công 1 buổi thuộc chuỗi, thẻ mới vẫn giữ `seriesId` và nhãn `"Lặp hằng tuần"`.
- **Cách kiểm:** Bấm thử trên trình duyệt chuỗi 3 tuần → hủy các buổi còn lại từ tuần 2 → xác nhận tuần 1 còn, tuần 2 và 3 biến mất; thử đổi giờ tuần 1 của chuỗi → giữ nhãn `"Lặp hằng tuần"`; kiểm tra buổi quá khứ không cho đổi giờ.

## Task 7: Build sạch, kiểm thử toàn bộ tiêu chí nghiệm thu & chụp bằng chứng
- **File liên quan:** toàn bộ `ex11/app`, `evidence/`
- **Kết quả mong đợi:** `npm run build` thành công không lỗi; toàn bộ 7 tiêu chí nghiệm thu trong `docs/specs/weekly-booking.md` đều đạt khi bấm thực tế trên web và kiểm tra qua `npm run show:bookings`.
- **Cách kiểm:** Reset `server/data.db`, chạy `npm run build`, khởi động server + Vite, test 7 tiêu chí trên Chrome, chạy `npm run show:bookings` và lưu ảnh chụp vào `evidence/`.
