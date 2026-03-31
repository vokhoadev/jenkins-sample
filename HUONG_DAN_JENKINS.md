# Hướng dẫn Jenkins từng bước (dùng Jenkinsfile)

Tài liệu này hướng dẫn chạy **Jenkins** với **Pipeline** lấy kịch bản từ file `Jenkinsfile` trong repo React/Vite của lab.

## Yêu cầu trước khi bắt đầu

- Đã cài [Docker](https://docs.docker.com/get-docker/) và Docker Compose.
- Repo có sẵn: `docker-compose.yml`, `Jenkinsfile`, `package.json` (script `lint`, `build`).

---

## Bước 1 — Khởi động Jenkins bằng Docker Compose

Trong thư mục gốc project (cùng cấp với `docker-compose.yml`):

```bash
docker compose build --no-cache
docker compose up -d
```

Lần đầu sẽ **build** image `jenkins-lab:local` từ `Dockerfile.jenkins` (Jenkins LTS + **Docker CLI**). Bước này cần để pipeline dùng Docker agent không bị lỗi *docker: not found* (xem mục xử lý sự cố bên dưới).

- Jenkins UI: **http://localhost:8080**
- Port **50000** dùng cho agent (mặc định, thường không cần đổi khi làm lab local).

---

## Bước 2 — Lấy mật khẩu admin lần đầu

Jenkins in mật khẩu vào log container:

```bash
docker compose logs jenkins 2>&1 | head -80
```

Tìm dòng kiểu:

`Please use the following password to proceed to installation:`

Copy mật khẩu đó, dán vào trang setup Jenkins → **Continue**.

---

## Bước 3 — Cài plugin gợi ý (lần đầu)

- Chọn **Install suggested plugins** (hoặc tùy chọn tương đương).
- Đợi cài xong → tạo user admin (hoặc **Continue as admin** nếu chỉ lab) → **Save and Finish** → **Start using Jenkins**.

**Plugin cần cho pipeline + Docker agent (quan trọng):**

- Vào **Manage Jenkins** → **Plugins** → **Available plugins**.
- Tìm và cài (nếu chưa có): **Docker Pipeline**, **Pipeline**, **Git**.
- **Restart Jenkins** nếu được yêu cầu (`docker compose restart jenkins`).

> `Jenkinsfile` trong repo dùng `agent { docker { image 'node:22-alpine' } }`. Jenkins container phải gắn **docker.sock** (đã có trong `docker-compose.yml`) và user trong container phải gọi được `docker` (file compose đang dùng `user: root` để thuận lab).

---

## Bước 4 — Tạo Pipeline job đọc Jenkinsfile từ Git

### 4.1. Đẩy code lên Git (GitHub/GitLab/…)

- Repo remote phải chứa `Jenkinsfile` ở **thư mục gốc** (hoặc ghi đúng đường dẫn ở bước dưới).

### 4.2. Tạo job

1. **Dashboard** → **New Item**.
2. Tên job (ví dụ: `sample-react-pipeline`).
3. Chọn **Pipeline** → **OK**.

### 4.3. Cấu hình Pipeline từ SCM

Trong phần **Pipeline**:

- **Definition**: *Pipeline script from SCM*.
- **SCM**: *Git*.
- **Repository URL**: URL repo của bạn (HTTPS hoặc SSH).
- **Credentials**: thêm nếu repo private.
- **Branch**: ví dụ `*/main` hoặc `*/master`.
- **Script Path**: `Jenkinsfile` (mặc định; đổi nếu file nằm chỗ khác).

**Save**.

---

## Bước 5 — Chạy build

1. Vào job vừa tạo → **Build Now**.
2. Trong **Build History**, bấm vào số build → **Console Output** để xem log.
3. Nếu **SUCCESS**, trong build đó có mục **Artifacts** — có thể tải thư mục `dist` đã được `archiveArtifacts` trong `Jenkinsfile`.

---

## Bước 6 — Hiểu nhanh `Jenkinsfile` trong lab

| Phần | Ý nghĩa |
|------|--------|
| `pipeline { }` | Pipeline khai báo (Declarative Pipeline). |
| `agent any` | Chạy trên agent mặc định (node Jenkins). |
| `stage('Checkout')` + `checkout scm` | Lấy mã nguồn theo cấu hình SCM của job. |
| `stage('Install & Lint & Build')` + `docker { image 'node:22-alpine' }` | Chạy các lệnh `npm` trong container Node, không cần cài Node trên Jenkins. |
| `npm ci` | Cài dependency theo lockfile (phù hợp CI). |
| `npm run lint` / `npm run build` | Kiểm tra lint và build Vite. |
| `post { success { archiveArtifacts ... } }` | Build thành công thì lưu `dist/**` làm artifact. |

---

## Xử lý sự cố thường gặp

| Hiện tượng | Gợi ý |
|------------|--------|
| Lỗi *docker: not found* / *Cannot connect to the Docker daemon* | Xem chi tiết mục **Pipeline bắt buộc dùng Docker nhưng vẫn lỗi** ngay bên dưới. |
| Không pull được `node:22-alpine` | Mở Docker Desktop (macOS/Windows), thử trên máy host: `docker pull node:22-alpine`. Kiểm tra mạng / proxy. |
| `npm ci` lỗi thiếu `package-lock.json` | Chạy `npm install` local, commit `package-lock.json`, push lại. |
| Repo private | Thêm **Credentials** (username/password hoặc SSH key) trong cấu hình Git của job. |

### Pipeline bắt buộc dùng Docker nhưng vẫn lỗi — làm theo thứ tự

Lab yêu cầu `agent { docker { image '...' } }` trong `Jenkinsfile`. Khi vẫn fail, thường do **một trong các điểm sau**; kiểm tra từ trên xuống.

**1. Trong container Jenkins có lệnh `docker` không?**

Image `jenkins/jenkins:lts` **mặc định không cài Docker CLI**. Chỉ gắn `docker.sock` là chưa đủ — pipeline vẫn cần binary `docker` để gọi daemon trên host.

- Repo lab đã kèm `Dockerfile.jenkins` và `docker-compose` build ra `jenkins-lab:local`. Hãy chạy lại:

  ```bash
  docker compose build --no-cache
  docker compose up -d
  ```

- Kiểm tra nhanh:

  ```bash
  docker compose exec jenkins docker version
  ```

  Nếu báo *command not found*: image chưa build đúng / đang chạy image cũ (`docker compose ps`, xem IMAGE).

**2. Docker trên máy host có chạy không?**

Pipeline tạo container `node:22-alpine` nhờ **Docker Desktop** (hoặc daemon Linux). Host tắt Docker → mọi bước `docker run` trong Jenkins sẽ lỗi.

**3. Plugin và khởi động lại Jenkins**

- **Manage Jenkins** → **Plugins** → đã cài **Docker Pipeline** (và **Pipeline**, **Git**).
- Sau khi cài plugin: `docker compose restart jenkins`.

**4. Đọc đúng dòng lỗi trong Console Output**

- *permission denied* trên socket: trên Linux đôi khi cần quyền đọc/ghi `/var/run/docker.sock`. File compose lab dùng `user: root` để giảm lỗi quyền khi làm bài.
- *Got permission denied while trying to connect to the Docker daemon*: xem lại mount `docker.sock` trong `docker-compose.yml` và Docker Desktop đang chạy.
- *Cannot find docker*: quay lại bước 1 (CLI trong container).

**5. Sửa tạm trong container (không khuyến khích lâu dài)**

Nếu bạn đang dùng image Jenkins gốc chưa có CLI, có thể cài tạm (mất khi tạo lại container):

```bash
docker compose exec -u root jenkins bash -c "apt-get update && apt-get install -y docker-cli"
```

(Trên Debian mới, `docker.io` thường **không** cung cấp lệnh `docker`; cần gói **`docker-cli`**.)

Cách bền: dùng `Dockerfile.jenkins` + `docker compose build` như ở Bước 1.

**6. macOS / Windows**

Docker Desktop phải **Running**. Đường dẫn socket trong compose (`/var/run/docker.sock`) là chuẩn khi Docker Desktop mount cho Linux VM — giữ nguyên như file lab.

---

### (Tuỳ chọn) Không dùng Docker trong pipeline

Chỉ khi đề bài cho phép: cài **NodeJS** trên Jenkins (plugin + công cụ), đổi `Jenkinsfile` thành `agent any` + `tools { nodejs 'TênTool' }` và bỏ khối `agent { docker { ... } }` trong stage build (tên tool phải khớp cấu hình Jenkins).

---

## Tắt Jenkins sau lab

```bash
docker compose down
```

Dữ liệu Jenkins (job, plugin) nằm trong volume `jenkins_home`; `down` không xóa volume. Muốn xóa sạch volume (cẩn thận):

```bash
docker compose down -v
```

---

Chúc bạn hoàn thành lab Jenkins với **Pipeline** và **Jenkinsfile**.
