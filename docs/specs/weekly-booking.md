# Spec: Đặt lịch lặp hằng tuần

## Vấn đề
Họp giao ban tuần nào cũng có mà phải đặt từng tuần.

## Phạm vi
- Làm: đặt chuỗi 2 đến 12 tuần cùng thứ, cùng giờ; hủy một buổi hoặc các buổi còn lại; đổi giờ một buổi đơn lẻ (kể cả buổi thuộc chuỗi) cho các ngày từ hôm nay trở đi.
- Không làm: chọn nhiều thứ trong tuần; ngày kết thúc; sửa hàng loạt cả chuỗi; đặt hoặc đổi giờ cho ngày đã qua.

## Hành vi
1. Số tuần mặc định là `1` (không lặp). Chuỗi lặp chỉ nhận số nguyên từ `2` đến `12` tuần. Ngoài khoảng `1..12` thì từ chối với thông báo tiếng Việt.
2. Không cho phép đặt lịch (đơn hoặc lặp) với ngày trước ngày hiện tại (`date < hôm nay`).
3. Khi đặt chuỗi và có **một vài tuần bị trùng**: chưa đặt gì, liệt kê các ngày trùng (theo định dạng `Thứ ..., DD/MM/YYYY`), đồng thời cho người dùng chọn **"Đặt các tuần còn trống"** hoặc **"Thôi"**.
4. Nếu người dùng chọn **"Đặt các tuần còn trống"**:
   - Nếu số tuần trống thực tế `>= 2`: tạo các buổi trống cùng `series_id` và gắn nhãn `"Lặp hằng tuần"`.
   - Nếu chỉ còn `1` tuần trống: tạo 1 buổi đơn (`series_id = NULL`, không gắn nhãn `"Lặp hằng tuần"`).
5. Nếu **tất cả** các tuần trong chuỗi đều bị trùng (0 tuần trống): chưa đặt gì, liệt kê các ngày trùng và thông báo tất cả các tuần đều đã có người đặt; chỉ cho chọn **"Thôi"** (không hiện nút **"Đặt các tuần còn trống"**).
6. Mỗi buổi thuộc chuỗi có `series_id` hiển thị là một thẻ có nhãn `"Lặp hằng tuần"`.
7. **"Hủy các buổi còn lại"** hủy (ghi `cancelled_at` và ẩn khỏi "Lịch của tôi") từ buổi đang chọn về sau (`date >= ngày của buổi đang chọn`); các buổi trước đó trong chuỗi giữ nguyên.
8. **Đổi giờ** một buổi đơn lẻ thuộc chuỗi lặp (với ngày từ hôm nay trở đi): hủy dòng cũ bằng `cancelled_at` và tạo dòng mới giữ nguyên `series_id` (giữ nhãn `"Lặp hằng tuần"` và vẫn thuộc chuỗi nếu sau này hủy các buổi còn lại). Không cho phép đổi giờ buổi có ngày đã qua (`date < hôm nay`).

## Trường hợp biên
- Đặt `13` tuần trở lên hoặc `0` / số âm / số thập phân: bị từ chối, không ghi DB.
- Đặt vào ngày đã qua: bị từ chối, không ghi DB.
- Cộng `7` ngày qua cuối tháng hoặc qua năm mới (ví dụ `28/12` → `04/01`): tính đúng ngày dương lịch.
- Khung giờ đã có lịch bị hủy (`cancelled_at IS NOT NULL`): không tính là trùng, cho phép đặt lại.
- Đổi giờ 1 buổi trong chuỗi bị trùng với lịch khác cùng phòng, cùng ngày: từ chối `409`, giữ nguyên buổi cũ.
- Đổi giờ 1 buổi thuộc ngày đã qua: từ chối ở cả UI và API.

## Tiêu chí nghiệm thu
1. Đặt `13` tuần bị từ chối, hiện thông báo lỗi tiếng Việt, không tạo dòng mới trong DB.
2. Có lịch ở tuần thứ hai, đặt `3` tuần: thấy ngày trùng và hai lựa chọn **"Đặt các tuần còn trống"** và **"Thôi"**; bấm **"Thôi"** thì không tạo gì; bấm **"Đặt các tuần còn trống"** thì tạo `2` buổi trống có nhãn `"Lặp hằng tuần"`.
3. Chuỗi `3` tuần, hủy **"Hủy các buổi còn lại"** từ tuần `2`: tuần `1` còn hiển thị, tuần `2` và `3` ẩn khỏi "Lịch của tôi" (trong DB tuần `1` có `cancelled_at = null`, tuần `2` và `3` có `cancelled_at`).
4. Đặt lịch vào ngày quá khứ (ví dụ `2025-01-06`): bị từ chối, không ghi DB.
5. Đổi giờ tuần `1` trong một chuỗi `2` tuần (ngày tương lai): tuần `1` có giờ mới và **vẫn giữ** nhãn `"Lặp hằng tuần"` (`series_id` không bị mất).
6. Đặt chuỗi `2` tuần khi cả `2` tuần đều trùng: thấy danh sách ngày trùng, thông báo không còn tuần trống, không có nút **"Đặt các tuần còn trống"**.
7. Buổi có ngày đã qua (`< hôm nay`) không cho đổi giờ (nút **Đổi giờ** bị ẩn hoặc khóa và API trả lỗi `400`).
