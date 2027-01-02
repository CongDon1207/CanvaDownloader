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
3. Chọn định dạng **PDF**, **PPTX**, **PNG** hoặc **JPG** và chất lượng ngay bên dưới. Với PDF, chọn **Vector** cho chữ sắc nét hoặc **Ảnh chất lượng cao**. Khi tải nhiều trang dưới dạng PNG hoặc JPG, tiện ích gộp các ảnh vào một tệp ZIP.
4. Chọn **Tất cả**, **Trang này** hoặc **Tùy chọn**. Ví dụ, nhập `1-3, 5, 8` để tải các trang 1, 2, 3, 5 và 8.
5. Kiểm tra ảnh thu nhỏ, sửa **Tên tệp** nếu cần rồi nhấn nút **Tải**. Giữ tab Canva mở và giữ nguyên kích thước cửa sổ, mức thu phóng cho đến khi hoàn tất.

Trong **Tùy chỉnh nâng cao**, bạn có thể xem trước chất lượng xuất, chọn vùng chụp và điều chỉnh thời gian chờ giữa các trang. Tiện ích lưu định dạng, chất lượng và thời gian chờ trong Chrome.

Khi xuất PDF Vector, Chrome có thể hiện thông báo gỡ lỗi tạm thời. Tiện ích dùng quyền này để tạo PDF và kết thúc phiên gỡ lỗi sau khi xuất xong.


## Xuất PowerPoint (.pptx)

Chọn **PPTX** để tải các trang đã chọn vào một tệp PowerPoint theo tỷ lệ của trang đầu tiên.

- **Ảnh nguyên bản** đặt một ảnh phủ kín mỗi slide. Chọn **PNG** để giữ chi tiết hoặc **JPG** để giảm dung lượng. Chọn kích thước **Siêu nét 4K** nếu cần ảnh độ phân giải cao.
- **Chỉ tách chữ** tạo hộp chữ theo từng dòng hiển thị, kể cả đoạn tự xuống dòng. Các phần in đậm, in nghiêng hoặc đổi màu trong cùng dòng có thể chỉnh sửa chung trong một hộp. Tiện ích dùng Arial thay cho mã phông nội bộ của Canva và điều chỉnh khoảng cách chữ theo chiều rộng gốc.
- **Tách chữ và đối tượng (Beta)** tách thêm ảnh, logo và biểu tượng thành từng ảnh PNG có thể di chuyển, đổi kích thước hoặc xóa trong PowerPoint. Chọn Full HD, 4K hoặc chiều rộng tùy chỉnh. Mỗi đối tượng cần thêm một lượt chụp. Với ảnh vượt mép, tiện ích lấy phần hiển thị trên slide. Ảnh phủ kín trang được giữ trên nền. Viền và bóng của khung riêng có thể đi cùng ảnh. Tiện ích sắp xếp ảnh và chữ theo thứ tự lớp của trang, một số nhóm phức tạp vẫn có thể bị lệch.
- **Chuyển trang** cho phép chọn **Không**, **Mờ dần** hoặc **Đẩy ngang**. Đây là hiệu ứng PowerPoint áp dụng cho cả bài. Hiệu ứng xuất hiện và di chuyển do Canva tạo vẫn được ghi lại dưới dạng hình tĩnh.

Ảnh xem trước hiển thị trang gốc. Khi dùng **Chọn vùng**, toàn bộ vùng được lưu thành ảnh. Chữ nằm trong ảnh, chữ xoay và chữ có bóng được giữ dưới dạng hình ảnh.

Để so sánh hai chế độ, chọn **Trang này**, xuất hai lần với cùng kích thước và đặt tên tệp khác nhau. Kiểm tra số hộp chữ và ảnh rời trong thông báo sau khi tải. Trong PowerPoint, thử kéo một ảnh sang bên để kiểm tra vùng nền bên dưới.

### Ảnh động và video trong PowerPoint

Chọn **PPTX → Ảnh động và video**. Cả ba chế độ PPTX đều bật sẵn các lựa chọn dưới đây khi chụp toàn trang. Bỏ chọn từng mục để lưu hình tĩnh và giảm dung lượng. Tiện ích ghi nhớ lựa chọn trên máy.

| Nguồn | Kết quả khi xuất |
|---|---|
| GIF động | Giữ nguyên tệp GIF, gồm tất cả khung hình, tốc độ và số lần lặp. |
| WebP động và APNG | Chuyển thành GIF ngay trên máy. Màu sắc, mép bán trong suốt và thời lượng khung hình có thể thay đổi do giới hạn của GIF. |
| MP4 và WebM | Nhúng tệp video và ảnh đại diện vào PPTX để phát ngoại tuyến khi PowerPoint hỗ trợ bộ giải mã tương ứng. |
| YouTube | Giữ ảnh bìa, khung phát trực tuyến và mốc bắt đầu theo mã nhúng. Cần Internet và video cho phép nhúng. Liên kết dạng chữ vẫn là chữ. |

**Lưu ý khi chia sẻ**. Video nhúng có thể chứa toàn bộ âm thanh và cả đoạn nằm ngoài phần đã cắt trên Canva. Tắt mục **Nhúng toàn bộ video MP4 và WebM** nếu chỉ muốn lưu hình tĩnh.

Mở PowerPoint trên máy tính và nhấn **Shift + F5** để thử trang hiện tại. GIF tự chạy, video phát khi bấm. Một số máy cần cài thêm bộ giải mã WebM. Xem [hướng dẫn GIF](https://support.microsoft.com/en-us/powerpoint/add-an-animated-gif-to-a-slide) và [định dạng video PowerPoint hỗ trợ](https://support.microsoft.com/en-us/powerpoint/video-and-audio-file-formats-supported-in-powerpoint) của Microsoft.

Tiện ích xử lý các ảnh và video đang hiển thị mà trình duyệt đọc được. Với nguồn phát phân đoạn, tệp bị chặn, video trên 256 MiB hoặc ảnh trên 64 MiB, tiện ích giữ phần hiển thị tĩnh nếu chụp được. Hãy kiểm tra thông báo sau khi tải. Nếu slide có nhiều lớp chồng nhau, ưu tiên **Tách chữ và đối tượng**. Khung xoay, lớp phủ, mặt nạ phức tạp và video nền có thể hiển thị khác Canva.

Bộ chuyển đổi dùng [gifenc 1.0.3](https://www.npmjs.com/package/gifenc/v/1.0.3) theo [giấy phép MIT](vendor/gifenc-LICENSE.md). Thư viện nằm sẵn trong thư mục `vendor`. Giữ nguyên thư mục này khi nạp tiện ích.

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
