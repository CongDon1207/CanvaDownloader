# Canva Downloader

Canva Downloader là tiện ích dành cho Google Chrome giúp bạn lưu bài trình chiếu từ liên kết xem Canva dạng `https://www.canva.com/design/…/view` về máy. Bạn có thể tải toàn bộ bài, một trang hoặc các trang tự chọn mà không cần mở trình chỉnh sửa.

Chỉ sử dụng tiện ích với nội dung bạn được phép lưu. Đây là dự án độc lập, không thuộc Canva.

## Cài đặt trên Chrome

1. Dùng Chrome trên máy tính, phiên bản 116 trở lên.
2. Trên trang GitHub của dự án, chọn **Code** → **Download ZIP** rồi giải nén tệp ZIP.
3. Nhập `chrome://extensions/` vào thanh địa chỉ Chrome và nhấn Enter.
4. Bật **Chế độ dành cho nhà phát triển** (Developer mode) ở góc trên bên phải.
5. Nhấn **Tải tiện ích đã giải nén** (Load unpacked) và chọn thư mục chứa trực tiếp tệp `manifest.json`.
6. Nhấn biểu tượng mảnh ghép trên thanh công cụ Chrome và ghim **Canva Downloader** để dễ truy cập.

Giữ thư mục đã giải nén ở vị trí cố định để Chrome có thể tiếp tục tải tiện ích.

## Tải bài trình chiếu

1. Mở liên kết Canva và chờ slide hiển thị. Nếu dùng link rút gọn `canva.link`, hãy đợi trình duyệt chuyển đến trang `/view`.
2. Đóng hộp thoại che slide rồi nhấn biểu tượng **Canva Downloader**.
3. Chọn định dạng **PDF**, **PNG** hoặc **JPG** và chất lượng ngay bên dưới. Với PDF, chọn **Vector** cho chữ sắc nét hoặc **Ảnh chất lượng cao**. Khi tải nhiều trang dưới dạng PNG hoặc JPG, tiện ích gộp các ảnh vào một tệp ZIP.
4. Chọn **Tất cả**, **Trang này** hoặc **Tùy chọn**. Ví dụ, nhập `1-3, 5, 8` để tải các trang 1, 2, 3, 5 và 8.
5. Kiểm tra ảnh thu nhỏ, sửa **Tên tệp** nếu cần rồi nhấn nút **Tải**. Giữ tab Canva mở và giữ nguyên kích thước cửa sổ, mức thu phóng cho đến khi hoàn tất.

Trong **Tùy chỉnh nâng cao**, bạn có thể xem trước chất lượng xuất, chọn vùng chụp và điều chỉnh thời gian chờ giữa các trang. Tiện ích lưu định dạng, chất lượng và thời gian chờ trong Chrome.

Khi xuất PDF Vector, Chrome có thể hiện thông báo gỡ lỗi tạm thời. Tiện ích dùng quyền này để tạo PDF và kết thúc phiên gỡ lỗi sau khi xuất xong.


## Phiên bản và kiểm thử

Phiên bản của tiện ích được khai báo duy nhất trong [manifest.json](manifest.json).
Cửa sổ mở tiện ích và trường Producer của PDF Vector dùng phiên bản này.
Nếu bật chế độ xuất nét cao, bạn có thể tạm dừng và tiếp tục trên cùng tab, cùng bài.
Việc chủ động ngắt debugger (ví dụ mở F12 hoặc đóng thanh gỡ lỗi) vẫn kết thúc phiên;
tiện ích không tự gắn lại. Trong trường hợp này hãy bắt đầu lượt xuất mới hoặc
chọn PDF ảnh/PNG/JPG với kích thước **Theo màn hình**.

Dùng Node.js 20 trở lên, tại thư mục có `manifest.json`, chạy `node --test`.
Không cần chạy `npm install`. Bộ test kiểm tra tệp xuất, trạng thái phiên khi
worker khởi động lại và nhận diện slide lệch tâm.

Kiểm tra thủ công trên một bản trình chiếu bạn được phép lưu: mở thanh Bình luận
hoặc Ghi chú, tải thử PNG và PDF Vector nhiều trang; sau trang đầu bấm **Tạm dừng**,
đợi ít nhất 60 giây rồi **Tiếp tục**. Đối chiếu số trang và khung ảnh, sau đó thử
**Hủy** khi tạm dừng và kiểm tra kích thước tab trở về như cũ.
