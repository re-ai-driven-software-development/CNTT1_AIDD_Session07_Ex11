# Phân tích đối chiếu sản phẩm và Spec — Bài 11

## 1. Bối cảnh & Nguyên tắc xử lý

- **Ứng dụng:** `ex11/app` (Đặt phòng họp kèm tính năng đặt lịch lặp hằng tuần).
- **Tài liệu đối chiếu:** [docs/specs/weekly-booking.md](docs/specs/weekly-booking.md) và [AGENTS.md](AGENTS.md).
- **Vấn đề thực tế:** Build chạy sạch và tạo được chuỗi, nhưng khi chị Linh hủy một buổi trong chuỗi thì các buổi chị đã họp trước đó cũng biến mất.
- **Nguyên tắc:** Kiểm thử toàn bộ từng câu trong spec và các tình huống biên ngoài spec, phân loại rõ **code sai / spec sai / spec không nói**, xếp thứ tự theo mức nguy hiểm và bổ sung spec trước khi lập plan sửa code.

---

## 2. Bảng phân loại chỗ lệch (từ spec và ngoài spec)

| STT | Thao tác | Spec nói | Web làm | Loại | Mức nguy hiểm | Xử lý |
|---:|---|---|---|---|---|---|
| 1 | Chuỗi 3 tuần (`29/12`, `05/01`, `12/01`), vào buổi tuần 2 (`05/01`) bấm **Hủy lịch** → **Hủy các buổi còn lại** | Chỉ hủy từ buổi đang chọn về sau; buổi trước đó (`29/12`) phải giữ nguyên | Cả API (`PATCH /api/bookings/:id/cancel?scope=following`) lẫn UI (`MyBookings.jsx`) hủy **toàn bộ `series_id`** → buổi `29/12` trước đó cũng bị ghi `cancelled_at` và biến mất | `code sai` | `cao` | Sửa backend lọc thêm điều kiện `date >= current.date` khi hủy `following`; sửa frontend chỉ bỏ các thẻ cùng `seriesId` có `date >= selected.date` (và đồng bộ từ API). |
| 2 | Có lịch ở tuần thứ 2 (`14/12`), đặt chuỗi 3 tuần trùng giờ đó | Chưa đặt gì, liệt kê ngày trùng, cho chọn **"Đặt các tuần còn trống"** hoặc **"Thôi"** | Chưa đặt gì và báo `Phòng đã có người đặt trong giờ này (14/12/2026)` (HTTP `409`), **không** có 2 nút lựa chọn để đặt các tuần còn trống | `code sai` | `cao` | Backend trả về danh sách ngày trùng + ngày trống và hỗ trợ tham số xác nhận đặt các tuần còn trống; UI hiện danh sách ngày trùng cùng 2 nút **"Đặt các tuần còn trống"** và **"Thôi"**. |
| 3 | Đặt chuỗi lặp **13 tuần** (hoặc 13–52 tuần) | Chuỗi lặp chỉ từ `2` đến `12` tuần; đặt `13` tuần bị từ chối | Input cho nhập tối đa `52`, API cho phép `weeks <= 52` → đặt thành công `Đã đặt 13 buổi` | `code sai` | `cao` | Đổi giới hạn thành `1..12` ở cả `BookingForm.jsx` và `server/index.js`; đặt `13` tuần phải bị từ chối kèm thông báo lỗi tiếng Việt. |
| 4 | Bấm **Đổi giờ** cho một buổi thuộc chuỗi lặp hằng tuần rồi lưu | Spec chỉ cấm "sửa hàng loạt", **không nói** đổi giờ 1 buổi trong chuỗi sẽ xử lý thế nào | API `reschedule` hủy dòng cũ và tạo dòng mới với `series_id = NULL` → buổi sau khi đổi giờ mất nhãn `"Lặp hằng tuần"` và tách khỏi chuỗi | `spec không nói` | `cao` | Bổ sung spec: đổi giờ một buổi đơn lẻ chỉ đổi giờ của riêng buổi đó và **vẫn giữ `series_id`** (giữ nhãn `"Lặp hằng tuần"`). Sửa API `reschedule` chép `series_id` sang dòng mới. |
| 5 | Đặt lịch (đơn hoặc lặp) với ngày **đã qua** (ví dụ `2025-01-06`) | Spec **không nói** về việc chặn đặt ngày trong quá khứ | Web cho đặt thành công (`Đã đặt 1 buổi`), ghi thẳng vào DB | `spec không nói` | `cao` | Bổ sung spec: không cho đặt lịch với ngày trước ngày hiện tại (`date < today`); báo lỗi `"Không thể đặt lịch cho ngày đã qua"`. Sửa ở cả backend và frontend. |
| 6 | Bấm **Đổi giờ** cho một buổi có ngày **đã qua** (`< today`) | Spec **không nói** có được đổi giờ buổi đã họp hay không | Web vẫn cho bấm **Đổi giờ** và lưu thay đổi trên buổi đã qua | `spec không nói` | `thấp` | Bổ sung spec: không cho phép đổi giờ buổi có ngày đã qua (`date < today`) để bảo toàn lịch sử cuộc họp; UI ẩn/khóa nút đổi giờ với buổi đã qua và API chặn trả `400`. |
| 7 | Đặt chuỗi lặp khi **tất cả** các tuần đều bị trùng (0 tuần trống) | Spec chỉ nói "Một vài tuần bị trùng", **không nói** trường hợp tất cả các tuần đều trùng | API trả `409` kèm danh sách ngày trùng, không tạo buổi nào | `spec không nói` | `thấp` | Bổ sung spec: nếu tất cả các tuần đều trùng (0 tuần trống) thì chưa đặt gì, liệt kê ngày trùng và báo tất cả các tuần đều đã có người đặt (chỉ có nút **"Thôi"** / đóng, không hiện nút **"Đặt các tuần còn trống"**). |
| 8 | Đặt chuỗi 2 tuần, trùng 1 tuần, chọn **"Đặt các tuần còn trống"** (chỉ còn 1 buổi) | Spec nói chuỗi từ 2–12 tuần, **không nói** khi chỉ còn 1 buổi trống có gắn nhãn `"Lặp hằng tuần"` không | Chưa làm luồng chọn đặt tuần trống | `spec không nói` | `thấp` | Bổ sung spec: nếu số tuần trống `>= 2` thì tạo chuỗi có `series_id` (nhãn `"Lặp hằng tuần"`); nếu chỉ còn `1` buổi trống thì vẫn tạo 1 buổi đơn (`series_id = NULL`, không nhãn lặp). |
| 9 | Nhập `repeatWeeks` bằng `0`, số âm hoặc số thập phân | Mặc định `1` (không lặp), chuỗi `2..12` | API kiểm tra `weeks < 1 \|\| weeks > 52` nhưng luôn báo lỗi `"Số tuần lặp phải từ 2 đến 52"` (sai khoảng và mâu thuẫn với `1`) | `code sai` | `thấp` | Sửa thông báo lỗi ở API & UI thành `"Số tuần phải là số nguyên từ 1 đến 12 (1 là không lặp)"`. |
| 10 | Định dạng ngày trùng & câu chữ "mất" khi hủy | Spec viết "liệt kê ngày trùng" và "tuần 2 và 3 mất" (trong khi `AGENTS.md` quy định ngày dạng `Thứ Hai, 14/12` và hủy thì ghi `cancelled_at`) | API trả ngày trùng dạng `14/12/2026` (khác `AGENTS.md`) | `spec không nói` / `code sai` | `thấp` | Làm rõ trong spec: ngày trùng hiển thị dạng `Thứ ..., DD/MM/YYYY` (hoặc `Thứ ..., DD/MM` theo `AGENTS.md`), và "mất" nghĩa là ẩn khỏi "Lịch của tôi" trong khi DB giữ dòng với `cancelled_at`. |

