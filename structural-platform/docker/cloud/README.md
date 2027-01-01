# Đưa GeekCalculus lên Railway

Một dịch vụ chạy cả giao diện, API Laravel và bộ tính tiết diện, từ `Dockerfile` ở thư mục gốc của repo. Railway tự nhận file này, không cần `railway.json` (Railway không còn đọc file đó cho dịch vụ mới).

## Các bước

1. Vào https://railway.com, đăng nhập bằng GitHub. Chọn **New Project**, **Deploy from GitHub repo**, rồi chọn `GeekCalculus`.
   Lần chạy đầu sẽ dừng với dòng `no volume is attached`. Đây là chủ ý, để không mất dữ liệu.
2. Trên sơ đồ dự án, bấm chuột phải vào dịch vụ, chọn **Attach volume**, đặt mount path là `/data`.
3. Mở tab **Variables**, thêm:

   | Biến | Giá trị |
   | --- | --- |
   | `BOOTSTRAP_ADMIN_EMAIL` | email quản trị |
   | `BOOTSTRAP_ADMIN_PASSWORD` | mật khẩu, 12 đến 72 ký tự |

4. Mở **Settings**, mục **Networking**, bấm **Generate Domain**. Mục **Deploy**, đặt **Healthcheck Path** là `/api/health`. Mục **Build**, đặt **Watch Paths** là `/structural-platform/**` và `/Dockerfile`, để Railway không build lại khi chỉ có trang demo thay đổi.
5. Bấm **Deploy**. Khi xong, mở tên miền vừa tạo trên điện thoại và đăng nhập.
6. Để trang GitHub Pages có liên kết sang app: trên GitHub, mở **Settings**, **Secrets and variables**, **Actions**, tab **Variables**, thêm `APP_URL` là địa chỉ `https://...` của app. Sau đó mở tab **Actions**, chọn **Build and publish GeekCalculus demo** và chạy lại lần chạy gần nhất trên `main`.

Mật khẩu chỉ đặt trong Railway, không đưa vào repo. Biến `BOOTSTRAP_ADMIN_*` chỉ tạo tài khoản khi email đó chưa có; đổi biến sau này không đổi mật khẩu.

## Nơi lưu dữ liệu

Mặc định: SQLite và các file PDF tải lên cùng nằm trong volume `/data`.

Muốn dùng PostgreSQL: thêm dịch vụ PostgreSQL, rồi đặt biến `DATABASE_URL` của app là `${{Postgres.DATABASE_URL}}`. File PDF tải lên vẫn cần volume riêng của app. Gói Free chỉ có một volume, nên trên gói đó PostgreSQL và file PDF không cùng được giữ lại. Đổi loại cơ sở dữ liệu không tự chuyển dữ liệu cũ sang.

## Mang thư viện vật liệu lên cloud hoặc sang tên miền mới

1. Máy chủ mới tự nạp bộ vật liệu chuẩn ở lần chạy đầu, không cần làm gì thêm.
2. Nếu đã sửa vật liệu ở máy cũ: đăng nhập admin ở máy cũ, mở thư viện, bấm **Xuất JSON**.
3. Đăng nhập admin ở máy mới, chọn file đó, đặt **Khi trùng mã** là **Ghi đè mục cùng mã**, rồi bấm **Nhập thư viện**.

File chỉ có vật liệu, loại tiết diện và tiết diện. Tài khoản và dự án nằm trong volume `/data` hoặc PostgreSQL và không đi theo file này.
Tên miền mua riêng: thêm ở **Settings**, **Networking**, **Custom Domain**, rồi đặt biến `APP_URL` là địa chỉ `https://...` mới. Dữ liệu giữ nguyên.
Trong container cloud, hãy dùng trang Admin thay cho lệnh `library:backup`: một shell mở riêng không có biến môi trường kết nối database của app.

## Vì sao giao diện chạy cùng địa chỉ với API

Điện thoại thường chặn cookie đăng nhập khi trang ở `github.io` gọi API ở tên miền khác (Safari chặn hẳn, trừ cookie phân vùng từ bản 26.2). Chạy chung một địa chỉ thì đăng nhập, mở PDF và tải file đều hoạt động, và không cần mở CORS.

## Kiểm tra

`docker build -t geekcalculus-cloud .` ở thư mục gốc, rồi `bash structural-platform/docker/cloud/smoke.sh sqlite` (hoặc `pgsql`). GitHub Actions chạy cả hai trong `cloud-image.yml`.