---

## 3. Các điểm trong spec đã thử và khớp

| Tình huống đã kiểm | Kết quả quan sát thực tế trên web & `npm run show:bookings` |
|---|---|
| Số tuần mặc định khi mở **Đặt phòng** | Ô số tuần mặc định là `1`. |
| Đặt với số tuần = `1` | Tạo 1 dòng có `series_id = NULL`, thẻ không hiện nhãn `"Lặp hằng tuần"`. |
| Đặt chuỗi `2..12` tuần không trùng | Mỗi buổi hiện 1 thẻ có nhãn `"Lặp hằng tuần"`, cùng `series_id` trong DB. |
| Hủy **Chỉ hủy buổi này** | Chỉ dòng được chọn có `cancelled_at`, các buổi còn lại giữ nguyên. |
| Đặt đè vào khung giờ đã hủy | Lịch đã hủy (`cancelled_at IS NOT NULL`) không giữ chỗ, đặt mới thành công. |
| Hủy lịch có hỏi xác nhận (`AGENTS.md`) | Bấm **Hủy lịch** hiện các nút xác nhận trước khi thực hiện. |

---

## 4. Thứ tự sửa theo mức nguy hiểm

1. **[Cao — Ưu tiên 1] Sửa "Hủy các buổi còn lại" (STT 1):** Trực tiếp gây mất dữ liệu lịch đã họp của người dùng.
2. **[Cao — Ưu tiên 2] Sửa luồng trùng một phần tuần (STT 2):** Tính năng cốt lõi của spec bị sai hoàn toàn (chặn hết thay vì cho chọn đặt tuần trống).
3. **[Cao — Ưu tiên 3] Siết giới hạn chuỗi tối đa 12 tuần (STT 3):** Ngăn tạo chuỗi dài tới 52 tuần trái spec.
4. **[Cao — Ưu tiên 4] Giữ `series_id` khi đổi giờ 1 buổi trong chuỗi (STT 4):** Tránh làm đứt liên kết chuỗi trong dữ liệu.
5. **[Cao — Ưu tiên 5] Chặn đặt lịch vào ngày đã qua (STT 5):** Ngăn phát sinh dữ liệu lịch giả trong quá khứ.
6. **[Thấp — Ưu tiên 6] Xử lý đổi giờ buổi đã qua (STT 6):** Bảo vệ tính toàn vẹn của lịch sử họp.
7. **[Thấp — Ưu tiên 7] Hoàn thiện các case biên đặt chuỗi (STT 7, 8, 9, 10):** Trùng toàn bộ tuần, còn 1 tuần trống, thông báo lỗi số tuần và định dạng ngày theo `AGENTS.md`.
