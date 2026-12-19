# 校园标本馆系统

## 第四阶段：API 接口设计文档

- 文档日期：2026-12-16
- API 版本：`v1`
- 技术基线：Laravel RESTful API、PostgreSQL、Laravel Sanctum、微信小程序、React + shadcn/ui
- 数据基线：需求文档 V1.1、第一阶段分析报告、第二阶段表结构设计报告、第三阶段 ER 图与数据字典
- 业务表范围：31 张业务表；`personal_access_tokens` 为 Sanctum 框架表
- 文档范围：仅 API 接口设计，不包含 Migration、Model、Controller、Service 等实现代码或第五阶段架构设计

---

## 一、文档说明

### 1.1 文档目的

本文档定义校园标本馆系统小程序端和 Web 管理后台使用的 RESTful API，包括：

1. 全局请求、响应、分页、筛选、排序、日期时间和文件上传规范。
2. 普通用户与后台管理员的独立认证、Token 传递、权限和资源归属规则。
3. 普通用户端 51 个接口。
4. Web 管理后台 107 个接口（含 1 个公共媒体上传接口）。
5. 预约、活动报名、借用、库存、异常处理、通知、统计等重点业务的事务与状态规则。
6. API 与 31 张业务表的映射、六项正式确认规则的落实和后续实现注意事项。

### 1.2 文档约定

- “无”表示该接口不适用该参数类别。
- “公开”表示接口不依赖用户身份，不要求 Token，也不因 Token 状态改变访问资格，按公开数据返回。
- “公开/可选登录”表示接口允许游客访问并支持登录用户上下文：未携带 Token 时按游客处理；携带有效 Token 时按登录用户处理并允许返回适用的个性化信息；携带无效、过期或已撤销 Token 时必须返回 HTTP `401`、业务码 `40101`，不得静默降级为游客；Token 所属账号被禁用时按 `40102` 处理。
- “资源归属校验”表示不能仅凭角色判断，还必须验证资源属于当前用户。
- 成功与失败示例均使用统一响应结构；长列表数据使用省略号表示，实际返回完整结构。
- 权限编码由第四阶段统一约定，不修改第三阶段数据库结构。

### 1.3 已确认且不再待确认的六项规则

本文档直接落实以下六项正式规则，不再列为待确认事项：

1. 借用统计拆分为“借用申请数量、实际借出数量、借用申请单数”，默认“借用数量”取实际借出数量。
2. 预约临近、借用到期、活动开始前默认提前 24 小时提醒，提前时间由部署环境统一配置提供，后台不提供在线修改接口；每笔业务同类通知仅一次；首次逾期提醒仅一次。
3. 登录用户和游客访问标本、文章详情均计入内容累计浏览量；同一访问者同一内容 30 分钟内不重复计数；游客不写个人浏览历史；热门标本按浏览量降序、收藏数次级排序；30 分钟去重使用缓存和稳定访客标识，不新增事件表。
4. 用户身份编码为 `student`（学生）、`teacher`（教师）、`other_campus`（校外人员）。
5. 用户协议和隐私政策由前端静态页面维护，后台不提供动态管理接口，不新增协议表。
6. 实际到馆人数必须大于 0 且不超过原预约人数；爽约时实际到馆人数为 0。

---

## 二、项目背景与 API 设计范围

### 2.1 项目背景

系统由微信小程序、Web 管理后台和 Laravel 后端组成。小程序面向学生、教师及其他校园人员，提供标本浏览与收藏、参观预约、借用申请、科普文章、活动报名、公告和站内通知。后台固定五类角色，提供标本、库存、预约、借用、内容、活动、公告、轮播、用户、权限、日志、系统设置和数据统计管理。

### 2.2 设计范围

- 公共内容：首页聚合、轮播、场馆公开设置、标本、文章、活动、公告。
- 小程序用户认证、资料、手机号绑定、收藏、最近浏览、预约、借用、报名、通知。
- 后台认证、账号、固定角色与权限、用户、分类、标本图片、库存、预约、借用、文章、活动、公告、轮播、配置、通知查询、日志、统计。
- 文件上传、下载和访问路径。
- 缓存、幂等、定时检查、事务与并发控制要求。

### 2.3 明确不设计的功能

- 二维码识别、扫码签到、AR/3D、AI 问答、智能推荐。
- 微信订阅消息、短信营销、管理员手工群发通知。
- 自定义新增或删除后台角色。
- 支付、押金、费用结算接口。
- 文章与标本强制关联接口。
- 浏览事件明细查询接口。
- 手机验证码历史查询接口。
- 后台动态编辑用户协议或隐私政策。

### 2.4 接口总数

| 端 | 模块数 | 接口数 |
|---|---:|---:|
| 微信小程序/普通用户端 | 9 | 51 |
| Web 管理后台 | 17 | 107 |
| 合计 | 26 | 158 |

---

## 三、API 全局规范

### 3.1 基础路径与 URL 规范

- 统一前缀：`/api/v1`。
- 普通用户端和公开内容接口：`/api/v1/...`。
- 后台管理接口：`/api/v1/admin/...`。
- URL 使用英文小写复数名词和短横线，如 `/specimen-categories`、`/visit-reservations`。
- 资源 ID 使用数据库 `BIGINT` 整数值。
- 状态变更使用明确的动作子资源，如 `/approve`、`/reject`、`/cancel`、`/lend`、`/returns`。
- JSON 字段使用 `snake_case`，与数据库字段保持一致。

### 3.2 HTTP 方法规范

| 方法 | 用途 |
|---|---|
| `GET` | 获取资源或查询数据，不产生业务状态变更 |
| `POST` | 创建资源、提交申请或执行具有明确业务动作语义的操作 |
| `PUT` | 完整替换目标资源或完整配置集合，请求必须提供该替换范围内的完整必填字段 |
| `PATCH` | 对目标资源进行部分字段更新，也可执行明确的局部状态变更 |
| `DELETE` | 删除、取消或解除指定资源，具体采用物理删除还是软删除由业务规则决定 |

补充说明：

1. `PUT` 表示完整替换，不应使用 `PUT` 描述仅修改部分字段的行为。
2. `PATCH` 表示部分更新，不要求提交未修改的其他字段；未提交的可修改字段保持原值。
3. `PATCH` 可以用于普通业务字段更新，也可以用于状态变更。
4. 状态变更接口仍然应遵循各自专门的业务规则、状态机和权限要求。
5. 不要因为本次完善 HTTP 方法规范，就擅自修改现有接口的 URL 或 HTTP 方法。

### 3.3 JSON 与日期时间格式

- 请求、响应均使用 UTF-8 JSON；文件上传使用 `multipart/form-data`。
- 数据库 ID、数量、计数使用 JSON number，不使用字符串数字。
- 布尔值使用 `true`/`false`。
- 业务日期 `DATE` 使用 `YYYY-MM-DD`。
- 每日时段 `TIME` 使用 `HH:mm:ss` 或 `HH:mm`，输出统一 `HH:mm:ss`。
- 业务时刻和审计时间 `TIMESTAMPTZ` 使用 ISO 8601，带 `+08:00` 时区，如 `2026-12-16T09:30:00+08:00`。
- 金额字段本期不存在；后续若增加，必须使用十进制字符串或明确精度的数值，禁止浮点误差。

### 3.4 分页规范

请求 Query：

- `page`：整数，可选，默认 `1`，最小 `1`。
- `page_size`：整数，可选，默认 `20`，范围 `1..100`。

所有分页列表接口必须统一将列表数据放在 `data.items`，将分页信息放在 `data.pagination`，不得把分页信息直接放在 `data` 根层级：

```json
{
  "code": 200,
  "message": "获取成功",
  "data": {
    "items": [],
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total": 128,
      "total_pages": 7,
      "has_more": true
    }
  },
  "request_id": "req_20261216_8f31a2"
}
```

- `items`：当前页列表数据数组；无数据时返回空数组。
- `pagination`：分页元数据，字段为 `page`、`page_size`、`total`、`total_pages`、`has_more`。
- 小程序用户端与 Web 管理后台的所有分页列表接口均使用同一结构，不按端或模块另行定义。

### 3.5 排序与筛选规范

- 排序参数：`sort_by`（白名单字段）、`sort_order`（`asc`/`desc`，默认 `desc`）。
- 各接口只接受文档列出的排序字段，不在白名单内返回 `42201`。
- 时间范围筛选使用 `date_from`、`date_to`，日期闭区间；时间戳闭区间。
- 文本关键词参数统一为 `keyword`，服务端按接口定义字段组合模糊查询。
- 状态筛选参数统一为 `status`，多个状态用英文逗号分隔时最多 10 个，服务端校验枚举。

### 3.6 文件上传与访问规范

- 文件上传使用 `multipart/form-data`。
- 单文件默认上限 10 MB（10,485,760 字节），超出返回 `42203`。
- 借用证明附件允许 PDF、JPEG、PNG；标本/文章/活动/轮播/分类图片允许 JPEG、PNG、WebP，服务端以真实 MIME 为准。
- 数据库只保存文件路径和元数据，不保存二进制内容。
- 公共图片返回受控的公开访问 URL；借用证明附件为私有文件，通过鉴权下载/短期签名 URL 访问，签名有效期建议 10 分钟。
- 原文件名仅作展示，不直接作为存储文件名，防止路径穿越和重名覆盖。
- `specimen_borrowing_attachments` 数据库 CHECK 已固定 10 MB 和 PDF/JPEG/PNG，API 不得放宽。

### 3.7 数量与状态输出

- 数量、库存四计数、报名占用人数、浏览量均为非负整数。
- 响应同时返回状态编码和中文展示名称，如 `status` 与 `status_label`、`identity_type` 与 `identity_type_label`。
- `identity_type_label` 严格映射为：`student → 学生`、`teacher → 教师`、`other_campus → 校外人员`。

---

## 四、认证与授权设计

### 4.1 两套独立账号体系

| 体系 | 账号表 | 登录方式 | Token 能力 |
|---|---|---|---|
| 小程序普通用户 | `users` | 微信登录授权，首次自动创建用户 | `mini_user` |
| 后台管理员 | `admin_users` | 账号密码登录，仅超级管理员可创建 | `admin` |

两套账号不能混用。`users` Token 不能访问 `/api/v1/admin/*`；`admin_users` Token 不能调用普通用户个人业务接口冒充用户。

### 4.2 Token 传递与失效

- 登录成功返回 Laravel Sanctum Personal Access Token。
- 请求头：`Authorization: Bearer <token>`。
- 小程序端 Token 能力标识 `mini_user`；后台 Token 能力标识 `admin`。
- 退出登录立即撤销当前 Token；Token 过期时间通过 Sanctum 配置统一控制，建议演示环境 7 天，可通过配置调整。
- 已认证 Token 对应的账号被禁用后，即使 Token 未过期也立即拒绝访问并返回 `40102`；登录流程中的账号禁用不得返回该码，统一按登录失败处理。
- 需认证接口未携带 Token，或需认证接口/公开可选登录接口提交格式错误、无效、过期或已撤销的 Token：HTTP `401`，业务码 `40101`。
- 公开/可选登录接口未携带 Token 时按游客处理；一旦携带 `Authorization` 头，Token 必须有效，校验失败返回 `40101`，不得静默降级为游客。
- Token 所属账号被禁用：HTTP `401`，业务码 `40102`（不用于登录接口）。

### 4.3 普通用户权限规则

- 游客可访问公开列表和详情，但收藏、预约、报名、借用、通知、个人资料均需登录。
- 公开/可选登录接口按统一三态规则处理：未携带 Token 为游客模式；携带有效 Token 为登录用户模式并允许返回适用的个性化信息；携带无效、过期或已撤销 Token 返回 `401/40101`，不得降级为游客；Token 所属账号被禁用返回 `401/40102`。
- 完全不需要用户身份的公开接口不强制增加 Token 校验，不因 Token 缺失或状态改变其公开数据返回。
- 个人资源必须校验归属：预约、借用、活动报名、通知、收藏、浏览记录只能操作自己的数据。
- 伪造他人资源 ID 时，对不存在资源返回 `40401`，对存在但不属于当前用户的资源按接口安全策略返回 `40302` 或 `40401`，不得泄露他人隐私字段。
- 用户状态只允许本人资料修改，不能修改 `status`。

### 4.4 后台角色和权限码

固定五类角色：`super_admin`、`specimen_admin`、`reservation_admin`、`borrowing_admin`、`content_admin`。不允许新增或删除角色。

权限码采用 `<module>.<action>`，主要权限如下：

| 模块 | 权限码 |
|---|---|
| 仪表盘/统计 | `dashboard.view`、`statistics.view` |
| 管理员与角色（普通管理权限） | `admin_user.view`、`admin_user.update`、`admin_user.status`、`admin_user.reset_password`、`admin_user.assign_role`、`role.view`、`permission.view` |
| 超级管理员专属（不可通过 `role_permission` 授予其他角色） | `admin_user.create`、`role.update_permission` |
| 用户 | `user.view`、`user.status` |
| 标本分类 | `specimen_category.view`、`specimen_category.create`、`specimen_category.update`、`specimen_category.delete` |
| 标本 | `specimen.view`、`specimen.create`、`specimen.update`、`specimen.status`、`specimen.delete`、`specimen.image_manage` |
| 库存 | `inventory.view`、`inventory.inbound`、`inventory.adjust`、`inventory.anomaly_process` |
| 参观预约 | `visit_reservation.view`、`visit_reservation.review`、`visit_reservation.cancel`、`visit_reservation.arrival_check`、`visit_slot.view`、`visit_slot.create`、`visit_slot.update`、`visit_slot.status`、`visit_closed_date.view`、`visit_closed_date.create`、`visit_closed_date.delete` |
| 标本借用 | `borrowing.view`、`borrowing.review`、`borrowing.cancel`、`borrowing.lend`、`borrowing.return` |
| 科普文章 | `article_category.view`、`article_category.create`、`article_category.update`、`article_category.delete`、`article.view`、`article.create`、`article.update`、`article.status`、`article.delete`、`article.engagement` |
| 科普活动 | `activity.view`、`activity.create`、`activity.update`、`activity.status`、`activity.delete`、`activity.registration_view`、`activity.review`、`activity.cancel`、`activity.attendance` |
| 公告与轮播 | `announcement.view`、`announcement.create`、`announcement.update`、`announcement.status`、`announcement.delete`、`banner.view`、`banner.create`、`banner.update`、`banner.status`、`banner.sort`、`banner.delete` |
| 系统配置 | `system_setting.view`、`system_setting.update` |
| 通知查询 | `notification.view`、`notification.stats` |
| 操作日志 | `operation_log.view` |
| 公共媒体 | `media.upload` |

### 4.5 超级管理员保护

- `super_admin` 角色拥有全部权限，其权限矩阵只读全选，不能通过 `A-RBAC-10` 删减或修改。
- 只有当前账号状态有效且实际拥有 `super_admin` 角色的管理员才能调用 `A-RBAC-03` 创建管理员、`A-RBAC-10` 调整角色权限矩阵；不得仅依赖 `admin_user.create`、`role.update_permission` 等可配置权限码授权。
- 其他四类角色即使通过权限配置被授予上述权限码，也不能创建后台管理员或修改角色权限矩阵，调用时返回 `40303`。
- `A-RBAC-10` 只能调整除 `super_admin` 之外的四类固定角色权限。
- 调整角色权限、创建/修改管理员角色分配、停用管理员时，服务层必须按第二阶段规则串行锁定：
  1. 锁定 `roles.code='super_admin'` 的角色行；
  2. 其他受影响角色按 `id` 升序；
  3. 相关权限按 `id` 升序；
  4. 目标管理员按 `id` 升序；
  5. 处理 `admin_user_roles`、`role_permission` 关联记录。
- 同一事务内校验操作后仍至少存在一名 `status='active'` 且拥有 `super_admin` 角色的管理员，否则返回 `40909` 并回滚。

### 4.6 未登录与无权限响应

- 需认证接口未登录，或需认证接口/公开可选登录接口提交无效、过期或已撤销 Token：HTTP `401`，业务码 `40101`。
- 公开/可选登录接口未携带 Token 按游客访问，不返回错误；携带无效、过期或已撤销 Token 时仍返回 `40101`，不得降级为游客。
- 已认证 Token 对应用户/管理员被禁用：HTTP `401`，业务码 `40102`（不用于登录接口）。
- 已认证但无权限：HTTP `403`，业务码 `40301`。
- 资源不属于当前用户：HTTP `403`，业务码 `40302`。
- 超级管理员保护拒绝：HTTP `409`，业务码 `40909`。

---

## 五、统一响应与错误码规范

### 5.1 成功响应结构

```json
{
  "code": 200,
  "message": "获取成功",
  "data": {},
  "request_id": "req_20261216_8f31a2"
}
```

- `code=200` 表示成功；`message` 成功时统一为 `获取成功`。
- `data` 为对象、数组或 `null`，每个接口均返回完整结构。
- `request_id` 用于日志排查，由后端为每次请求生成并返回。

### 5.2 失败响应结构

```json
{
  "code": 42201,
  "message": "参数校验失败",
  "data": {
    "errors": {
      "party_size": ["预约人数必须大于0"]
    }
  },
  "request_id": "req_20261216_5b2c19"
}
```

### 5.3 HTTP 状态码与业务码职责

- HTTP 状态码表达传输和资源处理结果。
- 业务码表达具体业务错误原因，均位于响应 `code` 字段。
- 成功统一 HTTP `200`（创建成功也返回 `200`，业务码 `200`，不强制 201，便于小程序统一处理）。

### 5.4 业务错误码表

| 业务码 | HTTP | 含义 |
|---:|---:|---|
| `200` | 200 | 成功 |
| `40001` | 400 | 请求格式错误或 JSON 无法解析 |
| `42201` | 422 | 参数校验失败 |
| `40101` | 401 | 未携带 Token 访问需认证接口，或需认证接口/公开可选登录接口提交格式错误、无效、过期或已撤销 Token |
| `40102` | 401 | 已认证 Token 对应账号已被禁用（登录接口不返回此码） |
| `40103` | 401 | 管理员登录失败（账号不存在、密码错误或账号已禁用统一返回此码与“账号或密码错误”） |
| `40301` | 403 | 无权执行该操作 |
| `40302` | 403 | 资源不属于当前用户 |
| `40303` | 403 | 当前角色无权操作超级管理员核心配置 |
| `40401` | 404 | 资源不存在或已不可见 |
| `40901` | 409 | 业务状态或唯一性冲突（如当前状态不允许、账号/编码已存在） |
| `40902` | 409 | 重复提交或幂等键冲突 |
| `40903` | 409 | 库存不足或超过可借数量 |
| `40904` | 409 | 名额不足 |
| `40905` | 409 | 重复有效预约或重复报名 |
| `40906` | 409 | 超过剩余未还数量 |
| `40907` | 409 | 异常记录状态不允许处理 |
| `40908` | 409 | 活动容量低于已占用名额 |
| `40909` | 409 | 超级管理员保护校验失败 |
| `40910` | 409 | 预约时段容量不能低于受影响未来日期已有有效预约人数 |
| `40911` | 409 | 目标日期存在有效预约，不能新增或解除闭馆日期 |
| `42202` | 422 | 手机验证码错误或过期 |
| `42203` | 422 | 文件类型、大小或数量不符合要求 |
| `42204` | 422 | 日期或时间窗口不允许 |
| `42205` | 422 | 实际借出数量未通过申请/库存上限校验 |
| `42206` | 422 | 实际到馆人数不符合预约人数规则 |
| `42207` | 422 | 借用归还数量或异常说明不符合规则 |
| `42208` | 422 | 业务字段与目标类型不一致 |
| `42901` | 429 | 请求过于频繁 |
| `50001` | 500 | 服务器内部错误 |
| `50301` | 503 | 运行期系统配置初始化异常（仅 `system_settings.id=1` 缺失或不可读）；`REMINDER_ADVANCE_HOURS` 缺失或非正整数属于应用启动/配置校验阶段失败，不静默回退 24 小时，不归入运行期 `50301` |

### 5.5 通用失败示例

```json
{
  "code": 40101,
  "message": "登录状态无效，请重新登录",
  "data": null,
  "request_id": "req_20261216_a1b2c3"
}
```

后续接口规格中的“失败示例”给出该接口主要业务错误；其余通用错误按本节结构与错误码表返回。

## 六、普通用户端 API

### 6.1 用户与认证模块（7 个）

#### U-AUTH-01 微信登录（自动注册）

- **用途/端/认证与权限：** 小程序用微信临时登录码换取用户身份，首次自动创建 `users` 记录；小程序端；公开；无需权限。
- **方法与 URL：** `POST /api/v1/auth/wechat-login`。
- **Path/Query/Body：** Path 无；Query 无；Body：`code` string 必填（1～128 字符，微信登录临时凭证）、`nickname` string 可选（≤100）、`avatar_url` string 可选（≤500）。
- **校验：** `code` 非空；不信任客户端传入的 `openid`；昵称/头像仅允许合法长度。
- **业务/数据/事务：** 服务端用 `code` 调微信接口获取 `openid`（以及可选 `unionid`），在事务中按 `openid` 查找或创建用户并更新 `last_login_at`，签发 Sanctum Token；不保存 `session_key`。关联 `users`、`personal_access_tokens`；不写个人浏览历史；登录接口无业务幂等键，重复调用以同一 `openid` 复用用户，避免重复建号。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"token":"1|xxxxxxxx","token_type":"Bearer","expires_at":"2026-12-23T09:00:00+08:00","user":{"id":12,"nickname":"知夏在看标本","identity_type":null,"identity_type_label":null,"phone_bound":false,"status":"active"}},"request_id":"req_001"}`（演示请求号，正式由后端生成）。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"code":["code不能为空"]}},"request_id":"req_002"}`；微信凭证无效同用 `42201`，系统错误 `50001`。

#### U-AUTH-02 退出登录

- **用途/端/认证与权限：** 撤销当前小程序 Token；小程序端；需 `mini_user` Token；仅当前登录用户。
- **方法与 URL：** `POST /api/v1/auth/logout`。
- **Path/Query/Body：** Path 无；Query 无；Body 无。
- **校验：** `Authorization: Bearer <token>` 必填且有效。
- **业务/数据/事务：** 删除当前 `personal_access_tokens` 记录，不删除用户与业务历史；无需事务、缓存或幂等键。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"logged_out":true},"request_id":"req_003"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_004"}`。

#### U-USER-01 获取个人信息

- **用途/端/认证与权限：** 返回当前用户资料及资料完善状态；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/user/profile`。
- **Path/Query/Body：** 均为无。
- **校验：** Token 必须属于有效且未禁用的普通用户。
- **业务/数据/事务：** 查询 `users`，输出 `identity_type`、`identity_type_label`（学生/教师/校外人员）、手机掩码、是否绑定、资料完整标记、最近登录时间；不返回 `openid` 给非必要页面。无事务/缓存/幂等要求。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":12,"nickname":"知夏在看标本","avatar_url":null,"real_name":"林知夏","identity_type":"student","identity_type_label":"学生","student_staff_no":"20230418","college":"生命科学学院","phone":"138****6210","phone_bound":true,"status":"active","profile_complete":true},"request_id":"req_005"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_006"}`；账号禁用 `40102`。

#### U-USER-02 修改个人信息

- **用途/端/认证与权限：** 修改本人资料；小程序端；需登录；仅本人。
- **方法与 URL：** `PATCH /api/v1/user/profile`。
- **Path/Query/Body：** Path/Query 无；Body：`real_name` string|null 可选（≤50）、`nickname` string|null 可选（≤100）、`avatar_url` string|null 可选（≤500）、`identity_type` string|null 可选（`student|teacher|other_campus`）、`student_staff_no` string|null 可选（≤50）、`college` string|null 可选（≤100）；至少提交一个字段；未提交字段保持原值。
- **校验：** 身份枚举合法；长度校验；手机号、状态、openid 不允许通过本接口修改。
- **业务/数据/事务：** 按白名单更新 `users`；不修改 `phone/status/openid/unionid`；返回更新后资料与完整度。关联 `users`；不涉及缓存/并发锁，使用普通事务；重复 PATCH 为自然幂等。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":12,"real_name":"林知夏","identity_type":"student","identity_type_label":"学生","student_staff_no":"20230418","college":"生命科学学院","profile_complete":true},"request_id":"req_007"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"identity_type":["身份类型不合法"]}},"request_id":"req_008"}`；未登录 `40101`。

#### U-USER-03 发送手机绑定验证码

- **用途/端/认证与权限：** 向待绑定手机号发送短信验证码；小程序端；需登录；仅本人操作。
- **方法与 URL：** `POST /api/v1/user/phone-code`。
- **Path/Query/Body：** Path/Query 无；Body：`phone` string 必填（11 位大陆手机号）。
- **校验：** 正则 `^1[3-9][0-9]{9}$`；手机号未被其他用户绑定；同一用户/手机号 60 秒内不得重复发送、单日上限按配置。
- **业务/数据/事务：** 生成随机验证码，Laravel Cache 保存哈希/有效期 5 分钟/错误次数，不落库；开发环境返回固定测试码模式提示，不返回生产验证码；检查 `users.phone` 唯一性；关联 `users` 与缓存。同一窗口重复请求返回 `42901`（HTTP 429），验证码不写业务日志敏感值。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"phone_masked":"138****6210","expires_in_seconds":300,"resend_after_seconds":60,"test_mode":true},"request_id":"req_009"}`。
- **失败：** `409` `{"code":40901,"message":"该手机号已绑定其他账号","data":null,"request_id":"req_010"}`；频率超限 `42901`。

#### U-USER-04 校验验证码并绑定手机

- **用途/端/认证与权限：** 校验短信验证码并绑定手机号；小程序端；需登录；仅本人。
- **方法与 URL：** `POST /api/v1/user/bind-phone`。
- **Path/Query/Body：** Path/Query 无；Body：`phone` string 必填（11 位手机号）、`code` string 必填（6 位数字验证码）。
- **校验：** 手机号格式；验证码未过期且匹配；手机号唯一；绑定前原子消费验证码，错误次数超限作废。
- **业务/数据/事务：** 在事务中校验 `users.phone` 唯一约束并更新当前用户 `phone`；成功后删除验证码缓存；关联 `users` 与缓存；唯一约束防并发同号绑定；重复提交同一验证码返回 `42202`。手机号不使用短信通知，只用于绑定验证/业务联系。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"phone":"138****6210","phone_bound":true},"request_id":"req_011"}`。
- **失败：** `422` `{"code":42202,"message":"验证码错误或已过期","data":null,"request_id":"req_012"}`；冲突 `40901`。

#### U-USER-05 个人中心概览

- **用途/端/认证与权限：** 返回个人中心统计数字；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/user/overview`。
- **Path/Query/Body：** 均为无。
- **校验：** 仅校验登录状态。
- **业务/数据/事务：** 聚合当前用户收藏数、最近浏览数、进行中预约数、进行中借用数、活动报名数、未读通知数；关联 `specimen_favorites`、`science_article_favorites`、两张浏览表、`visit_reservations`、`specimen_borrowings`、`activity_registrations`、`notifications`。只读聚合，无事务；可使用 60 秒短缓存，用户收藏/预约/借用/通知变更时失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"favorite_count":5,"browse_history_count":38,"active_reservation_count":1,"active_borrowing_count":2,"active_registration_count":2,"unread_notification_count":2},"request_id":"req_013"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_014"}`。

### 6.2 公共首页、轮播与设置模块（3 个）

#### U-PUB-01 首页聚合

- **用途/端/认证与权限：** 一次性返回首页轮播、公告、热门标本、最新标本、近期活动及场馆信息；小程序端；公开/可选登录；无权限。
- **方法与 URL：** `GET /api/v1/home`。
- **Path/Query/Body：** Path/Query/Body 无。
- **校验：** 无查询参数。可选 Token 按 4.3 统一规则处理：未携带 `Authorization` 时按游客处理；携带 Token 时必须有效，无效、过期或已撤销返回 `40101`，不得静默降级为游客；Token 所属账号被禁用返回 `40102`。
- **业务/数据/事务：** 读取有效轮播、置顶/最新公告、按 `view_count DESC, favorite_count DESC` 取热门标本、按 `created_at DESC` 取最新已发布标本、当前可报名近期活动、公开场馆设置；关联 `system_settings`、`banners`、`announcements`、`specimens`、`specimen_favorites`、`activities`。只读，无事务；首页聚合结果建议缓存 60 秒，后台内容变更触发失效。未携带 Token 时按游客返回公开聚合数据；携带有效 Token 时按登录用户上下文处理，并允许返回适用的个性化信息。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"museum":{"name":"青麓校园标本馆","opening_hours":"09:00-17:00","address":"生科楼东翼102室"},"banners":[],"announcements":[],"hot_specimens":[],"latest_specimens":[],"upcoming_activities":[]},"request_id":"req_015"}`。
- **失败：** `500` `{"code":50001,"message":"服务器内部错误","data":null,"request_id":"req_016"}`；`401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_016a"}`（携带无效、过期或已撤销 Token，不降级为游客）；Token 所属账号禁用 `401`/`40102`。

#### U-PUB-02 轮播图列表

- **用途/端/认证与权限：** 查询启用中的首页轮播；小程序端；公开；无权限。
- **方法与 URL：** `GET /api/v1/banners`。
- **Path/Query/Body：** 均为无。
- **校验：** 无。
- **业务/数据/事务：** 返回 `banners` 中未软删除且 `is_enabled=TRUE` 的记录，按 `sort_order ASC, id ASC` 排序，附目标类型与目标摘要；不返回失效目标。关联 `banners` 及四个目标表；只读，可缓存 60 秒。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":1,"title":"主展厅冬季开放预约","image_url":"https://example.test/banner-1.jpg","target_type":"announcement","target_id":3,"sort_order":1}]},"request_id":"req_017"}`。
- **失败：** `500` `{"code":50001,"message":"服务器内部错误","data":null,"request_id":"req_018"}`。

#### U-PUB-03 公开系统设置

- **用途/端/认证与权限：** 获取小程序首页和预约页使用的场馆基础信息与预约规则；小程序端；公开；无权限。
- **方法与 URL：** `GET /api/v1/public/settings`。
- **Path/Query/Body：** 均为无。
- **校验：** `system_settings.id=1` 必须存在且可读，运行期缺失或不可读返回 HTTP 503/`50301`。
- **业务/数据/事务：** 读取 `system_settings` 的场馆字段、`advance_booking_days`、`max_reservation_people`，以及部署环境配置中的 `reminder_advance_hours`（只读）；关联 `system_settings`。只读，可缓存 5 分钟，配置更新时失效；`REMINDER_ADVANCE_HOURS` 缺失或非正整数在应用启动/配置校验阶段明确报错，不静默回退 24 小时，也不归入运行期 `50301`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"museum_name":"青麓校园标本馆","museum_intro":"校园教学科普展馆","opening_hours":"09:00-17:00","closed_day_note":"每周一闭馆维护","address":"生科楼东翼102室","contact_phone":"021-65890124","advance_booking_days":14,"max_reservation_people":15,"reminder_advance_hours":24},"request_id":"req_019"}`。
- **失败：** `503` `{"code":50301,"message":"系统配置初始化异常","data":null,"request_id":"req_020"}`。

### 6.3 标本、收藏与浏览模块（9 个）

#### U-SP-01 标本分类列表

- **用途/端/认证与权限：** 获取启用的标本一级分类；小程序端；公开；无权限。
- **方法与 URL：** `GET /api/v1/specimen-categories`。
- **Path/Query/Body：** 均为无。
- **校验：** 无。
- **业务/数据/事务：** 查询 `specimen_categories` 中 `is_enabled=TRUE`，按 `sort_order ASC, id ASC` 返回分类封面、描述和已发布标本展示数量；关联 `specimen_categories`、`specimens`；只读可缓存 5 分钟，后台分类变更失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":1,"name":"植物标本","code":"CAT-PLT","image_url":"https://example.test/cat-plt.jpg","description":"腊叶、浸制标本","specimen_count":920,"sort_order":1}]},"request_id":"req_021"}`。
- **失败：** `500` `{"code":50001,"message":"服务器内部错误","data":null,"request_id":"req_022"}`。

#### U-SP-02 标本列表、筛选与热门排序

- **用途/端/认证与权限：** 已发布标本分页列表，支持分类、关键词、可借筛选及热门/最新排序；小程序端；公开/可选登录；无权限。
- **方法与 URL：** `GET /api/v1/specimens`。
- **Path/Query/Body：** Path/Body 无；Query：`page`、`page_size`、`category_id` int 可选、`keyword` string 可选（≤100）、`borrowable` 0/1 可选、`sort_by` 可选（`default|created_at|view_count|name`，默认 `created_at`）、`sort_order` 可选（`asc|desc`）。热门查询使用 `sort_by=view_count&sort_order=desc`，按浏览量降序、`favorite_count` 降序、`id` 升序；借用页使用 `borrowable=1`。
- **校验：** 分页范围；分类存在且启用；排序白名单；`borrowable=1` 时仅 `display_status='published' AND allow_borrow=TRUE AND available_quantity>0 AND deleted_at IS NULL`。可选 Token 按统一规则处理：未携带按游客；携带有效 Token 按登录用户返回收藏状态等适用个性化信息；无效、过期或已撤销返回 `40101`，不降级游客；账号禁用返回 `40102`。
- **业务/数据/事务：** 返回公开字段、封面图、分类、收藏数、登录用户收藏状态及 `borrow_status` 派生标签（可借用/仅馆内展陈/已借完）；关联 `specimens`、`specimen_categories`、`specimen_images`、`specimen_favorites`；只读无事务，公共列表缓存 60 秒，登录收藏状态不缓存。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":8,"specimen_code":"SP-PLT-0108","name":"银杏腊叶标本","scientific_name":"Ginkgo biloba L.","category":{"id":1,"name":"植物标本"},"cover_url":"https://example.test/sp-0108-cover.jpg","view_count":1428,"favorite_count":96,"is_favorite":false,"borrowable":true,"available_quantity":3,"borrow_status":"available"}],"pagination":{"page":1,"page_size":20,"total":2316,"total_pages":116,"has_more":true}},"request_id":"req_023"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"sort_by":["不支持的排序字段"]}},"request_id":"req_024"}`；`401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_024a"}`（携带无效、过期或已撤销 Token，不降级游客）。

#### U-SP-03 标本搜索

- **用途/端/认证与权限：** 按标本名称、学名、别名、编号进行关键词检索；小程序端；公开/可选登录；无权限。
- **方法与 URL：** `GET /api/v1/specimens/search`。
- **Path/Query/Body：** Path/Body 无；Query：`keyword` string 必填（1～100）、`category_id` int 可选、`page`、`page_size`。
- **校验：** `keyword` 去除空白后非空；分页合法；仅返回已发布且未删除标本。可选 Token 按统一规则处理：未携带按游客；携带有效 Token 按登录用户上下文处理并允许返回适用个性化信息；无效、过期或已撤销返回 `40101`，不降级游客；账号禁用返回 `40102`。
- **业务/数据/事务：** 对 `specimens.name`、`specimen_code`、`scientific_name`、`aliases` 做模糊匹配，返回与列表一致的精简标本卡片；关联 `specimens`、`specimen_categories`、`specimen_images`、`specimen_favorites`；只读无事务；搜索结果不写浏览历史。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":8,"specimen_code":"SP-PLT-0108","name":"银杏腊叶标本","scientific_name":"Ginkgo biloba L.","category_name":"植物标本","cover_url":"https://example.test/sp-0108-cover.jpg"}],"pagination":{"page":1,"page_size":20,"total":2,"total_pages":1,"has_more":false}},"request_id":"req_025"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"keyword":["关键词不能为空"]}},"request_id":"req_026"}`；`401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_026a"}`（携带无效、过期或已撤销 Token，不降级游客）。

#### U-SP-04 标本详情与详情浏览量

- **用途/端/认证与权限：** 返回标本详图、档案、库存状态并统计内容浏览量；小程序端；公开/可选登录；无权限。
- **方法与 URL：** `GET /api/v1/specimens/{id}`。
- **Path/Query/Body：** Path：`id` bigint 必填、正数；Query/Body 无。可选 Header：`X-Visitor-Id`（游客稳定 UUID，≤64）；未携带时服务端生成并通过响应头 `X-Visitor-Id` 返回，客户端保存复用。
- **校验：** 仅非软删除且 `display_status='published'` 可查看，否则 `40401`；游客身份标识只接受合法字符，禁止把 IP/User-Agent 当访客标识。可选 Token 按统一规则处理：未携带按游客；携带有效 Token 按登录用户返回收藏状态等适用个性化信息；无效、过期或已撤销返回 `40101`，不降级游客；账号禁用返回 `40102`。
- **业务/数据/事务：** 读取标本、分类、图集、收藏数及登录用户收藏状态。浏览量按第三阶段确认规则：登录用户缓存键 `view:{type}:{id}:user:{user_id}`，游客键 `view:{type}:{id}:guest:{visitor_id}`；30 分钟内同一访问者只计一次，超过 30 分钟可再计，成功占位后原子增加 `specimens.view_count`；登录用户同事务/紧随 upsert `specimen_browse_histories`，游客不写个人浏览历史；清空浏览不影响内容 `view_count`。关联 `specimens`、`specimen_categories`、`specimen_images`、`specimen_favorites`、`specimen_browse_histories`、缓存。缓存占位与计数要避免重复刷新造成重复计数；详情视图并非全局幂等。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":8,"specimen_code":"SP-PLT-0108","name":"银杏腊叶标本","scientific_name":"Ginkgo biloba L.","aliases":"白果树、公孙树","category":{"id":1,"name":"植物标本"},"collection_location":"青麓大学东区植物园","collection_date":"2025-10-18","collector":"张明德 教授","specimen_source":"校园野外采集","morphology":"叶片呈扇形","science_value":"中生代孑遗植物","popular_intro":"校园银杏季代表标本","preservation_method":"台纸压制","storage_location":"A区-植物柜04","total_quantity":6,"available_quantity":3,"borrowed_quantity":2,"abnormal_pending_quantity":1,"allow_borrow":true,"display_status":"published","view_count":1429,"favorite_count":96,"is_favorite":false,"images":[{"id":1,"image_url":"https://example.test/img-1.jpg","sort_order":1,"is_cover":true},{"id":2,"image_url":"https://example.test/img-2.jpg","sort_order":2,"is_cover":false}]},"request_id":"req_027"}`。
- **失败：** `404` `{"code":40401,"message":"标本不存在或已下架","data":null,"request_id":"req_028"}`；`401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_028a"}`（携带无效、过期或已撤销 Token，不降级游客）。

#### U-SP-05 收藏标本

- **用途/端/认证与权限：** 当前用户收藏标本；小程序端；需登录；仅本人，任意有效登录用户。
- **方法与 URL：** `POST /api/v1/specimens/{id}/favorite`。
- **Path/Query/Body：** Path：`id` bigint 必填；Query/Body 无。
- **校验：** 用户有效；标本存在且可公开查看；重复收藏按幂等成功处理。
- **业务/数据/事务：** 在 `specimen_favorites` 按唯一键 `(user_id, specimen_id)` 执行幂等写入；并发重复由唯一约束兜底；关联 `specimens`、`specimen_favorites`；可能失效首页热门/收藏数缓存；无需事务跨表，单条 upsert 即可。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"specimen_id":8,"is_favorite":true,"favorited_at":"2026-12-16T09:00:00+08:00"},"request_id":"req_029"}`。
- **失败：** `404` `{"code":40401,"message":"标本不存在或已下架","data":null,"request_id":"req_030"}`；未登录 `40101`。

#### U-SP-06 取消收藏标本

- **用途/端/认证与权限：** 取消当前用户对标本的收藏；小程序端；需登录；仅本人。
- **方法与 URL：** `DELETE /api/v1/specimens/{id}/favorite`。
- **Path/Query/Body：** Path：`id` bigint 必填；Query/Body 无。
- **校验：** Path 为正整数；已取消收藏时也返回成功“未收藏”。
- **业务/数据/事务：** 删除当前用户与 `specimen_id` 匹配的 `specimen_favorites` 行；不删除标本和历史借用；关联 `specimen_favorites`、`specimens`；幂等；使收藏数缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"specimen_id":8,"is_favorite":false},"request_id":"req_031"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_032"}`；参数错误 `42201`。

#### U-SP-07 我的收藏列表

- **用途/端/认证与权限：** 按类型分页返回本人标本或文章收藏；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/user/favorites`。
- **Path/Body 无；Query：** `target_type` string 必填（`specimen|article`）、`page`、`page_size`。
- **校验：** `target_type` 枚举；分页合法；仅按当前 `user_id` 查询。
- **业务/数据/事务：** `specimen` 查询 `specimen_favorites` 与标本、封面、分类，返回下架/删除不可用标记；`article` 查询 `science_article_favorites` 与文章、分类、封面；按收藏时间降序；关联 `specimen_favorites`、`science_article_favorites` 及目标表。只读无事务；用户取消收藏后记录即删除，不保留取消历史。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"target_type":"specimen","items":[{"target_id":8,"title":"银杏腊叶标本","cover_url":"https://example.test/sp-0108-cover.jpg","category_name":"植物标本","is_available":true,"favorited_at":"2026-12-12T10:00:00+08:00"}],"pagination":{"page":1,"page_size":20,"total":3,"total_pages":1,"has_more":false}},"request_id":"req_033"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"target_type":["必须为specimen或article"]}},"request_id":"req_034"}`。

#### U-SP-08 我的浏览记录

- **用途/端/认证与权限：** 查看本人标本/文章最近浏览记录，可按类型筛选或合并；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/user/browse-history`。
- **Path/Body 无；Query：** `target_type` 可选（`all|specimen|article`，默认 `all`）、`page`、`page_size`。
- **校验：** 类型枚举；分页合法；只查当前用户。
- **业务/数据/事务：** `specimen` 查 `specimen_browse_histories`，`article` 查 `science_article_browse_histories`，`all` 合并并按 `last_viewed_at DESC` 排序；返回 `last_viewed_at`、个人浏览次数、目标可访问状态；关联两张浏览表与目标表。无事务；不清空内容累计浏览量；不新增事件表。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"target_type":"specimen","target_id":32,"title":"莱德利基三叶虫","subtitle":"古生物化石","last_viewed_at":"2026-12-16T10:24:00+08:00","personal_view_count":3,"is_available":true},{"target_type":"article","target_id":5,"title":"寒武纪海洋霸主：三叶虫如何留下五亿年的石化印记","subtitle":"古生物演化","last_viewed_at":"2026-12-15T19:40:00+08:00","personal_view_count":1,"is_available":true}],"pagination":{"page":1,"page_size":20,"total":38,"total_pages":2,"has_more":true}},"request_id":"req_035"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_036"}`。

#### U-SP-09 清空浏览记录

- **用途/端/认证与权限：** 清空当前用户全部或指定类型最近浏览记录；小程序端；需登录；仅本人。
- **方法与 URL：** `DELETE /api/v1/user/browse-history`。
- **Path/Body 无；Query：** `target_type` 可选（`all|specimen|article`，默认 `all`）。
- **校验：** 类型枚举；只允许当前用户。
- **业务/数据/事务：** 删除对应用户浏览表中的记录，返回删除数量；`all` 时在同一事务清理两张表；关联两张浏览表；不扣减 `specimens.view_count` 或 `science_articles.view_count`；幂等（已清空再次调用返回删除数 0）。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"target_type":"all","deleted_specimen":2,"deleted_article":1,"content_view_count_changed":false},"request_id":"req_037"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_038"}`。

### 6.4 参观预约模块（8 个）

#### U-VIS-01 获取预约规则

- **用途/端/认证与权限：** 返回当前预约窗口、单次人数上限和场馆预约说明；小程序端；公开；无权限。
- **方法与 URL：** `GET /api/v1/visit/rules`。
- **Path/Query/Body：** 均为无。
- **校验：** `system_settings.id=1` 必须存在。
- **业务/数据/事务：** 读取 `advance_booking_days`、`max_reservation_people`、闭馆说明，并读取部署环境配置 `reminder_advance_hours`；关联 `system_settings`；只读可缓存 5 分钟，配置变更失效；`system_settings.id=1` 运行期缺失或不可读返回 HTTP 503/`50301`，`REMINDER_ADVANCE_HOURS` 缺失或非正整数属于应用启动/配置校验阶段失败，不静默回退 24 小时，也不归入运行期 `50301`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"advance_booking_days":14,"max_reservation_people":15,"closed_day_note":"每周一闭馆维护","reminder_advance_hours":24},"request_id":"req_039"}`。
- **失败：** `503` `{"code":50301,"message":"系统配置初始化异常","data":null,"request_id":"req_040"}`。

#### U-VIS-02 获取可预约日期

- **用途/端/认证与权限：** 返回允许提前预约窗口内的日期及闭馆/可约概况；小程序端；公开；无权限。
- **方法与 URL：** `GET /api/v1/visit/available-dates`。
- **Path/Body 无；Query：** `from` 可选（日期，默认今天）、`days` 可选（1～31，默认取系统配置 `advance_booking_days`）。
- **校验：** `from` 不得早于今天；查询范围不得超过系统实际提前预约窗口；日期格式合法。
- **业务/数据/事务：** 对窗口内每个日期检查 `visit_closed_dates`，统计启用时段的剩余名额；返回 `date`、`is_closed`、`closed_reason`、`has_available_slot`；关联 `system_settings`、`visit_time_slots`、`visit_closed_dates`、`visit_reservations`。只读无事务；不写名额快照。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"date":"2026-12-16","weekday":"周三","is_closed":false,"has_available_slot":true},{"date":"2026-12-18","weekday":"周五","is_closed":false,"has_available_slot":true},{"date":"2026-12-21","weekday":"周一","is_closed":true,"closed_reason":"每周一闭馆维护","has_available_slot":false}]},"request_id":"req_041"}`。
- **失败：** `422` `{"code":42204,"message":"日期不在允许预约范围内","data":null,"request_id":"req_042"}`。

#### U-VIS-03 获取指定日期可预约时段与剩余名额

- **用途/端/认证与权限：** 返回指定日期的启用时段、名额、已占用人数、剩余名额和是否可预约；小程序端；公开；无权限。
- **方法与 URL：** `GET /api/v1/visit/time-slots`。
- **Path/Body 无；Query：** `date` date 必填（`YYYY-MM-DD`）。
- **校验：** 日期格式；日期必须在提前预约窗口内；闭馆/已过期日期返回不可预约状态。
- **业务/数据/事务：** 读取启用时段，计算每时段 `occupied = SUM(party_size) WHERE status IN ('pending_review','approved')`，`remaining = capacity - occupied`；返回闭馆状态；关联 `visit_time_slots`、`visit_closed_dates`、`visit_reservations`、`system_settings`。只读无事务；实时计算，不使用冗余名额计数器。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"date":"2026-12-18","is_closed":false,"closure_reason":null,"time_slots":[{"id":1,"name":"上午场","start_time":"09:00:00","end_time":"11:30:00","capacity":60,"occupied":42,"remaining":18,"is_enabled":true,"is_available":true,"description":"含每日定时科普导览"}]},"request_id":"req_043"}`。
- **失败：** `422` `{"code":42204,"message":"日期不在允许预约范围内","data":null,"request_id":"req_044"}`。

#### U-VIS-04 提交参观预约

- **用途/端/认证与权限：** 创建参观预约并在提交时立即占用名额；小程序端；需登录；仅本人提交。
- **方法与 URL：** `POST /api/v1/visit/reservations`。可选 `Idempotency-Key` Header。
- **Path 无；Query 无；Body：** `time_slot_id` integer 必填（>0 且对应启用时段）、`visit_date` date 必填、`party_size` integer 必填（>0）、`contact_name` string 必填（≤50）、`contact_phone` string 必填（≤20）、`visit_note` string 可选（≤1000）。
- **校验：** 字段类型/长度；`party_size <= system_settings.max_reservation_people`；日期处于提前预约窗口且不在有效闭馆日；时段启用；同一用户同日期同有效时段不能存在 `pending_review/approved` 记录；服务层校验剩余名额。
- **业务/数据/事务：** 事务开始时先按统一预约锁顺序锁定 `system_settings.id=1`（协调锁），再锁定对应 `visit_time_slots` 行；再检查闭馆日期、报名窗口、时段启用和重复预约，并汇总该日期时段 `pending_review + approved` 的 `party_size`，确认 `occupied + party_size <= slot.capacity`；写入 `visit_reservations`，保存 `slot_name/slot_start_time/slot_end_time` 快照，生成唯一 `reservation_no`，初始 `status=pending_review`。关联 `visit_reservations`、`visit_time_slots`、`visit_closed_dates`、`system_settings`。支持 `Idempotency-Key`（按 10.1 统一作用域，建议保存 24 小时）；有效预约部分唯一索引防并发重复；预约提交与时段新增/修改/启停、闭馆日期新增/解除使用同一协调锁与时段行锁策略（详见 10.4）；本提交接口不生成审核结果通知。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":21,"reservation_no":"RES-20261216-12","visit_date":"2026-12-18","slot_name":"上午场","slot_start_time":"09:00:00","slot_end_time":"11:30:00","party_size":3,"status":"pending_review","status_label":"待审核","occupied":true},"request_id":"req_045"}`。
- **失败：** `409` `{"code":40904,"message":"该时段剩余名额不足","data":null,"request_id":"req_046"}`；重复有效预约 `40905`；时段停用 `40901`；闭馆/超窗口 `42204`；重复请求 `40902`。

#### U-VIS-05 我的参观预约列表

- **用途/端/认证与权限：** 分页查询当前用户全部预约；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/user/reservations`。
- **Path 无；Query：** `status` 可选（`pending_review|approved|rejected|cancelled|completed`，可逗号分隔）、`page`、`page_size`、`sort_by` 可选（`visit_date|created_at`，默认 `created_at`）、`sort_order` 可选。
- **校验：** 状态白名单、日期/分页参数合法；只按当前 `user_id` 查询。
- **业务/数据/事务：** 返回预约编号、日期、时段快照、人数、状态、状态标签、审核/取消/到馆摘要；关联 `visit_reservations`；只读无事务；不返回其他历史步骤的敏感后台信息。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":21,"reservation_no":"RES-20261216-12","visit_date":"2026-12-18","slot_name":"上午场","slot_start_time":"09:00:00","slot_end_time":"11:30:00","party_size":3,"contact_name":"林知夏","status":"pending_review","status_label":"待审核","can_cancel":true}],"pagination":{"page":1,"page_size":20,"total":4,"total_pages":1,"has_more":false}},"request_id":"req_047"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_048"}`。

#### U-VIS-06 获取预约详情

- **用途/端/认证与权限：** 查询本人预约完整详情；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/visit/reservations/{id}`。
- **Path：** `id` bigint 必填；Query/Body 无。
- **校验：** 预约存在且 `user_id` 等于当前用户；否则 `40401/40302`。
- **业务/数据/事务：** 返回预约信息、时段快照、全部审核字段、取消字段、到馆登记结果（到馆结果/实际人数/时间/备注）、操作时间线；关联 `visit_reservations`、关联的 `admin_users` 显示姓名（不返回密码、手机号等敏感字段）；只读无事务。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":21,"reservation_no":"RES-20261216-12","visit_date":"2026-12-18","slot_name":"上午场","slot_start_time":"09:00:00","slot_end_time":"11:30:00","party_size":3,"contact_name":"林知夏","contact_phone":"138****6210","visit_note":"生态学课程调研","status":"pending_review","status_label":"待审核","review":{"reviewed_by_name":null,"reviewed_at":null,"review_note":null},"cancellation":null,"arrival":{"result":null,"result_label":null,"actual_attendee_count":null,"checked_in_at":null,"checkin_note":null}},"request_id":"req_049"}`。
- **失败：** `404` `{"code":40401,"message":"预约不存在","data":null,"request_id":"req_050"}`。

#### U-VIS-07 查询预约状态

- **用途/端/认证与权限：** 轻量查询本人预约当前状态与是否可取消；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/user/reservations/{id}/status`。
- **Path：** `id` bigint 必填；Query/Body 无。
- **校验：** 归属校验。
- **业务/数据/事务：** 仅返回 `id/reservation_no/status/status_label/can_cancel/reviewed_at/cancelled_at/arrival_result/updated_at`；`can_cancel` 由服务层按状态和参观开始时间派生；关联 `visit_reservations`；只读无缓存要求。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":21,"reservation_no":"RES-20261216-12","status":"pending_review","status_label":"待审核","can_cancel":true,"arrival_result":null,"updated_at":"2026-12-16T09:00:00+08:00"},"request_id":"req_051"}`。
- **失败：** `403` `{"code":40302,"message":"无权查看该预约","data":null,"request_id":"req_052"}`。

#### U-VIS-08 用户取消预约

- **用途/端/认证与权限：** 用户取消本人待审核或尚未到参观时间的已通过预约；小程序端；需登录；仅本人。
- **方法与 URL：** `POST /api/v1/visit/reservations/{id}/cancel`。
- **Path：** `id` bigint 必填；Query 无；Body：`cancel_reason` string 可选（≤500）。
- **校验：** 归属校验；当前状态必须为 `pending_review` 或 `approved`，且预约参观时间尚未开始；`completed/rejected` 不允许取消。
- **业务/数据/事务：** 事务内锁定预约，校验状态和时间，更新 `status=cancelled`、`cancelled_by_type=user`、`cancelled_by_admin_id=NULL`、`cancelled_at=now()`、`cancel_reason`；释放名额（状态不再参与占用统计）；关联 `visit_reservations`。无额外汇总表；重复取消幂等返回当前状态；名额释放与状态变更同事务。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":21,"status":"cancelled","status_label":"已取消","cancelled_at":"2026-12-16T10:00:00+08:00","quota_released":3},"request_id":"req_053"}`。
- **失败：** `409` `{"code":40901,"message":"当前预约状态不允许取消","data":null,"request_id":"req_054"}`；越权 `40302`。

### 6.5 标本借用模块（6 个）

#### U-BRW-01 提交标本借用申请

- **用途/端/认证与权限：** 用户提交单标本、可多件的借用申请，进入待审核，不扣库存；小程序端；需登录；仅本人。
- **方法与 URL：** `POST /api/v1/borrowings`。可选 `Idempotency-Key` Header。
- **Path/Query 无；Body：** `specimen_id` bigint 必填、`request_quantity` integer 必填（>0）、`purpose_type` string 必填（`teaching|research|campus_display|other`）、`purpose_detail` string 可选（≤1000）、`planned_borrow_date` date 必填、`expected_return_date` date 必填、`contact_name` string 必填（≤50）、`contact_phone` string 必填（≤20）。
- **校验：** 标本存在、未删除、`display_status='published'`、`allow_borrow=TRUE`；`request_quantity <= specimen.available_quantity`；预计借用日期不早于当天且归还日期不早于借用日期；用途枚举合法。
- **业务/数据/事务：** 在事务中锁定标本行做可借校验，创建 `specimen_borrowings`（唯一 `borrowing_no`、`status=pending_review`），不扣减库存、不生成借出记录；关联 `specimen_borrowings`、`specimens`、`users`。支持幂等键；重复提交（同键）返回首次结果；提交后允许在待审核期间上传附件；审核通过后才进入待借出。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":31,"borrowing_no":"BRW-20261216-01","specimen_id":8,"request_quantity":2,"status":"pending_review","status_label":"待审核","stock_deducted":false},"request_id":"req_055"}`。
- **失败：** `409` `{"code":40903,"message":"申请数量超过当前可借库存","data":null,"request_id":"req_056"}`；不可借/标本下架 `40901`；日期非法 `42201`。

#### U-BRW-02 上传借用证明材料

- **用途/端/认证与权限：** 为本人待审核借用申请上传一份证明材料；小程序端；需登录；仅申请本人。
- **方法与 URL：** `POST /api/v1/borrowings/{id}/attachments`（`multipart/form-data`）。
- **Path：** `id` bigint 必填；Query 无；Body：`file` file 必填（单次一份，PDF/JPEG/PNG，≤10 MB；可重复调用上传多份）。
- **校验：** 申请存在且属于当前用户；状态为 `pending_review`；文件真实 MIME、大小、扩展名校验；同一申请允许多个附件，不限制为单文件。
- **业务/数据/事务：** 存储文件到私有目录/对象存储，在 `specimen_borrowing_attachments` 写入 `file_path/original_name/mime_type/file_size_bytes/uploaded_at`；关联 `specimen_borrowings`、`specimen_borrowing_attachments`；一次文件写入不涉及多个业务表；不保留版本；审核后只读，不能上传/删除。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":101,"borrowing_id":31,"original_name":"植物学实验课程借用证明.pdf","mime_type":"application/pdf","file_size_bytes":1468006,"uploaded_at":"2026-12-16T10:10:00+08:00"},"request_id":"req_057"}`。
- **失败：** `422` `{"code":42203,"message":"文件类型或大小不符合要求","data":null,"request_id":"req_058"}`；状态不允许 `40901`。

#### U-BRW-03 删除借用证明材料

- **用途/端/认证与权限：** 删除本人待审核申请中误传的附件；小程序端；需登录；仅申请本人。
- **方法与 URL：** `DELETE /api/v1/borrowings/{id}/attachments/{attachmentId}`。
- **Path：** `id`、`attachmentId` 均 bigint 必填；Query/Body 无。
- **校验：** 申请归属；申请状态 `pending_review`；附件属于该申请。
- **业务/数据/事务：** 删除 `specimen_borrowing_attachments` 元数据和存储文件；关联附件表；删除为幂等，但审核后返回状态禁止；不记录被删附件历史。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":101,"deleted":true},"request_id":"req_059"}`。
- **失败：** `409` `{"code":40901,"message":"申请已进入审核，不允许修改附件","data":null,"request_id":"req_060"}`。

#### U-BRW-04 我的标本借用列表

- **用途/端/认证与权限：** 分页查询本人借用申请及状态；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/user/borrowings`。
- **Path 无；Query：** `status` 可选（七种状态编码，可逗号分隔）、`page`、`page_size`、`sort_by` 可选（`created_at|expected_return_date`）、`sort_order` 可选。
- **校验：** 状态白名单、分页/排序合法；仅当前用户。
- **业务/数据/事务：** 返回申请编号、标本摘要、申请数量、实际借出数量、累计归还数量、剩余未还数量、状态标签、`is_overdue`（状态为 `borrowed/partially_returned`、当前日期晚于预计归还日期且剩余未还>0 时派生）；关联 `specimen_borrowings`、`specimens`、`specimen_borrowing_lends`、`specimen_borrowing_returns`；只读无事务，不返回管理员隐私字段。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":31,"borrowing_no":"BRW-20261216-01","specimen":{"id":8,"specimen_code":"SP-PLT-0108","name":"银杏腊叶标本"},"request_quantity":4,"actual_quantity":4,"returned_quantity":2,"remaining_quantity":2,"status":"partially_returned","status_label":"部分归还","is_overdue":true,"expected_return_date":"2026-12-14"}],"pagination":{"page":1,"page_size":20,"total":4,"total_pages":1,"has_more":false}},"request_id":"req_061"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_062"}`。

#### U-BRW-05 获取借用详情与相关记录

- **用途/端/认证与权限：** 查询本人借用申请、附件、审核、借出、历次归还及异常/流水关联；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/borrowings/{id}`。
- **Path：** `id` bigint 必填；Query/Body 无。
- **校验：** 归属校验；申请存在。
- **业务/数据/事务：** 返回申请字段、证明材料清单（含访问 URL）、审核信息、实际借出信息、多次归还记录（完好/损坏/丢失/异常说明）、异常记录摘要、相关库存流水摘要；关联 `specimen_borrowings`、`specimen_borrowing_attachments`、`specimen_borrowing_lends`、`specimen_borrowing_returns`、`specimen_inventory_anomalies`、`specimen_inventory_logs`、`admin_users`（仅显示公开姓名）；只读，不修改业务状态。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":31,"borrowing_no":"BRW-20261216-01","status":"partially_returned","status_label":"部分归还","is_overdue":true,"request_quantity":4,"specimen":{"id":8,"name":"银杏腊叶标本","specimen_code":"SP-PLT-0108"},"review":{"reviewer_name":"借用管理员","reviewed_at":"2026-12-09T15:30:00+08:00","review_note":"同意教学借用"},"attachments":[{"id":101,"original_name":"植物学实验课程借用证明.pdf","download_url":"https://example.test/signed/101"}],"lend":{"actual_quantity":4,"lent_at":"2026-12-10T10:15:00+08:00","handler_name":"陈馆长"},"returns":[{"id":1,"returned_at":"2026-12-14T16:40:00+08:00","good_quantity":1,"damaged_quantity":1,"lost_quantity":0,"anomaly_note":"台纸折损","acceptor_name":"李老师"}],"anomalies":[{"id":5,"anomaly_no":"ABN-20261214-01","anomaly_type":"damaged","status":"pending_repair","quantity":1}],"inventory_logs":[{"operation_no":"OP-BRW-20261210-01","balance_type":"borrowed","quantity_delta":4}]},"request_id":"req_063"}`。
- **失败：** `404` `{"code":40401,"message":"借用申请不存在","data":null,"request_id":"req_064"}`。

#### U-BRW-06 用户撤回借用申请

- **用途/端/认证与权限：** 用户撤回本人待审核借用申请；小程序端；需登录；仅申请本人。
- **方法与 URL：** `POST /api/v1/borrowings/{id}/cancel`。
- **Path：** `id` bigint 必填；Query 无；Body：`cancel_reason` string 可选（≤500）。
- **校验：** 归属校验；仅 `pending_review` 可撤回；待借出及以后状态只能由借用管理员处理。
- **业务/数据/事务：** 事务锁定申请，更新 `status=cancelled`、`cancelled_by_type=user`、`cancelled_by_admin_id=NULL`、`cancelled_at=now()`、`cancel_reason`；不改库存、不写库存流水；关联 `specimen_borrowings`；重复撤回幂等返回当前取消状态。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":31,"status":"cancelled","status_label":"已取消","cancelled_at":"2026-12-16T10:20:00+08:00"},"request_id":"req_065"}`。
- **失败：** `409` `{"code":40901,"message":"仅待审核状态可撤回","data":null,"request_id":"req_066"}`；越权 `40302`。

### 6.6 科普文章模块（5 个）

#### U-ART-01 科普文章分类列表

- **用途/端/认证与权限：** 返回启用的文章分类；小程序端；公开；无权限。
- **方法与 URL：** `GET /api/v1/article-categories`。
- **Path/Query/Body：** 均为无。
- **校验：** 无。
- **业务/数据/事务：** 查询 `science_article_categories` 中 `is_enabled=TRUE`，按 `sort_order`、`id` 升序，附已发布文章数；关联分类表和文章表；只读可缓存。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":1,"name":"古生物演化","sort_order":1,"article_count":12}]},"request_id":"req_067"}`。
- **失败：** `500` `{"code":50001,"message":"服务器内部错误","data":null,"request_id":"req_068"}`。

#### U-ART-02 科普文章列表与搜索

- **用途/端/认证与权限：** 分页查询已发布文章，支持分类、关键词和排序；小程序端；公开；无权限。
- **方法与 URL：** `GET /api/v1/articles`。
- **Path/Body 无；Query：** `category_id` int 可选、`keyword` string 可选（≤100）、`page`、`page_size`、`sort_by` 可选（`published_at|view_count`，默认 `published_at`）、`sort_order` 可选。
- **校验：** 分类存在且启用（若传）；分页/排序合法；仅 `status='published' AND deleted_at IS NULL`。
- **业务/数据/事务：** 支持标题、摘要、正文关键词检索，置顶优先、默认发布时间倒序；返回封面、标题、摘要、分类、作者、发布时间、浏览量；关联 `science_articles`、`science_article_categories`；只读可缓存 60 秒；相关文章推荐不落库。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":5,"title":"寒武纪海洋霸主：三叶虫如何留下五亿年的石化印记","summary":"解析三叶虫背甲构造与保存机制","category":{"id":1,"name":"古生物演化"},"author":"周远航 副教授 · 古生物教研室","cover_url":"https://example.test/article-5.jpg","published_at":"2026-12-08T10:30:00+08:00","view_count":1428,"is_pinned":true}],"pagination":{"page":1,"page_size":20,"total":38,"total_pages":2,"has_more":true}},"request_id":"req_069"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"category_id":["分类不存在"]}},"request_id":"req_070"}`。

#### U-ART-03 科普文章详情与详情浏览量

- **用途/端/认证与权限：** 返回文章详情，按确认规则统计内容浏览量和登录用户最近浏览；小程序端；公开/可选登录；无权限。
- **方法与 URL：** `GET /api/v1/articles/{id}`。游客可携带可选 Header `X-Visitor-Id`。
- **Path：** `id` bigint 必填；Query/Body 无。
- **校验：** 仅已发布且未软删除文章可查看，否则 `40401`；访问者标识合法。可选 Token 按统一规则处理：未携带按游客；携带有效 Token 按登录用户返回收藏状态及个人浏览等适用个性化信息；无效、过期或已撤销返回 `40101`，不降级游客；账号禁用返回 `40102`。
- **业务/数据/事务：** 登录用户使用 `user:{id}`、游客使用 `X-Visitor-Id`（缺失时服务端生成并在响应头返回）作为缓存键；缓存键 `view:article:{id}:{visitor}` TTL 30 分钟，首次访问/超过 30 分钟再次访问才原子递增 `science_articles.view_count`；登录用户 upsert `science_article_browse_histories`，游客不写历史；返回相关文章推荐（同分类/已发布/排除自身，查询层计算）；关联 `science_articles`、`science_article_categories`、收藏表、浏览表、缓存。缓存占位防止并发重复计数；不新增访问事件表。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":5,"title":"寒武纪海洋霸主：三叶虫如何留下五亿年的石化印记","summary":"解析三叶虫背甲构造与保存机制","content":"在距今约5.2亿年前的寒武纪早期……","category":{"id":1,"name":"古生物演化"},"author":"周远航 副教授 · 古生物教研室","cover_url":"https://example.test/article-5.jpg","published_at":"2026-12-08T10:30:00+08:00","view_count":1429,"favorite_count":96,"is_favorite":false,"related_articles":[{"id":12,"title":"腊叶标本压制全流程：锁住银杏的金秋叶色"}]},"request_id":"req_071"}`。
- **失败：** `404` `{"code":40401,"message":"文章不存在或未发布","data":null,"request_id":"req_072"}`；`401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_072a"}`（携带无效、过期或已撤销 Token，不降级游客）。

#### U-ART-04 收藏科普文章

- **用途/端/认证与权限：** 当前用户收藏文章；小程序端；需登录；仅本人。
- **方法与 URL：** `POST /api/v1/articles/{id}/favorite`。
- **Path：** `id` bigint 必填；Query/Body 无。
- **校验：** 文章存在、已发布且未删除；重复收藏幂等成功。
- **业务/数据/事务：** 按 `(user_id, science_article_id)` 幂等 upsert `science_article_favorites`；唯一约束防并发重复；关联文章、收藏表；失效文章收藏数缓存。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"science_article_id":5,"is_favorite":true,"favorited_at":"2026-12-16T10:30:00+08:00"},"request_id":"req_073"}`。
- **失败：** `404` `{"code":40401,"message":"文章不存在或未发布","data":null,"request_id":"req_074"}`。

#### U-ART-05 取消收藏科普文章

- **用途/端/认证与权限：** 当前用户取消文章收藏；小程序端；需登录；仅本人。
- **方法与 URL：** `DELETE /api/v1/articles/{id}/favorite`。
- **Path：** `id` bigint 必填；Query/Body 无。
- **校验：** 只操作当前用户收藏记录；已取消时幂等成功。
- **业务/数据/事务：** 删除 `science_article_favorites` 对应行，不影响内容浏览量/最近浏览；关联文章、收藏表；使收藏数缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"science_article_id":5,"is_favorite":false},"request_id":"req_075"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_076"}`。

### 6.7 科普活动模块（6 个）

#### U-ACT-01 科普活动列表

- **用途/端/认证与权限：** 分页查询已发布活动，支持分类、关键词和派生状态筛选；小程序端；公开/可选登录；无权限。
- **方法与 URL：** `GET /api/v1/activities`。
- **Path/Body 无；Query：** `category` 可选（`specimen_making|lecture|campus_tour|other`）、`keyword` 可选（≤100）、`display_status` 可选（`not_started|registration_open|registration_closed|ongoing|ended`）、`page`、`page_size`。
- **校验：** 分类和状态白名单；分页合法；仅 `publish_status='published' AND deleted_at IS NULL`。可选 Token 按统一规则处理：未携带按游客；携带有效 Token 按登录用户上下文处理并允许返回适用个性化信息；无效、过期或已撤销返回 `40101`，不降级游客；账号禁用返回 `40102`。
- **业务/数据/事务：** 按报名开始/截止、活动开始/结束时间派生对外展示状态；实时统计已占用人数（`pending_review+approved+attended+no_show`）和剩余名额；返回标题、封面、分类、时间地点、报名截止、人数/容量、是否需要审核；关联 `activities`、`activity_registrations`。只读无事务；名额实时计算，不保存冗余计数器。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":1,"title":"冬季校园植物腊叶标本制作工作坊","category":"specimen_making","category_label":"标本制作","cover_url":"https://example.test/activity-1.jpg","start_at":"2026-12-20T14:00:00+08:00","end_at":"2026-12-20T16:30:00+08:00","location":"生科楼东翼102室","registration_start_at":"2026-12-10T09:00:00+08:00","registration_end_at":"2026-12-19T18:00:00+08:00","capacity":30,"occupied_count":22,"remaining_count":8,"requires_review":true,"display_status":"registration_open","display_status_label":"报名中"}],"pagination":{"page":1,"page_size":20,"total":6,"total_pages":1,"has_more":false}},"request_id":"req_077"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"category":["不支持的活动分类"]}},"request_id":"req_078"}`；`401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_078a"}`（携带无效、过期或已撤销 Token，不降级游客）。

#### U-ACT-02 科普活动详情

- **用途/端/认证与权限：** 查询已发布活动详情、名额概况及当前用户报名状态；小程序端；公开/可选登录；无权限。
- **方法与 URL：** `GET /api/v1/activities/{id}`。
- **Path：** `id` bigint 必填；Query/Body 无。
- **校验：** 活动存在、已发布且未删除，否则 `40401`；携带有效 Token 的登录用户仅返回自己的报名状态。可选 Token 按统一规则处理：未携带按游客，不返回个人报名状态；携带有效 Token 按登录用户返回自己的报名状态；无效、过期或已撤销返回 `40101`，不降级游客；账号禁用返回 `40102`。
- **业务/数据/事务：** 返回活动全部展示字段、派生状态、占用人数/剩余名额、当前登录用户在本活动的报名状态（唯一报名记录）；关联 `activities`、`activity_registrations`、`users`。只读；名额计算与报名事务窗口一致；不写浏览量字段（活动无浏览量字段）。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":1,"title":"冬季校园植物腊叶标本制作工作坊","category":"specimen_making","category_label":"标本制作","cover_url":"https://example.test/activity-1.jpg","intro":"工作坊介绍","notice":"参与须知","start_at":"2026-12-20T14:00:00+08:00","end_at":"2026-12-20T16:30:00+08:00","location":"生科楼东翼102室","registration_start_at":"2026-12-10T09:00:00+08:00","registration_end_at":"2026-12-19T18:00:00+08:00","capacity":30,"occupied_count":22,"remaining_count":8,"requires_review":true,"speaker":"张明德 教授","display_status":"registration_open","display_status_label":"报名中","my_registration":{"id":41,"status":"approved","status_label":"已通过"}},"request_id":"req_079"}`。
- **失败：** `404` `{"code":40401,"message":"活动不存在或未发布","data":null,"request_id":"req_080"}`；`401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_080a"}`（携带无效、过期或已撤销 Token，不降级游客）。

#### U-ACT-03 提交活动报名

- **用途/端/认证与权限：** 用户提交活动报名，提交即占名额；小程序端；需登录；仅本人。
- **方法与 URL：** `POST /api/v1/activities/{id}/register`。可选 `Idempotency-Key` Header。
- **Path/Query/Body：** Path：`id` bigint 必填；Query/Body 无。
- **校验：** 活动存在、已发布、未删除；当前时间在 `[registration_start_at, registration_end_at]` 且未到活动开始；同一用户与同一活动无报名记录；`occupied_count < capacity`。
- **业务/数据/事务：** 事务内锁定 `activities` 行，校验报名窗口和剩余名额，汇总 `pending_review/approved/attended/no_show` 占用数；检查 `activity_registrations(activity_id,user_id)` 唯一；若 `requires_review=TRUE` 写 `pending_review`，否则写 `approved` 并写 `registered_at=now()`。关联 `activities`、`activity_registrations`、`users`。名额并发由活动行锁 + 唯一约束保证；支持幂等键；拒绝/取消才释放名额。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":41,"activity_id":1,"status":"pending_review","status_label":"待审核","registered_at":"2026-12-16T10:40:00+08:00","occupied_count":23,"remaining_count":7},"request_id":"req_081"}`。
- **失败：** `409` `{"code":40904,"message":"活动名额已满","data":null,"request_id":"req_082"}`；重复报名 `40905`；非报名窗口 `42204`；并发重复 `40905/40902`。

#### U-ACT-04 我的活动报名列表

- **用途/端/认证与权限：** 分页查询本人活动报名及状态；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/user/activity-registrations`。
- **Path 无；Query：** `status` 可选（六种报名状态，可逗号分隔）、`page`、`page_size`、`sort_order` 可选（`asc|desc`，按报名时间）。
- **校验：** 状态白名单；仅当前用户。
- **业务/数据/事务：** 返回报名编号/ID、活动标题/时间/地点、报名状态及标签、拒绝/取消原因、到场结果；关联 `activity_registrations`、`activities`；只读；不返回其他报名人信息。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":41,"activity":{"id":1,"title":"冬季校园植物腊叶标本制作工作坊","start_at":"2026-12-20T14:00:00+08:00","location":"生科楼东翼102室"},"status":"approved","status_label":"已通过","registered_at":"2026-12-14T09:12:00+08:00","cancel_reason":null,"attendance":null}],"pagination":{"page":1,"page_size":20,"total":3,"total_pages":1,"has_more":false}},"request_id":"req_083"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_084"}`。

#### U-ACT-05 我的活动报名详情与状态

- **用途/端/认证与权限：** 查询本人单条活动报名详情及当前状态；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/activity-registrations/{id}`。
- **Path：** `id` bigint 必填；Query/Body 无。
- **校验：** 报名记录存在且归属当前用户，否则 `40401/40302`。
- **业务/数据/事务：** 返回活动摘要、报名状态/标签、审核人公开姓名及审核时间/意见、取消方/原因/时间、到场登记结果/时间、创建/更新时间；关联 `activity_registrations`、`activities`、`admin_users`（仅公开字段）；只读无事务。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":41,"activity":{"id":1,"title":"冬季校园植物腊叶标本制作工作坊"},"status":"pending_review","status_label":"待审核","registered_at":"2026-12-16T10:40:00+08:00","review":{"reviewer_name":null,"reviewed_at":null,"review_note":null},"cancellation":null,"attendance":null},"request_id":"req_085"}`。
- **失败：** `403` `{"code":40302,"message":"无权查看该报名记录","data":null,"request_id":"req_086"}`。

#### U-ACT-06 取消活动报名

- **用途/端/认证与权限：** 用户在报名截止且活动开始前取消本人报名；小程序端；需登录；仅本人。
- **方法与 URL：** `POST /api/v1/activity-registrations/{id}/cancel`。
- **Path：** `id` bigint 必填；Query 无；Body：`cancel_reason` string 可选（≤500）。
- **校验：** 归属校验；状态为 `pending_review` 或 `approved`；当前时间须早于活动报名截止时间且早于活动开始时间；已拒绝/已完成/已参加/已爽约不允许用户取消。
- **业务/数据/事务：** 事务内先锁定对应 `activities` 行，再锁定报名记录，校验状态/窗口，更新 `status=cancelled`、`cancelled_by_type=user`、`cancelled_by_admin_id=NULL`、`cancelled_at`、`cancel_reason`；释放名额（统计不再计入）；关联 `activity_registrations`、`activities`；重复取消幂等返回当前状态；名额释放与状态变更同事务。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":41,"status":"cancelled","status_label":"已取消","cancelled_at":"2026-12-16T11:00:00+08:00","quota_released":true},"request_id":"req_087"}`。
- **失败：** `409` `{"code":40901,"message":"当前状态或时间不允许取消","data":null,"request_id":"req_088"}`。

### 6.8 公告模块（2 个）

#### U-ANN-01 公告列表

- **用途/端/认证与权限：** 分页查询已发布公告；小程序端；公开；无权限。
- **方法与 URL：** `GET /api/v1/announcements`。
- **Path/Body 无；Query：** `category` 可选（五种公告分类）、`page`、`page_size`。
- **校验：** 分类枚举；仅返回 `status='published' AND deleted_at IS NULL`。
- **业务/数据/事务：** 置顶优先，按 `published_at DESC` 排序；返回标题、分类、发布机构、置顶、发布时间、浏览量、正文摘要；关联 `announcements`；只读可缓存 60 秒，发布/撤回/删除后失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":3,"title":"关于期末周标本库盘点临时闭馆的通知","category":"closure_notice","category_label":"闭馆通知","publisher":"青麓大学自然标本馆管理办公室","is_pinned":true,"published_at":"2026-12-14T09:00:00+08:00","view_count":864,"excerpt":"期末盘点期间暂停对外开放"}],"pagination":{"page":1,"page_size":20,"total":4,"total_pages":1,"has_more":false}},"request_id":"req_089"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"category":["公告分类不合法"]}},"request_id":"req_090"}`。

#### U-ANN-02 公告详情与累计浏览量

- **用途/端/认证与权限：** 查询已发布公告详情并累计公告浏览量；小程序端；公开；无权限。
- **方法与 URL：** `GET /api/v1/announcements/{id}`。
- **Path：** `id` bigint 必填；Query/Body 无。
- **校验：** 公告存在、已发布且未删除，否则 `40401`。
- **业务/数据/事务：** 原子递增 `announcements.view_count` 后返回公告全文、分类、发布机构、置顶、发布时间、浏览量；关联 `announcements`；无个人浏览记录；公告详情不在 30 分钟访客去重规则范围内，每次成功访问按正式公告接口累计；更新缓存失效。数据库单行原子更新，无需事务跨表。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":3,"title":"关于期末周标本库盘点临时闭馆的通知","category":"closure_notice","category_label":"闭馆通知","publisher":"青麓大学自然标本馆管理办公室","is_pinned":true,"published_at":"2026-12-14T09:00:00+08:00","content":"各位老师、同学：……","view_count":865},"request_id":"req_091"}`。
- **失败：** `404` `{"code":40401,"message":"公告不存在或已撤回","data":null,"request_id":"req_092"}`。

### 6.9 通知模块（5 个）

#### U-NOT-01 我的通知列表

- **用途/端/认证与权限：** 分页查询当前用户站内通知；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/notifications`。
- **Path 无；Query：** `read_status` 可选（`unread|read|all`，默认 `all`）、`notification_type` 可选（11 种编码）、`page`、`page_size`。
- **校验：** 状态/类型白名单；仅当前 `user_id`。
- **业务/数据/事务：** 按 `created_at DESC` 返回标题、内容摘要、通知类型及中文标签、关联业务类型/业务 ID、`read_at`、是否未读；关联 `notifications`；只读；不返回其他用户通知。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":101,"notification_type":"borrowing_approved","notification_type_label":"借用审核通过","title":"借用审批通过","content":"您的借用申请已转为待借出","business_type":"specimen_borrowing","business_id":31,"read_at":null,"is_read":false,"created_at":"2026-12-16T09:50:00+08:00"}],"unread_count":2,"pagination":{"page":1,"page_size":20,"total":6,"total_pages":1,"has_more":false}},"request_id":"req_093"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_094"}`。

#### U-NOT-02 通知详情

- **用途/端/认证与权限：** 查询本人单条通知完整内容及业务关联；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/notifications/{id}`。
- **Path：** `id` bigint 必填；Query/Body 无。
- **校验：** 通知存在且归属本人；读取详情不自动修改已读状态。
- **业务/数据/事务：** 返回通知内容、类型、业务类型/ID、关联业务是否存在/可访问、`read_at/created_at`；关联 `notifications` 与对应业务表的存在性检查；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":101,"notification_type":"borrowing_approved","notification_type_label":"借用审核通过","title":"借用审批通过","content":"您的借用申请已转为待借出，请按预约时间至标本室办理。","business_type":"specimen_borrowing","business_id":31,"target_exists":true,"read_at":null,"created_at":"2026-12-16T09:50:00+08:00"},"request_id":"req_095"}`。
- **失败：** `403` `{"code":40302,"message":"无权查看该通知","data":null,"request_id":"req_096"}`。

#### U-NOT-03 标记单条通知已读

- **用途/端/认证与权限：** 将本人单条通知标记为已读；小程序端；需登录；仅本人。
- **方法与 URL：** `POST /api/v1/notifications/{id}/read`。
- **Path：** `id` bigint 必填；Query/Body 无。
- **校验：** 通知归属本人。
- **业务/数据/事务：** 若 `read_at IS NULL` 则更新为当前时间；已读记录再次调用不覆盖原已读时间并返回成功（幂等）；关联 `notifications`；单行更新，未读数缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":101,"read_at":"2026-12-16T11:10:00+08:00","is_read":true},"request_id":"req_097"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_098"}`。

#### U-NOT-04 全部标记已读

- **用途/端/认证与权限：** 将本人全部未读通知标记为已读；小程序端；需登录；仅本人。
- **方法与 URL：** `POST /api/v1/notifications/read-all`。
- **Path/Query/Body：** 均为无。
- **校验：** 当前登录用户。
- **业务/数据/事务：** 更新本人 `read_at IS NULL` 的记录为当前时间，返回本次更新条数；只影响当前用户；关联 `notifications`；单条批量更新，未读数缓存清零；重复调用返回 `updated_count=0`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"updated_count":2,"unread_count":0},"request_id":"req_099"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_100"}`。

#### U-NOT-05 未读通知数量

- **用途/端/认证与权限：** 返回当前用户未读通知数；小程序端；需登录；仅本人。
- **方法与 URL：** `GET /api/v1/notifications/unread-count`。
- **Path/Query/Body：** 均为无。
- **校验：** 仅校验登录。
- **业务/数据/事务：** 统计当前用户 `read_at IS NULL` 的通知数；关联 `notifications`；只读，可使用短缓存 30 秒并在已读操作时失效；不返回消息正文。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"unread_count":2},"request_id":"req_101"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_102"}`。

## 七、Web 管理后台 API

> 所有后台接口均使用 `admin` Token 并校验权限码；除登录外均需认证。列表接口默认支持 `page`、`page_size`，不再重复说明。所有写操作均写入 `operation_logs`。

### 7.1 管理员认证与个人账号（4 个）

#### A-AUTH-01 管理员登录

- **用途/端/认证与权限：** 管理员账号密码登录；Web 后台；公开；无权限。
- **方法与 URL：** `POST /api/v1/admin/auth/login`。
- **Path/Query/Body：** Path/Query 无；Body：`username` string 必填（1～64）、`password` string 必填（8～100）。
- **校验：** 字段格式；按账号/IP 限流；账号不存在、密码错误、账号已禁用三种情况必须统一返回 HTTP `401`、业务码 `40103`、对外消息“账号或密码错误”，不得通过错误码或消息暴露账号是否存在或被禁用。
- **业务/数据/事务：** 校验 `admin_users.password_hash` 与状态；只有账号存在、密码正确且 `status='active'` 才更新 `last_login_at` 并创建 Sanctum `admin` Token；登录成功/失败写 `operation_logs`（失败时 `admin_user_id` 可空、账号快照必存），内部日志可记录真实失败原因但不返回客户端；关联 `admin_users`、`personal_access_tokens`、`operation_logs`。事务记录登录日志；限流缓存按账号/IP。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"token":"2|xxxxxxxx","token_type":"Bearer","expires_at":"2026-12-23T09:00:00+08:00","admin":{"id":1,"name":"陈馆长","username":"A1001","must_change_password":false},"roles":[{"id":1,"code":"super_admin","name":"超级管理员"}],"permissions":["dashboard.view","admin_user.view"]},"request_id":"req_103"}`。
- **失败：** 账号不存在/密码错误/账号已禁用统一为 `401` `{"code":40103,"message":"账号或密码错误","data":null,"request_id":"req_104"}`；请求频繁为 `42901`。

#### A-AUTH-02 管理员退出登录

- **用途/端/认证与权限：** 撤销当前后台 Token 并记录退出日志；Web 后台；需 `admin` Token；当前管理员。
- **方法与 URL：** `POST /api/v1/admin/auth/logout`。
- **Path/Query/Body：** 均为无。
- **校验：** 当前 Token 有效。
- **业务/数据/事务：** 事务内删除当前 `personal_access_tokens` 行并写 `operation_logs` 退出事件（`event_type=logout`）；关联 `personal_access_tokens`、`operation_logs`；无需幂等键。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"logged_out":true},"request_id":"req_105"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_106"}`。

#### A-AUTH-03 获取当前管理员信息

- **用途/端/认证与权限：** 返回当前后台管理员资料、角色和权限码；Web 后台；需 `admin` Token；当前管理员。
- **方法与 URL：** `GET /api/v1/admin/auth/me`。
- **Path/Query/Body：** 均为无。
- **校验：** 当前账号未禁用。
- **业务/数据/事务：** 读取 `admin_users`、`admin_user_roles`、`roles`、`role_permission`、`permissions`；返回资料、角色、权限码和 `must_change_password`；只读可短缓存并在权限/状态变更时失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":1,"username":"A1001","name":"陈馆长","phone":"138****0001","status":"active","must_change_password":false,"roles":[{"code":"super_admin","name":"超级管理员"}],"permissions":["dashboard.view","admin_user.view"]},"request_id":"req_107"}`。
- **失败：** `401` `{"code":40101,"message":"登录状态无效","data":null,"request_id":"req_108"}`。

#### A-AUTH-04 修改当前管理员密码

- **用途/端/认证与权限：** 管理员修改本人登录密码；Web 后台；需 `admin` Token；当前管理员。
- **方法与 URL：** `PUT /api/v1/admin/auth/password`。
- **Path/Query 无；Body：** 完整替换当前管理员密码凭据，三个字段均必填：`current_password` string 必填、`new_password` string 必填（8～20 位字母与数字组合）、`new_password_confirmation` string 必填且与新密码一致。
- **校验：** 原密码校验；新密码复杂度与一致性；新密码不得与原密码相同。
- **业务/数据/事务：** 哈希写入 `admin_users.password_hash`，置 `must_change_password=false`，撤销其他 Token（保留当前 Token），写操作日志（不记录密码）；关联 `admin_users`、`personal_access_tokens`、`operation_logs`。事务提交；重复修改按新原密码校验。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"password_changed":true,"other_tokens_revoked":2},"request_id":"req_109"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"current_password":["原密码错误"]}},"request_id":"req_110"}`。

### 7.2 管理员、角色与权限（11 个，不提供角色新增/删除）

#### A-RBAC-01 管理员列表

- **用途/端/认证权限：** 分页查询后台管理员；Web 后台；需 `admin_user.view`。
- **方法与 URL：** `GET /api/v1/admin/admin-users`。
- **参数/校验：** Query：`keyword` 可选（姓名/账号）、`status` 可选（`active|disabled`）、`role_id` 可选、`page`、`page_size`；校验状态与分页。
- **业务/数据/并发：** 查询 `admin_users`、`admin_user_roles`、`roles`，返回角色、最近登录、状态，不返回密码哈希；只读无事务。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":1,"username":"A1001","name":"陈馆长","phone":"138****0001","roles":[{"id":1,"name":"超级管理员"}],"status":"active","last_login_at":"2026-12-16T08:40:00+08:00"}],"pagination":{"page":1,"page_size":20,"total":8,"total_pages":1,"has_more":false}},"request_id":"req_111"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看管理员列表","data":null,"request_id":"req_112"}`。

#### A-RBAC-02 管理员详情

- **用途/端/认证权限：** 查询单个管理员详情；Web 后台；需 `admin_user.view`。
- **方法与 URL：** `GET /api/v1/admin/admin-users/{id}`。
- **参数/校验：** Path：`id` bigint；无 Query/Body；管理员不存在 `40401`。
- **业务/数据/并发：** 返回资料、角色、状态、`must_change_password`、最近登录；关联 `admin_users`、`admin_user_roles`、`roles`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":2,"username":"A1002","name":"张明德","phone":"139****2014","status":"active","must_change_password":false,"roles":[{"id":2,"code":"specimen_admin","name":"标本管理员"}],"last_login_at":"2026-12-16T09:15:00+08:00"},"request_id":"req_113"}`。
- **失败：** `404` `{"code":40401,"message":"管理员不存在","data":null,"request_id":"req_114"}`。

#### A-RBAC-03 创建管理员

- **用途/端/认证权限：** 超级管理员创建后台账号并分配固定角色；Web 后台；仅实际拥有 `super_admin` 角色的有效管理员可访问（`admin_user.create` 为超级管理员专属标记，不可通过权限配置授予其他角色）。
- **方法与 URL：** `POST /api/v1/admin/admin-users`。
- **参数/校验：** Body：`username` string 必填（≤64，唯一）、`name` string 必填（≤50）、`password` string 必填（8～20 位字母与数字）、`phone` string 可选（≤20）、`role_ids` integer[] 必填（至少 1 个、去重、必须是五类固定角色 ID）。无 Path/Query。
- **业务/数据/并发：** 先验证当前 Token 对应管理员状态有效且通过 `admin_user_roles/roles.code` 实际拥有 `super_admin` 角色，不能仅以权限码判断；事务内创建 `admin_users`（`status=active`、`must_change_password=TRUE`），写入固定五类角色之一的 `admin_user_roles`，写 `operation_logs`；若包含 `super_admin` 角色，必须先取得 `super_admin` 角色行保护锁并按第二阶段统一锁顺序校验至少一名有效超级管理员；关联 `admin_users`、`admin_user_roles`、`roles`、`operation_logs`。唯一用户名防重复；不返回密码；普通角色调用返回 `40303`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":9,"username":"A1009","name":"新管理员","status":"active","must_change_password":true,"role_ids":[4]},"request_id":"req_115"}`。
- **失败：** `409` `{"code":40901,"message":"用户名已存在","data":null,"request_id":"req_116"}`；角色不存在 `42201`。

#### A-RBAC-04 修改管理员资料

- **用途/端/认证权限：** 修改管理员姓名、账号、电话；Web 后台；需 `admin_user.update`。
- **方法与 URL：** `PATCH /api/v1/admin/admin-users/{id}`。
- **参数/校验：** Path：`id`；Body：`username` 可选（唯一）、`name` 可选、`phone` 可选；至少一项；未提交字段保持原值；不接收密码/状态/角色。
- **业务/数据/并发：** 更新 `admin_users` 白名单字段并写日志；用户名唯一冲突 `40901`；关联 `admin_users`、`operation_logs`；普通事务。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":2,"username":"A1002","name":"张明德","phone":"139****2014"},"request_id":"req_117"}`。
- **失败：** `404` `{"code":40401,"message":"管理员不存在","data":null,"request_id":"req_118"}`。

#### A-RBAC-05 启用或停用管理员

- **用途/端/认证权限：** 修改管理员状态；Web 后台；需 `admin_user.status`。
- **方法与 URL：** `PATCH /api/v1/admin/admin-users/{id}/status`。
- **参数/校验：** Path：`id`；Body：`status` 必填（`active|disabled`）；仅更新该状态字段，其他管理员资料字段和角色关系保持原值。
- **业务/数据/并发：** 事务内先锁 `super_admin` 角色行，再按 id 锁相关管理员，检查调整后仍至少有一名有效超级管理员；不得停用最后一名，否则 `40909`；更新状态、禁用时撤销其 Token、写日志；关联 `admin_users`、`admin_user_roles`、`roles`、`personal_access_tokens`、`operation_logs`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":2,"status":"disabled","tokens_revoked":1},"request_id":"req_119"}`。
- **失败：** `409` `{"code":40909,"message":"必须至少保留一名有效超级管理员","data":null,"request_id":"req_120"}`。

#### A-RBAC-06 重置管理员密码

- **用途/端/认证权限：** 为指定管理员设定初始密码并要求首次改密；Web 后台；需 `admin_user.reset_password`。
- **方法与 URL：** `POST /api/v1/admin/admin-users/{id}/reset-password`。
- **参数/校验：** Path：`id`；Body：`initial_password` string 必填（8～20 位字母与数字）。
- **业务/数据/并发：** 哈希写入 `admin_users.password_hash`，`must_change_password=TRUE`，撤销该账号全部 Token，写日志（严禁记录密码）；关联 `admin_users`、`personal_access_tokens`、`operation_logs`；事务提交。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":2,"must_change_password":true,"tokens_revoked":1},"request_id":"req_121"}`。
- **失败：** `403` `{"code":40303,"message":"无权重置该账号密码","data":null,"request_id":"req_122"}`。

#### A-RBAC-07 分配管理员角色

- **用途/端/认证权限：** 替换指定管理员的固定角色集合；Web 后台；需 `admin_user.assign_role`。
- **方法与 URL：** `PUT /api/v1/admin/admin-users/{id}/roles`。
- **参数/校验：** Path：`id`；Body 完整替换指定管理员的角色集合：`role_ids` integer[] 必填（非空、去重、固定五角色）；不能移除最后一名有效超级管理员的 `super_admin`。
- **业务/数据/并发：** 事务内锁 `super_admin` 角色行（保护锁）、按 id 锁管理员及涉及角色，校验调整后至少一名有效超级管理员；整体替换 `admin_user_roles` 并写日志；关联 `admin_users`、`admin_user_roles`、`roles`、`operation_logs`。变更后失效权限缓存。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"admin_user_id":2,"role_ids":[2],"roles":[{"id":2,"code":"specimen_admin","name":"标本管理员"}]},"request_id":"req_123"}`。
- **失败：** `409` `{"code":40909,"message":"该调整会使系统失去有效超级管理员","data":null,"request_id":"req_124"}`。

#### A-RBAC-08 固定角色列表

- **用途/端/认证权限：** 查询五类内置角色；Web 后台；需 `role.view`。
- **方法与 URL：** `GET /api/v1/admin/roles`。
- **参数/校验：** 无 Path/Query/Body。
- **业务/数据/并发：** 返回五类内置角色、说明、成员数、权限数量；关联 `roles`、`admin_user_roles`、`role_permission`；只读；不可新增/删除角色。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":1,"code":"super_admin","name":"超级管理员","description":"全模块与系统配置最高权限","member_count":1,"permission_count":42},{"id":2,"code":"specimen_admin","name":"标本管理员","description":"标本建档、分类与库存盘点","member_count":2,"permission_count":18}]},"request_id":"req_125"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看角色","data":null,"request_id":"req_126"}`。

#### A-RBAC-09 角色详情

- **用途/端/认证权限：** 查询角色及权限集合；Web 后台；需 `role.view`。
- **方法与 URL：** `GET /api/v1/admin/roles/{id}`。
- **参数/校验：** Path：`id` 必须为五类内置角色之一，否则 `40401`。
- **业务/数据/并发：** 返回角色、成员数、权限项列表（`id/code/name/module/permission_type`）；关联 `roles`、`role_permission`、`permissions`；只读；`super_admin` 返回全部权限并标记只读核心。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":2,"code":"specimen_admin","name":"标本管理员","is_protected_core":false,"permissions":[{"id":10,"code":"specimen.view","name":"查看标本"}]},"request_id":"req_127"}`。
- **失败：** `404` `{"code":40401,"message":"角色不存在","data":null,"request_id":"req_128"}`。

#### A-RBAC-10 调整角色权限

- **用途/端/认证权限：** 批量替换某内置角色权限；Web 后台；仅实际拥有 `super_admin` 角色的有效管理员可访问（不得只依赖 `role.update_permission` 权限码，其他角色即使被授予该权限码也返回 `40303`）。
- **方法与 URL：** `PUT /api/v1/admin/roles/{id}/permissions`。
- **参数/校验：** Path：`id` 必须是除 `super_admin` 外的四类固定角色之一；若 `id` 指向 `super_admin` 或非法角色返回 `40303/40401`；Body 完整替换目标角色的权限集合：`permission_ids` integer[] 必填（去重、均存在）。
- **业务/数据/并发：** 先验证当前管理员实际拥有 `super_admin` 角色；事务内先锁 `super_admin` 角色行，再按 id 锁目标角色、权限及关联记录；确认不修改 `super_admin` 的只读全选权限矩阵，并且系统至少一名有效超级管理员；整体替换目标角色的 `role_permission`，写操作日志；关联 `roles`、`permissions`、`role_permission`、`admin_user_roles`、`operation_logs`；失败整体回滚，权限缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"role_id":2,"permission_count":18,"updated":true},"request_id":"req_129"}`。
- **失败：** `403` `{"code":40303,"message":"超级管理员角色权限矩阵为只读，不可调整","data":null,"request_id":"req_130"}`；冲突 `40909`。

#### A-RBAC-11 权限项列表

- **用途/端/认证权限：** 查询系统全部权限项；Web 后台；需 `permission.view`。
- **方法与 URL：** `GET /api/v1/admin/permissions`。
- **参数/校验：** Query：`module` 可选、`permission_type` 可选（`menu|action`）。
- **业务/数据/并发：** 按 `module`、`sort_order`、`id` 返回权限项；关联 `permissions`；只读；不提供权限项新增/删除接口。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":10,"code":"specimen.view","name":"查看标本","module":"specimen","permission_type":"action","sort_order":10}]},"request_id":"req_131"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看权限项","data":null,"request_id":"req_132"}`。

### 7.3 用户管理（4 个）

#### A-USR-01 小程序用户列表

- **用途/端/认证权限：** 分页查询小程序用户；Web 后台；需 `user.view`。
- **方法与 URL：** `GET /api/v1/admin/users`。
- **参数/校验：** Query：`keyword`（姓名/手机号/学号工号）、`status`（`active|disabled`）、`identity_type`、`page`、`page_size`。
- **业务/数据/并发：** 返回昵称、姓名、身份编码及中文映射、学院、手机掩码、学号工号、状态、注册时间；关联 `users`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":12,"real_name":"林知夏","identity_type":"student","identity_type_label":"学生","college":"生命科学学院","phone":"138****6210","student_staff_no":"20230418","status":"active","created_at":"2025-09-12T09:00:00+08:00"}],"pagination":{"page":1,"page_size":20,"total":1842,"total_pages":93,"has_more":true}},"request_id":"req_133"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看用户","data":null,"request_id":"req_134"}`。

#### A-USR-02 用户详情

- **用途/端/认证权限：** 查询单个用户档案和业务汇总；Web 后台；需 `user.view`。
- **方法与 URL：** `GET /api/v1/admin/users/{id}`。
- **参数/校验：** Path：`id` bigint；其余无；不存在 `40401`。
- **业务/数据/并发：** 返回完整资料、统计（收藏、浏览、预约、借用、活动、通知）和最近记录摘要；关联 `users` 及相关业务表；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":12,"nickname":"知夏在看标本","real_name":"林知夏","identity_type":"student","identity_type_label":"学生","phone":"138****6210","student_staff_no":"20230418","college":"生命科学学院","status":"active","registered_at":"2025-09-12T09:00:00+08:00","stats":{"reservation_count":3,"no_show_count":0,"borrowing_count":2,"registration_count":4}},"request_id":"req_135"}`。
- **失败：** `404` `{"code":40401,"message":"用户不存在","data":null,"request_id":"req_136"}`。

#### A-USR-03 启用或禁用小程序用户

- **用途/端/认证权限：** 修改用户账号状态；Web 后台；需 `user.status`。
- **方法与 URL：** `PATCH /api/v1/admin/users/{id}/status`。
- **参数/校验：** Path：`id`；Body：`status` 必填（`active|disabled`）；仅更新 `users.status`，其他用户资料字段保持原值。
- **业务/数据/并发：** 更新 `users.status`，禁用时撤销该用户全部 Token；不删除预约、借用、报名历史；写操作日志；关联 `users`、`personal_access_tokens`、`operation_logs`；事务提交。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":12,"status":"disabled","tokens_revoked":1},"request_id":"req_137"}`。
- **失败：** `404` `{"code":40401,"message":"用户不存在","data":null,"request_id":"req_138"}`。

#### A-USR-04 查询用户业务档案

- **用途/端/认证权限：** 按类型分页查询指定用户的预约、借用或活动报名记录；Web 后台；需 `user.view`。
- **方法与 URL：** `GET /api/v1/admin/users/{id}/records`。
- **参数/校验：** Path：`id`；Query：`type` 必填（`reservation|borrowing|activity_registration`）、`status` 可选、`page`、`page_size`。
- **业务/数据/并发：** 按 type 查询 `visit_reservations`、`specimen_borrowings` 或 `activity_registrations`，返回对应编号、摘要、状态、关键时间；关联 `users` 及所选业务表；只读；状态筛选必须在对应枚举内。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"type":"reservation","items":[{"id":21,"reservation_no":"RES-20261216-12","visit_date":"2026-12-18","slot_name":"上午场","party_size":3,"status":"pending_review"}],"pagination":{"page":1,"page_size":20,"total":3,"total_pages":1,"has_more":false}},"request_id":"req_139"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"type":["不支持的档案类型"]}},"request_id":"req_140"}`。

### 7.4 标本分类管理（5 个）

#### A-SCAT-01 标本分类列表

- **用途/端/认证权限：** 查询全部分类及标本数量；Web 后台；需 `specimen_category.view`。
- **方法与 URL：** `GET /api/v1/admin/specimen-categories`。
- **参数/校验：** Query：`keyword`、`is_enabled`（0/1）、`page`、`page_size`。
- **业务/数据/并发：** 按 `sort_order` 返回分类编码、封面、描述、启用状态、关联标本数；关联 `specimen_categories`、`specimens`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":1,"name":"植物标本","code":"CAT-PLT","image_url":"https://example.test/cat.jpg","description":"腊叶、浸制标本","sort_order":1,"is_enabled":true,"specimen_count":920}],"pagination":{"page":1,"page_size":20,"total":6,"total_pages":1,"has_more":false}},"request_id":"req_141"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看分类","data":null,"request_id":"req_142"}`。

#### A-SCAT-02 标本分类详情

- **用途/端/认证权限：** 查询单个分类；Web 后台；需 `specimen_category.view`。
- **方法与 URL：** `GET /api/v1/admin/specimen-categories/{id}`。
- **参数/校验：** Path：`id`；不存在 `40401`。
- **业务/数据/并发：** 返回分类全部字段及标本数量；关联 `specimen_categories`、`specimens`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":1,"name":"植物标本","code":"CAT-PLT","image_path":"categories/cat-plt.jpg","description":"腊叶、浸制标本","sort_order":1,"is_enabled":true,"specimen_count":920},"request_id":"req_143"}`。
- **失败：** `404` `{"code":40401,"message":"分类不存在","data":null,"request_id":"req_144"}`。

#### A-SCAT-03 新增标本分类

- **用途/端/认证权限：** 创建标本分类；Web 后台；需 `specimen_category.create`。
- **方法与 URL：** `POST /api/v1/admin/specimen-categories`。
- **参数/校验：** Body：`name` 必填（≤100）、`code` 必填（≤32，唯一）、`image_path` 可选（≤500）、`description` 可选、`sort_order` 可选（≥0）、`is_enabled` 可选（默认 true）。
- **业务/数据/并发：** 写入 `specimen_categories` 并写操作日志；编码唯一约束防重复；关联分类表、`operation_logs`；事务提交；图片路径须来自媒体上传接口。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":7,"name":"其他标本","code":"CAT-OTH","sort_order":7,"is_enabled":true},"request_id":"req_145"}`。
- **失败：** `409` `{"code":40901,"message":"分类编码已存在","data":null,"request_id":"req_146"}`。

#### A-SCAT-04 修改标本分类及启停

- **用途/端/认证权限：** 修改分类名称、编码、图片、描述、排序或启用状态；Web 后台；需 `specimen_category.update`。
- **方法与 URL：** `PATCH /api/v1/admin/specimen-categories/{id}`。
- **参数/校验：** Path：`id`；Body：`name`、`code`、`image_path`、`description`、`sort_order`、`is_enabled` 可选，至少一项；未提交字段保持原值；`code` 唯一；`image_path` 来自媒体上传。
- **业务/数据/并发：** 按白名单更新 `specimen_categories` 并写日志；禁用后拒绝新增该分类标本；唯一冲突 `40901`；关联 `specimen_categories`、`operation_logs`；事务提交，使分类缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":1,"name":"植物标本","code":"CAT-PLT","sort_order":1,"is_enabled":false},"request_id":"req_147"}`。
- **失败：** `404` `{"code":40401,"message":"分类不存在","data":null,"request_id":"req_148"}`。

#### A-SCAT-05 删除标本分类

- **用途/端/认证权限：** 仅删除无标本引用的分类；Web 后台；需 `specimen_category.delete`。
- **方法与 URL：** `DELETE /api/v1/admin/specimen-categories/{id}`。
- **参数/校验：** Path：`id`；若存在任何 `specimens` 引用（含软删除记录仍受外键保护）则拒绝。
- **业务/数据/并发：** 事务检查引用后物理删除 `specimen_categories`；存在引用返回 `40901`；写日志；关联分类、标本、日志表；外键 `RESTRICT` 兜底。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":7,"deleted":true},"request_id":"req_149"}`。
- **失败：** `409` `{"code":40901,"message":"该分类下仍有关联标本，只能禁用","data":null,"request_id":"req_150"}`。

### 7.5 标本信息与图片管理（9 个）

#### A-SP-01 后台标本列表

- **用途/端/认证权限：** 分页查询标本及状态统计；Web 后台；需 `specimen.view`。
- **方法与 URL：** `GET /api/v1/admin/specimens`。
- **参数/校验：** Query：`keyword`（名称/编号/学名）、`category_id`、`display_status`（`draft|published|offline`）、`allow_borrow`（0/1）、`page`、`page_size`。
- **业务/数据/并发：** 返回编号、名称、学名、分类、库位、总库存、可借、状态、封面；另返回各状态数量汇总；关联 `specimens`、`specimen_categories`、`specimen_images`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"summary":{"total":2480,"published":2316,"draft":124,"offline":40},"items":[{"id":8,"specimen_code":"SP-PLT-0108","name":"银杏腊叶标本","scientific_name":"Ginkgo biloba L.","category_id":1,"storage_location":"A区-植物柜04","total_quantity":6,"available_quantity":3,"display_status":"published","cover_url":"https://example.test/cover.jpg"}],"pagination":{"page":1,"page_size":20,"total":2480,"total_pages":124,"has_more":true}},"request_id":"req_151"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看标本","data":null,"request_id":"req_152"}`。

#### A-SP-02 后台标本详情

- **用途/端/认证权限：** 查询标本完整档案和图片；Web 后台；需 `specimen.view`。
- **方法与 URL：** `GET /api/v1/admin/specimens/{id}`。
- **参数/校验：** Path：`id`；不存在或已软删除 `40401`。
- **业务/数据/并发：** 返回档案字段、展示状态、可借数量、允许借用、四库存计数（只读）、图片列表；关联 `specimens`、`specimen_categories`、`specimen_images`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":8,"specimen_code":"SP-PLT-0108","category_id":1,"name":"银杏腊叶标本","scientific_name":"Ginkgo biloba L.","collection_location":"青麓大学东区植物园","collection_date":"2025-10-18","collector":"张明德 教授","specimen_source":"校园野外采集","morphology":"叶片呈扇形","science_value":"中生代孑遗植物","popular_intro":"校园银杏代表标本","preservation_method":"台纸压制","storage_location":"A区-植物柜04","total_quantity":6,"available_quantity":3,"borrowed_quantity":2,"abnormal_pending_quantity":1,"allow_borrow":true,"display_status":"published","images":[{"id":1,"image_url":"https://example.test/i1.jpg","sort_order":1,"is_cover":true}]},"request_id":"req_153"}`。
- **失败：** `404` `{"code":40401,"message":"标本不存在","data":null,"request_id":"req_154"}`。

#### A-SP-03 新增标本

- **用途/端/认证权限：** 创建标本档案和可选初始入库；Web 后台；需 `specimen.create`。
- **方法与 URL：** `POST /api/v1/admin/specimens`。
- **参数/校验：** Body：`category_id`、`specimen_code`、`name` 必填；`scientific_name/aliases/collection_location/collection_date/collector/specimen_source/morphology/science_value/popular_intro/preservation_method/storage_location` 可选；`allow_borrow` 可选默认 false；`display_status` 可选默认 draft；`initial_quantity` integer 可选默认 0（≥0）。
- **业务/数据/并发：** 校验分类存在且启用；初始库存全部为正常可借库存（`total=available=initial_quantity`，借出和异常待处理为 0）；若 `initial_quantity>0`，同事务写入 `operation_no` 相同、`change_type=inbound` 的 `total/available` 两条库存流水；创建标本并写日志；关联 `specimens`、`specimen_categories`、`specimen_inventory_logs`、`operation_logs`；唯一编号防重复，事务失败全部回滚。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":101,"specimen_code":"SP-2026-0101","name":"新标本","total_quantity":4,"available_quantity":4,"borrowed_quantity":0,"abnormal_pending_quantity":0,"display_status":"draft","inventory_operation_no":"OP-INBOUND-20261216-01"},"request_id":"req_155"}`。
- **失败：** `409` `{"code":40901,"message":"标本编号已存在","data":null,"request_id":"req_156"}`；分类禁用 `40901`。

#### A-SP-04 修改标本档案

- **用途/端/认证权限：** 修改标本非库存档案字段（含分类调整）；Web 后台；需 `specimen.update`。
- **方法与 URL：** `PATCH /api/v1/admin/specimens/{id}`。
- **参数/校验：** Path：`id`；Body：`category_id`、`name`、`scientific_name`、`aliases`、`collection_location`、`collection_date`、`collector`、`specimen_source`、`morphology`、`science_value`、`popular_intro`、`preservation_method`、`storage_location`、`allow_borrow` 可选，至少一项；未提交字段保持原值；`category_id` 新分类须启用；编号不可在本接口修改；不允许提交四个库存计数和 `display_status`（分别由 7.6 库存接口和 `A-SP-05` 负责）。
- **业务/数据/并发：** 按白名单更新 `specimens` 档案字段并写日志；库存四计数与 `display_status` 不可在此接口变更；关联 `specimens`、`specimen_categories`、`operation_logs`；事务提交，失效缓存。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":8,"name":"银杏腊叶标本","category_id":1,"storage_location":"A区-植物柜04","updated":true},"request_id":"req_157"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"available_quantity":["库存字段请使用库存接口调整"]}},"request_id":"req_158"}`。

#### A-SP-05 标本上下架与展示状态

- **用途/端/认证权限：** 修改标本展示状态；Web 后台；需 `specimen.status`。
- **方法与 URL：** `PATCH /api/v1/admin/specimens/{id}/status`。
- **参数/校验：** Path：`id`；Body：`display_status` 必填（`draft|published|offline`）；仅更新该状态字段，其他标本档案字段保持原值。
- **业务/数据/并发：** 发布时校验所属分类启用及必要信息有效；更新 `display_status` 并写日志；下架不删除历史；关联 `specimens`、`operation_logs`；事务提交，失效公共列表缓存。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":8,"display_status":"offline","display_status_label":"已下架"},"request_id":"req_159"}`。
- **失败：** `409` `{"code":40901,"message":"分类禁用时不允许发布标本","data":null,"request_id":"req_160"}`。

#### A-SP-06 删除或作废标本

- **用途/端/认证权限：** 软删除/作废标本，保留历史；Web 后台；需 `specimen.delete`。
- **方法与 URL：** `DELETE /api/v1/admin/specimens/{id}`。
- **参数/校验：** Path：`id`；若存在 `pending_lend/borrowed/partially_returned` 等未完结借用则拒绝；其余软删除。
- **业务/数据/并发：** 更新 `specimens.deleted_at`（由 SoftDeletes），不物理删除，不删除借用/收藏/流水/异常历史；写操作日志；关联 `specimens`、`operation_logs`；事务提交；幂等重复删除返回成功或 404（统一返回已删除状态）。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":8,"deleted":true,"history_preserved":true},"request_id":"req_161"}`。
- **失败：** `409` `{"code":40901,"message":"标本存在未完结借用，暂不能作废","data":null,"request_id":"req_162"}`。

#### A-SP-07 上传标本图片

- **用途/端/认证权限：** 为标本上传一张或多张图集图片；Web 后台；需 `specimen.image_manage`。
- **方法与 URL：** `POST /api/v1/admin/specimens/{id}/images`（`multipart/form-data`）。
- **参数/校验：** Path：`id`；Body：`images[]` file[] 必填（1～10 个/请求，JPEG/PNG/WebP，每个 ≤10 MB）。
- **业务/数据/并发：** 校验标本存在；逐个保存至存储并通过事务写 `specimen_images`（`image_path/original_name/mime_type/file_size_bytes/sort_order=末尾/is_cover=false`）；DB 失败清理已传文件；写日志；关联 `specimen_images`、`specimens`、`operation_logs`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"specimen_id":8,"images":[{"id":7,"image_url":"https://example.test/i7.jpg","sort_order":4,"is_cover":false}]},"request_id":"req_163"}`。
- **失败：** `422` `{"code":42203,"message":"图片格式或大小不合规","data":null,"request_id":"req_164"}`。

#### A-SP-08 调整标本图片排序与封面

- **用途/端/认证权限：** 批量保存标本图片顺序和封面设置；Web 后台；需 `specimen.image_manage`。
- **方法与 URL：** `PUT /api/v1/admin/specimens/{id}/images/order`。
- **参数/校验：** Path：`id`；Body 完整替换该标本全部图片的排序与封面集合：`images` array 必填，元素 `{id:int, sort_order:int>=0, is_cover:bool}`，须覆盖该标本全部图片，ID 不重复，最多一个 `is_cover=true`。
- **业务/数据/并发：** 事务锁定标本图片集合：先将全部 `is_cover=false`，再按提交更新排序与封面，避免部分唯一索引冲突；写日志；关联 `specimen_images`、`specimens`、`operation_logs`；并发编辑以事务内当前集合校验，冲突 `40901`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"specimen_id":8,"updated_count":4,"cover_image_id":1},"request_id":"req_165"}`。
- **失败：** `409` `{"code":40901,"message":"图片集合已变化，请刷新后重试","data":null,"request_id":"req_166"}`。

#### A-SP-09 删除标本图片

- **用途/端/认证权限：** 删除指定标本图片；Web 后台；需 `specimen.image_manage`。
- **方法与 URL：** `DELETE /api/v1/admin/specimens/{id}/images/{imageId}`。
- **参数/校验：** Path：`id`、`imageId`；图片必须属于该标本；不存在 `40401`。
- **业务/数据/并发：** 事务内删除 `specimen_images` 记录并写 `operation_logs`，提交后清理存储文件；允许暂时无封面，后续重新设置；关联 `specimen_images`、`specimens`、`operation_logs`；幂等重复删除返回成功。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"specimen_id":8,"image_id":7,"deleted":true},"request_id":"req_167"}`。
- **失败：** `404` `{"code":40401,"message":"图片不存在或不属于该标本","data":null,"request_id":"req_168"}`。

### 7.6 库存管理（9 个）

#### A-INV-01 标本库存列表

- **用途/端/认证权限：** 查询各标本当前库存四计数和库存概览；Web 后台；需 `inventory.view`。
- **方法与 URL：** `GET /api/v1/admin/inventory`。
- **参数/校验：** Query：`keyword`（编号/名称）、`category_id`、`page`、`page_size`。
- **业务/数据/并发：** 返回 `total_quantity/available_quantity/borrowed_quantity/abnormal_pending_quantity` 和顶部汇总；关联 `specimens`、`specimen_categories`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"summary":{"available":2441,"borrowed":36,"abnormal_pending":3},"items":[{"specimen_id":8,"specimen_code":"SP-PLT-0108","name":"银杏腊叶标本","total_quantity":6,"available_quantity":3,"borrowed_quantity":2,"abnormal_pending_quantity":1}],"pagination":{"page":1,"page_size":20,"total":2480,"total_pages":124,"has_more":true}},"request_id":"req_169"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看库存","data":null,"request_id":"req_170"}`。

#### A-INV-02 标本库存详情

- **用途/端/认证权限：** 查询单标本库存、异常待处理和最近流水摘要；Web 后台；需 `inventory.view`。
- **方法与 URL：** `GET /api/v1/admin/inventory/{specimenId}`。
- **参数/校验：** Path：`specimenId`；不存在 `40401`。
- **业务/数据/并发：** 返回四计数、恒等式校验状态、未结异常数量、最近流水（最近 10 条可带 `include_logs=1`）；关联 `specimens`、`specimen_inventory_anomalies`、`specimen_inventory_logs`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"specimen_id":8,"total_quantity":6,"available_quantity":3,"borrowed_quantity":2,"abnormal_pending_quantity":1,"invariant_ok":true,"pending_anomaly_count":1,"recent_logs":[{"operation_no":"OP-RET-20261214-01","balance_type":"available","quantity_delta":1,"before_quantity":2,"after_quantity":3}]},"request_id":"req_171"}`。
- **失败：** `404` `{"code":40401,"message":"标本不存在","data":null,"request_id":"req_172"}`。

#### A-INV-03 新增入库登记

- **用途/端/认证权限：** 增加标本正常入库数量并写入完整流水；Web 后台；需 `inventory.inbound`。
- **方法与 URL：** `POST /api/v1/admin/inventory/inbound`。支持 `Idempotency-Key` Header。
- **参数/校验：** Body：`specimen_id` bigint 必填、`quantity` integer 必填（>0）、`storage_location` string 可选（≤255，更新存放位置）、`reason` string 必填（≤1000）。
- **业务/数据/并发：** 事务锁定标本，按 `total + quantity`、`available + quantity` 更新计数；写入同一 `operation_no` 的两条 `inbound` 流水（`total +N`、`available +N`，`before/after` 准确）；校验四项恒等式；写操作日志；关联 `specimens`、`specimen_inventory_logs`、`operation_logs`。失败整体回滚；幂等键防重复入库。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"specimen_id":8,"operation_no":"OP-INBOUND-20261216-02","quantity":4,"total_quantity":10,"available_quantity":7,"borrowed_quantity":2,"abnormal_pending_quantity":1,"logs_written":2},"request_id":"req_173"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"quantity":["入库数量必须大于0"]}},"request_id":"req_174"}`。

#### A-INV-04 库存盘点调整（盘盈/盘亏/转入待修复）

- **用途/端/认证权限：** 执行盘盈补增、盘亏核减或转入待修复；Web 后台；需 `inventory.adjust`。
- **方法与 URL：** `POST /api/v1/admin/inventory/adjustments`。支持 `Idempotency-Key`。
- **参数/校验：** Body：`specimen_id`、`adjustment_type` 必填（`increase|decrease|transfer_to_abnormal`）、`quantity` integer 必填（>0）、`reason` string 必填（≤1000）。
- **业务/数据/并发：** 事务锁定标本并校验数量：
  - `increase`：`total+N`、`available+N`，写 `adjust_increase` 两条流水；
  - `decrease`：要求 `available>=N`，`total-N`、`available-N`，写 `adjust_decrease` 两条流水；
  - `transfer_to_abnormal`：要求 `available>=N`，`available-N`、`abnormal_pending+N`，创建 `damaged+pending_repair` 异常（`source_type=inventory_adjustment`，`reason` 写入，生成 `anomaly_no`），写 `transfer_to_abnormal` 两条流水并关联 `anomaly_id`。
  全过程校验库存恒等式并写操作日志；关联 `specimens`、`specimen_inventory_logs`、`specimen_inventory_anomalies`、`operation_logs`；任一失败全部回滚；幂等键防重复调整。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"specimen_id":8,"adjustment_type":"decrease","quantity":1,"operation_no":"OP-ADJ-20261216-01","anomaly_no":null,"total_quantity":5,"available_quantity":2,"borrowed_quantity":2,"abnormal_pending_quantity":1,"logs_written":2},"request_id":"req_175"}`。
- **失败：** `409` `{"code":40903,"message":"可借数量不足，无法完成调整","data":null,"request_id":"req_176"}`；重复请求 `40902`。

#### A-INV-05 库存流水查询

- **用途/端/认证权限：** 按标本、类型、操作分组等查询库存流水；Web 后台；需 `inventory.view`。
- **方法与 URL：** `GET /api/v1/admin/inventory/logs`。
- **参数/校验：** Query：`specimen_id`、`change_type`、`balance_type`、`operation_no`、`borrowing_id`、`borrowing_return_id`、`anomaly_id`、`date_from`、`date_to`、`page`、`page_size`。
- **业务/数据/并发：** 按 `created_at DESC, id DESC` 返回流水行，含 `before/after/delta/operator/业务关联`；支持按 `operation_no` 查看同一操作完整指标组合；关联 `specimen_inventory_logs`、`specimens`、`admin_users`；只读无事务。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":205,"operation_no":"OP-BRW-20261210-01","specimen_id":8,"balance_type":"available","change_type":"borrow_out","quantity_delta":-4,"before_quantity":6,"after_quantity":2,"operator_name":"陈馆长","created_at":"2026-12-10T10:05:00+08:00"},{"id":206,"operation_no":"OP-BRW-20261210-01","specimen_id":8,"balance_type":"borrowed","change_type":"borrow_out","quantity_delta":4,"before_quantity":0,"after_quantity":4,"operator_name":"陈馆长","created_at":"2026-12-10T10:05:00+08:00"}],"pagination":{"page":1,"page_size":20,"total":4,"total_pages":1,"has_more":false}},"request_id":"req_177"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"date_to":["结束日期不能早于开始日期"]}},"request_id":"req_178"}`。

#### A-INV-06 库存异常列表

- **用途/端/认证权限：** 分页筛选库存异常；Web 后台；需 `inventory.view`。
- **方法与 URL：** `GET /api/v1/admin/inventory/anomalies`。
- **参数/校验：** Query：`specimen_id`、`anomaly_type`（`damaged|lost`）、`status`（四种状态）、`source_type`（`borrow_return|inventory_adjustment`）、`page`、`page_size`。
- **业务/数据/并发：** 返回异常单号、标本、类型/状态、数量、原因、关联借用/归还、处理人和时间；关联 `specimen_inventory_anomalies`、`specimens`、`admin_users`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":5,"anomaly_no":"ABN-20261214-01","specimen_id":8,"anomaly_type":"damaged","status":"pending_repair","quantity":1,"reason":"台纸折损","borrowing_id":31,"borrowing_return_id":1,"created_at":"2026-12-14T16:40:00+08:00"}],"pagination":{"page":1,"page_size":20,"total":3,"total_pages":1,"has_more":false}},"request_id":"req_179"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看异常记录","data":null,"request_id":"req_180"}`。

#### A-INV-07 库存异常详情

- **用途/端/认证权限：** 查询异常完整信息及处理历史/流水；Web 后台；需 `inventory.view`。
- **方法与 URL：** `GET /api/v1/admin/inventory/anomalies/{id}`。
- **参数/校验：** Path：`id`；不存在 `40401`。
- **业务/数据/并发：** 返回异常字段、标本、借用申请、归还记录、处理信息、关联库存流水；关联 `specimen_inventory_anomalies`、`specimens`、`specimen_borrowings`、`specimen_borrowing_returns`、`specimen_inventory_logs`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":5,"anomaly_no":"ABN-20261214-01","specimen_id":8,"borrowing_id":31,"borrowing_return_id":1,"source_type":"borrow_return","anomaly_type":"damaged","status":"pending_repair","quantity":1,"reason":"台纸折损","created_by_name":"李老师","processed_by_name":null,"processed_at":null,"processing_note":null,"inventory_logs":[{"operation_no":"OP-RET-20261214-01","balance_type":"abnormal_pending","quantity_delta":1}]},"request_id":"req_181"}`。
- **失败：** `404` `{"code":40401,"message":"异常记录不存在","data":null,"request_id":"req_182"}`。

#### A-INV-08 损坏异常修复完成

- **用途/端/认证权限：** 将待修复损坏异常登记为已修复并恢复可借库存；Web 后台；需 `inventory.anomaly_process`。
- **方法与 URL：** `POST /api/v1/admin/inventory/anomalies/{id}/repair-complete`。支持 `Idempotency-Key`。
- **参数/校验：** Path：`id`；Body：`processing_note` string 必填（≤1000）；不接收数量，按整条异常 `quantity` 处理。
- **业务/数据/并发：** 事务先锁异常再锁标本；校验 `anomaly_type=damaged AND status=pending_repair`；更新为 `repaired`，写 `processed_by/current admin`、`processed_at=now()`、`processing_note`；库存 `abnormal_pending - N`、`available + N`；写同一 `operation_no` 的 `repair_completed` 两条流水并关联 `anomaly_id`；校验恒等式、写日志；关联 `specimen_inventory_anomalies`、`specimens`、`specimen_inventory_logs`、`operation_logs`。失败回滚；已终态返回 `40907`；重复请求 `40902`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"anomaly_id":5,"status":"repaired","quantity":1,"operation_no":"OP-REPAIR-20261216-01","total_quantity":6,"available_quantity":4,"borrowed_quantity":1,"abnormal_pending_quantity":1,"logs_written":2},"request_id":"req_183"}`。
- **失败：** `409` `{"code":40907,"message":"当前异常状态不允许修复处理","data":null,"request_id":"req_184"}`。

#### A-INV-09 损坏异常报废核销

- **用途/端/认证权限：** 将待修复损坏异常报废核销并扣减馆藏总量；Web 后台；需 `inventory.anomaly_process`。
- **方法与 URL：** `POST /api/v1/admin/inventory/anomalies/{id}/scrap-writeoff`。支持 `Idempotency-Key`。
- **参数/校验：** Path：`id`；Body：`processing_note` string 必填（≤1000）；按整条异常数量核销。
- **业务/数据/并发：** 事务锁定异常和标本；校验 `damaged+pending_repair`；更新 `status=scrapped`、处理人/时间/说明；库存 `abnormal_pending - N`、`total - N`；写 `scrap_writeoff` 两条流水并关联 `anomaly_id`；保持库存恒等式、写日志；关联异常、标本、流水、操作日志；失败回滚，终态 `40907`，幂等键防重复。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"anomaly_id":5,"status":"scrapped","quantity":1,"operation_no":"OP-SCRAP-20261216-01","total_quantity":5,"available_quantity":3,"borrowed_quantity":1,"abnormal_pending_quantity":1,"logs_written":2},"request_id":"req_185"}`。
- **失败：** `409` `{"code":40907,"message":"当前异常状态不允许报废处理","data":null,"request_id":"req_186"}`。

### 7.7 参观预约管理（13 个）

#### A-VIS-01 预约列表

- **用途/端/认证权限：** 分页查询全部参观预约；Web 后台；需 `visit_reservation.view`。
- **方法与 URL：** `GET /api/v1/admin/visit-reservations`。
- **参数/校验：** Query：`status`、`visit_date_from`、`visit_date_to`、`keyword`（编号/姓名/电话）、`page`、`page_size`。
- **业务/数据/并发：** 返回预约编号、日期、时段快照、人数、联系人、状态及审核/取消/到馆摘要；关联 `visit_reservations`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":21,"reservation_no":"RES-20261216-12","visit_date":"2026-12-18","slot_name":"上午场","party_size":3,"contact_name":"林知夏","contact_phone":"138****6210","status":"pending_review","status_label":"待审核"}],"pagination":{"page":1,"page_size":20,"total":14,"total_pages":1,"has_more":false}},"request_id":"req_187"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看预约","data":null,"request_id":"req_188"}`。

#### A-VIS-02 预约详情

- **用途/端/认证权限：** 查询预约全部信息和审核/取消/到馆记录；Web 后台；需 `visit_reservation.view`。
- **方法与 URL：** `GET /api/v1/admin/visit-reservations/{id}`。
- **参数/校验：** Path：`id`；不存在 `40401`。
- **业务/数据/并发：** 返回预约字段、时段快照、用户信息摘要、审核人/时间/意见、取消信息、到馆结果/实际人数/经办人；关联 `visit_reservations`、`users`、`admin_users`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":21,"reservation_no":"RES-20261216-12","visit_date":"2026-12-18","slot_name":"上午场","slot_start_time":"09:00:00","slot_end_time":"11:30:00","party_size":3,"contact_name":"林知夏","contact_phone":"138****6210","visit_note":"生态学课程调研","status":"approved","reviewed_by_name":"预约管理员","reviewed_at":"2026-12-15T11:20:00+08:00","review_note":"同意参观","arrival_result":null,"actual_attendee_count":null},"request_id":"req_189"}`。
- **失败：** `404` `{"code":40401,"message":"预约不存在","data":null,"request_id":"req_190"}`。

#### A-VIS-03 预约审核通过

- **用途/端/认证权限：** 审核待审核预约为已通过；Web 后台；需 `visit_reservation.review`。
- **方法与 URL：** `POST /api/v1/admin/visit-reservations/{id}/approve`。
- **参数/校验：** Path：`id`；Body：`review_note` string 可选（≤1000）；当前状态必须 `pending_review`。
- **业务/数据/并发：** 事务锁定预约，置 `approved`、`reviewed_by/current admin`、`reviewed_at=now()`、`review_note`；名额继续占用不重复统计；写操作日志；**核心业务事务提交后**再生成去重 `reservation_approved` 站内通知，通知失败不回滚已通过的预约；关联 `visit_reservations`、`operation_logs`、`notifications`。并发审核用状态条件更新防重复，已非待审核 `40901`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":21,"status":"approved","status_label":"已通过","reviewed_at":"2026-12-16T11:10:00+08:00"},"request_id":"req_191"}`。
- **失败：** `409` `{"code":40901,"message":"仅待审核预约可审核通过","data":null,"request_id":"req_192"}`。

#### A-VIS-04 预约审核拒绝

- **用途/端/认证权限：** 拒绝待审核预约并释放名额；Web 后台；需 `visit_reservation.review`。
- **方法与 URL：** `POST /api/v1/admin/visit-reservations/{id}/reject`。
- **参数/校验：** Path：`id`；Body：`review_note` string 必填（1～1000）；当前状态必须 `pending_review`。
- **业务/数据/并发：** 事务锁定预约，置 `rejected`，写 `reviewed_by`、`reviewed_at`、非空拒绝原因；状态不再计入占用自动释放名额；写日志；**核心业务事务提交后**再生成去重 `reservation_rejected` 通知，通知失败不回滚拒绝状态；关联 `visit_reservations`、`operation_logs`、`notifications`。非法状态 `40901`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":21,"status":"rejected","status_label":"已拒绝","quota_released":3},"request_id":"req_193"}`。
- **失败：** `422` `{"code":42201,"message":"拒绝原因不能为空","data":{"errors":{"review_note":["必填"]}},"request_id":"req_194"}`。

#### A-VIS-05 后台取消预约

- **用途/端/认证权限：** 后台取消尚未完成的预约并释放名额；Web 后台；需 `visit_reservation.cancel`。
- **方法与 URL：** `POST /api/v1/admin/visit-reservations/{id}/cancel`。
- **参数/校验：** Path：`id`；Body：`cancel_reason` string 必填（1～1000）；仅 `pending_review`、`approved` 可取消。
- **业务/数据/并发：** 事务锁定预约，置 `cancelled`、`cancelled_by_type=admin`、`cancelled_by_admin_id`、`cancelled_at=now()`、`cancel_reason`；释放名额；写日志；关联 `visit_reservations`、`operation_logs`；终态 `completed/rejected/cancelled` 返回 `40901`；重复取消幂等。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":21,"status":"cancelled","status_label":"已取消","cancelled_by":"admin","quota_released":3},"request_id":"req_195"}`。
- **失败：** `409` `{"code":40901,"message":"当前预约状态不可取消","data":null,"request_id":"req_196"}`。

#### A-VIS-06 人工到馆登记

- **用途/端/认证权限：** 登记实际到馆或爽约，完成预约；Web 后台；需 `visit_reservation.arrival_check`。
- **方法与 URL：** `POST /api/v1/admin/visit-reservations/{id}/arrival-check`。
- **参数/校验：** Path：`id`；Body：`arrival_result` 必填（`attended|no_show`）、`actual_attendee_count` integer 必填、`checkin_note` string 可选（≤1000）。规则：当前状态必须 `approved`；`attended` 时 `1 <= actual_attendee_count <= party_size`；`no_show` 时必须为 0。
- **业务/数据/并发：** 事务锁定预约，置 `status=completed`，写 `arrival_result`、实际人数、`checked_in_by`、`checked_in_at=now()`、备注；不再接受重复登记；写日志；关联 `visit_reservations`、`operation_logs`。非法人数返回 `42206`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":21,"status":"completed","status_label":"已完成","arrival_result":"attended","arrival_result_label":"已到馆","actual_attendee_count":2,"party_size":3},"request_id":"req_197"}`。
- **失败：** `422` `{"code":42206,"message":"实际到馆人数必须在1至预约人数之间","data":null,"request_id":"req_198"}`。

#### A-VIS-07 参观时间段列表

- **用途/端/认证权限：** 查询全部参观时段配置；Web 后台；需 `visit_slot.view`。
- **方法与 URL：** `GET /api/v1/admin/visit-time-slots`。
- **参数/校验：** Query：`is_enabled` 可选（0/1）、`page`、`page_size`。
- **业务/数据/并发：** 按 `sort_order,id` 返回名称、起止时间、每日容量、说明、开关；关联 `visit_time_slots`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":1,"name":"上午场","start_time":"09:00:00","end_time":"11:30:00","capacity":60,"description":"含科普导览","sort_order":1,"is_enabled":true}],"pagination":{"page":1,"page_size":20,"total":2,"total_pages":1,"has_more":false}},"request_id":"req_199"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看时段","data":null,"request_id":"req_200"}`。

#### A-VIS-08 新增参观时间段

- **用途/端/认证权限：** 创建每日参观时段；Web 后台；需 `visit_slot.create`。
- **方法与 URL：** `POST /api/v1/admin/visit-time-slots`。
- **参数/校验：** Body：`name` 必填（≤50）、`start_time`/`end_time` TIME 必填（`HH:mm:ss`，start<end）、`capacity` integer 必填（>0）、`description` 可选（≤255）、`sort_order` 可选（≥0）、`is_enabled` 可选默认 true。
- **业务/数据/并发：** 校验时间先后和容量；事务内先锁定 `system_settings.id=1`（协调锁，与 `U-VIS-04/A-VIS-09/10/12/13` 串行化，防止新增时段绕过闭馆维护并发控制），再写入 `visit_time_slots` 并写日志；关联 `system_settings`、`visit_time_slots`、`operation_logs`；不保存每日名额快照；事务提交后失效预约规则缓存。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":3,"name":"晚间场","start_time":"18:00:00","end_time":"20:00:00","capacity":30,"is_enabled":true},"request_id":"req_201"}`。
- **失败：** `422` `{"code":42201,"message":"开始时间必须早于结束时间","data":null,"request_id":"req_202"}`。

#### A-VIS-09 修改参观时间段

- **用途/端/认证权限：** 部分修改未来时段配置；不修改启停状态，不改变历史预约快照；Web 后台；需 `visit_slot.update`。
- **方法与 URL：** `PATCH /api/v1/admin/visit-time-slots/{id}`。
- **参数/校验：** Path：`id`；Body：`name`、`start_time`、`end_time`、`capacity`、`description`、`sort_order` 可选，至少提交一项；未提交字段保持原值；`start_time < end_time`，`capacity > 0`，`sort_order >= 0`；不得提交 `is_enabled`（由 `A-VIS-10` 负责）。
- **业务/数据/并发：** 事务内先锁定 `system_settings.id=1`（协调锁），再锁定该 `visit_time_slots` 行（与 `U-VIS-04/A-VIS-08/10/12/13` 使用同一锁序）；若提交 `capacity`，统计该时段当前及所有受影响的未来预约日期（`visit_date >= today`），按日期汇总 `pending_review/approved` 的 `party_size`，新容量不得低于任意一天的占用人数，否则返回 `40910`；校验成功后更新时段字段，历史 `visit_reservations.slot_name/slot_start_time/slot_end_time` 不修改；写操作日志；事务提交后失效预约规则缓存。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":1,"name":"上午场","start_time":"09:00:00","end_time":"11:30:00","capacity":50,"updated":true},"request_id":"req_203"}`。
- **失败：** `409` `{"code":40910,"message":"新容量不能低于未来日期已有有效预约人数","data":{"max_occupied":50,"new_capacity":30},"request_id":"req_204"}`；非法参数返回 `42201`，不存在返回 `40401`。

#### A-VIS-10 启用或停用参观时间段

- **用途/端/认证权限：** 启用/停用时段，不物理删除；Web 后台；需 `visit_slot.status`。
- **方法与 URL：** `PATCH /api/v1/admin/visit-time-slots/{id}/status`。
- **参数/校验：** Path：`id`；Body：`is_enabled` boolean 必填；仅更新该启停字段，其他时段配置字段保持原值。
- **业务/数据/并发：** 事务内先锁定 `system_settings.id=1`（协调锁），再锁定该 `visit_time_slots` 行，按统一预约并发流程检查该时段有效预约；停用允许保留已有预约，但后续 `U-VIS-04` 看到停用状态必须拒绝新预约；启用/停用均更新 `visit_time_slots.is_enabled` 并写日志；与预约提交、时段新增/修改和闭馆日期维护使用同一锁定顺序；无删除接口。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":1,"is_enabled":false},"request_id":"req_205"}`。
- **失败：** `404` `{"code":40401,"message":"时间段不存在","data":null,"request_id":"req_206"}`。

#### A-VIS-11 特殊闭馆日期列表

- **用途/端/认证权限：** 查询有效及历史闭馆日期；Web 后台；需 `visit_closed_date.view`。
- **方法与 URL：** `GET /api/v1/admin/visit-closed-dates`。
- **参数/校验：** Query：`date_from`、`date_to`、`include_deleted`（0/1，默认 0）、`page`、`page_size`。
- **业务/数据/并发：** 返回闭馆日期、原因、创建时间及软删除状态；关联 `visit_closed_dates`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":1,"closed_date":"2026-12-23","reason":"期末盘点闭馆","deleted_at":null}],"pagination":{"page":1,"page_size":20,"total":3,"total_pages":1,"has_more":false}},"request_id":"req_207"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看闭馆日期","data":null,"request_id":"req_208"}`。

#### A-VIS-12 新增特殊闭馆日期

- **用途/端/认证权限：** 新增闭馆日期；Web 后台；需 `visit_closed_date.create`。
- **方法与 URL：** `POST /api/v1/admin/visit-closed-dates`。
- **参数/校验：** Body：`closed_date` date 必填、`reason` string 必填（≤255）；日期不得早于今天；同日期不能已有未删除记录；该日期不能存在 `pending_review/approved` 预约。
- **业务/数据/并发：** 事务内先锁定 `system_settings.id=1`（协调锁），再按 `visit_time_slots.id` 升序锁定所有相关时段记录，再按该日期检查 `pending_review/approved` 预约；存在有效预约时立即回滚并返回 HTTP 409/业务码 `40911`；无有效预约才写入 `visit_closed_dates`；部分唯一索引防重复；写日志；关联 `system_settings`、`visit_closed_dates`、`visit_reservations`、`visit_time_slots`、`operation_logs`。预约提交、时段新增/修改/启停与闭馆日期维护统一按协调锁→时段行锁串行化，不存在检查后插入竞态。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":4,"closed_date":"2026-12-26","reason":"设备维护"},"request_id":"req_209"}`。
- **失败：** `409` `{"code":40911,"message":"该日期存在有效预约，不能新增为闭馆日期","data":{"visit_date":"2026-12-26"},"request_id":"req_210"}`。

#### A-VIS-13 删除特殊闭馆日期

- **用途/端/认证权限：** 解除闭馆配置（软删除，保留历史）；Web 后台；需 `visit_closed_date.delete`。
- **方法与 URL：** `DELETE /api/v1/admin/visit-closed-dates/{id}`。
- **参数/校验：** Path：`id`；目标未删除；若该日期仍存在 `pending_review/approved` 预约则拒绝。
- **业务/数据/并发：** 事务内先锁定 `system_settings.id=1`（协调锁），再按 `visit_time_slots.id` 升序锁定所有相关时段记录，再锁定/读取目标闭馆记录并检查该日期有效预约；有有效预约返回 `40911` 并回滚；无有效预约置 `deleted_at=now()`，不物理删除；写日志；关联 `system_settings`、`visit_closed_dates`、`visit_reservations`、`visit_time_slots`、`operation_logs`；幂等重复删除返回当前已删除状态。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":4,"closed_date":"2026-12-26","deleted":true},"request_id":"req_211"}`。
- **失败：** `409` `{"code":40911,"message":"该日期存在有效预约，不能解除闭馆日期","data":{"visit_date":"2026-12-26"},"request_id":"req_212"}`。

### 7.8 标本借用管理（8 个）

#### A-BRW-01 借用申请列表

- **用途/端/认证权限：** 分页查询借用申请、状态和逾期标签；Web 后台；需 `borrowing.view`。
- **方法与 URL：** `GET /api/v1/admin/borrowings`。
- **参数/校验：** Query：`status`（七种状态）、`overdue`（0/1）、`keyword`（编号/姓名）、`page`、`page_size`。
- **业务/数据/并发：** 返回申请、标本摘要、申请数量、实际借出数量、剩余未还、状态；`overdue=1` 仅筛选 `borrowed/partially_returned`、预计归还日期早于今天且剩余未还>0；关联 `specimen_borrowings`、`specimens`、`specimen_borrowing_lends`、`specimen_borrowing_returns`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":31,"borrowing_no":"BRW-20261210-01","specimen_name":"银杏腊叶标本","specimen_code":"SP-PLT-0108","applicant_name":"周明远","request_quantity":4,"actual_quantity":4,"remaining_quantity":2,"status":"partially_returned","is_overdue":true,"expected_return_date":"2026-12-14"}],"pagination":{"page":1,"page_size":20,"total":48,"total_pages":3,"has_more":true}},"request_id":"req_213"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看借用记录","data":null,"request_id":"req_214"}`。

#### A-BRW-02 借用申请详情

- **用途/端/认证权限：** 查询申请、附件、审核、借出、历次归还、异常和流水；Web 后台；需 `borrowing.view`。
- **方法与 URL：** `GET /api/v1/admin/borrowings/{id}`。
- **参数/校验：** Path：`id`；不存在 `40401`。
- **业务/数据/并发：** 返回申请及关联完整时间线、计算剩余未还和逾期标签；不重复保存剩余量；关联 `specimen_borrowings`、`specimen_borrowing_attachments`、`specimen_borrowing_lends`、`specimen_borrowing_returns`、`specimen_inventory_anomalies`、`specimen_inventory_logs`、`users`、`specimens`、`admin_users`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":31,"borrowing_no":"BRW-20261210-01","status":"partially_returned","is_overdue":true,"request_quantity":4,"actual_quantity":4,"returned_quantity":2,"remaining_quantity":2,"specimen":{"id":8,"name":"银杏腊叶标本"},"lend":{"actual_quantity":4,"lent_at":"2026-12-10T10:15:00+08:00"},"returns":[{"id":1,"good_quantity":1,"damaged_quantity":1,"lost_quantity":0,"returned_at":"2026-12-14T16:40:00+08:00"}],"anomalies":[{"id":5,"anomaly_no":"ABN-20261214-01","status":"pending_repair"}],"inventory_logs":[]},"request_id":"req_215"}`。
- **失败：** `404` `{"code":40401,"message":"借用申请不存在","data":null,"request_id":"req_216"}`。

#### A-BRW-03 查看借用证明附件

- **用途/端/认证权限：** 获取私有借用证明附件元数据及临时访问 URL；Web 后台；需 `borrowing.view`。
- **方法与 URL：** `GET /api/v1/admin/borrowings/{id}/attachments/{attachmentId}`。
- **参数/校验：** Path：`id`、`attachmentId`；附件必须属于申请，不存在 `40401`。
- **业务/数据/并发：** 返回文件元数据和有效期 10 分钟的短期签名下载 URL；不把私有文件设为公开；关联 `specimen_borrowing_attachments`、`specimen_borrowings`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":101,"original_name":"实验教学借用证明.pdf","mime_type":"application/pdf","file_size_bytes":1468006,"download_url":"https://example.test/private/101?sign=...","expires_in":600},"request_id":"req_217"}`。
- **失败：** `404` `{"code":40401,"message":"附件不存在","data":null,"request_id":"req_218"}`。

#### A-BRW-04 借用审核通过

- **用途/端/认证权限：** 审核通过申请，转入待借出，不扣库存；Web 后台；需 `borrowing.review`。
- **方法与 URL：** `POST /api/v1/admin/borrowings/{id}/approve`。
- **参数/校验：** Path：`id`；Body：`review_note` string 可选（≤1000）；仅 `pending_review` 可审核。
- **业务/数据/并发：** 事务锁定申请，置 `pending_lend`、`reviewed_by`、`reviewed_at`、`review_note`；不修改库存四计数、不写库存流水；写操作日志；**核心业务事务提交后**再生成去重 `borrowing_approved` 通知，通知失败不回滚审核结果；关联 `specimen_borrowings`、`operation_logs`、`notifications`。非法状态 `40901`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":31,"status":"pending_lend","status_label":"待借出","stock_deducted":false,"reviewed_at":"2026-12-16T11:20:00+08:00"},"request_id":"req_219"}`。
- **失败：** `409` `{"code":40901,"message":"仅待审核申请可审核","data":null,"request_id":"req_220"}`。

#### A-BRW-05 借用审核拒绝

- **用途/端/认证权限：** 拒绝借用申请；Web 后台；需 `borrowing.review`。
- **方法与 URL：** `POST /api/v1/admin/borrowings/{id}/reject`。
- **参数/校验：** Path：`id`；Body：`review_note` string 必填（1～1000）；仅 `pending_review` 可拒绝。
- **业务/数据/并发：** 事务锁定申请，置 `rejected`、`reviewed_by`、`reviewed_at`、必填拒绝原因；库存不变；写日志；**核心业务事务提交后**再生成去重 `borrowing_rejected` 通知，通知失败不回滚拒绝状态；关联申请、日志、通知表。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":32,"status":"rejected","status_label":"已拒绝"},"request_id":"req_221"}`。
- **失败：** `422` `{"code":42201,"message":"拒绝原因必填","data":{"errors":{"review_note":["required"]}},"request_id":"req_222"}`。

#### A-BRW-06 后台取消借用申请

- **用途/端/认证权限：** 工作人员取消待审核或待借出申请；Web 后台；需 `borrowing.cancel`。
- **方法与 URL：** `POST /api/v1/admin/borrowings/{id}/cancel`。
- **参数/校验：** Path：`id`；Body：`cancel_reason` string 必填（1～1000）；仅 `pending_review`、`pending_lend` 可取消。
- **业务/数据/并发：** 事务锁定申请，置 `cancelled`、`cancelled_by_type=admin`、`cancelled_by_admin_id`、`cancelled_at=now()`、必填原因；此时尚未借出，库存不变化、不写库存流水；写日志；关联 `specimen_borrowings`、`operation_logs`；其他状态 `40901`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":33,"status":"cancelled","status_label":"已取消","stock_changed":false},"request_id":"req_223"}`。
- **失败：** `409` `{"code":40901,"message":"当前状态不可取消，借出后请走归还流程","data":null,"request_id":"req_224"}`。

#### A-BRW-07 实际借出登记

- **用途/端/认证权限：** 对已审核待借出的申请登记实际借出并扣减库存；Web 后台；需 `borrowing.lend`。
- **方法与 URL：** `POST /api/v1/admin/borrowings/{id}/lend`。支持 `Idempotency-Key`。
- **参数/校验：** Path：`id`；Body：`actual_quantity` integer 必填（>0）、`lent_at` datetime 必填、`remark` string 可选（≤1000）；校验 `0 < actual_quantity <= request_quantity`、`actual_quantity <= specimens.available_quantity`、状态 `pending_lend`、无已有借出记录。
- **业务/数据/并发：** 事务先锁借用申请、再锁标本行；再次校验三重上限和状态；插入唯一 `specimen_borrowing_lends`；更新 `specimens.available_quantity -= N`、`borrowed_quantity += N`；写同一 `operation_no` 的 `borrow_out` 两条流水（`available -N`、`borrowed +N`，关联 `borrowing_id/borrowing_lend_id`）；申请置 `borrowed`；写操作日志；关联申请、标本、借出、流水、日志；任一失败回滚；唯一 `borrowing_id` 防重复借出；幂等键防重复提交。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"borrowing_id":33,"lend_id":20,"actual_quantity":2,"status":"borrowed","status_label":"借用中","operation_no":"OP-BRW-OUT-20261216-01","total_quantity":3,"available_quantity":1,"borrowed_quantity":2,"abnormal_pending_quantity":0,"logs_written":2},"request_id":"req_225"}`。
- **失败：** `422` `{"code":42205,"message":"实际借出数量超过申请数量或可借库存","data":null,"request_id":"req_226"}`；重复借出 `40901/40902`。

#### A-BRW-08 归还验收（部分/全部、完好/损坏/丢失）

- **用途/端/认证权限：** 登记一次归还验收，支持部分归还及损坏/丢失；Web 后台；需 `borrowing.return`。
- **方法与 URL：** `POST /api/v1/admin/borrowings/{id}/returns`。支持 `Idempotency-Key`。
- **参数/校验：** Path：`id`；Body：`good_quantity`、`damaged_quantity`、`lost_quantity` integer 均必填（≥0，合计>0）、`returned_at` datetime 必填、`anomaly_note` string 条件必填（损坏或丢失>0时非空，≤1000）。校验申请状态为 `borrowed/partially_returned`，本次合计 ≤ 剩余未还；剩余未还 = 实际借出数量 − 历次三类归还数量。
- **业务/数据/并发：** 事务先锁申请再锁标本；写入 `specimen_borrowing_returns`；库存按组合更新：`borrowed -= (good+damaged+lost)`、`available += good`、`abnormal_pending += damaged`、`total -= lost`；`damaged>0` 创建 `damaged+pending_repair` 异常，`lost>0` 创建 `lost+registered` 异常并关联申请/归还；`good>0` 生成 `return_good` 两条流水、`damaged>0` 生成 `return_damaged` 两条流水、`lost>0` 生成 `return_lost` 两条流水。因组合唯一 `(operation_no,balance_type)`，混合归还按 `good/damaged/lost` 分别生成独立 `operation_no` 的完整流水组，共享 `borrowing_return_id`，全部处于同一事务；校验四项恒等式并写日志。归还后有剩余置 `partially_returned`，否则 `returned`；**核心业务事务提交后**仅在状态变为 `returned` 时生成去重 `return_completed` 通知，通知失败不回滚归还/库存事务。关联申请、归还、异常、流水、标本、通知、日志表；失败整体回滚；幂等键防重复归还。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"borrowing_id":31,"return_id":3,"good_quantity":1,"damaged_quantity":1,"lost_quantity":0,"remaining_quantity":0,"status":"returned","anomaly_ids":[6],"operation_nos":["OP-RET-GOOD-20261216-01","OP-RET-DMG-20261216-01"],"stock":{"total_quantity":6,"available_quantity":4,"borrowed_quantity":0,"abnormal_pending_quantity":2}},"request_id":"req_227"}`。
- **失败：** `409` `{"code":40906,"message":"归还数量超过剩余未还数量","data":null,"request_id":"req_228"}`；状态非法 `40901`；损坏/丢失缺说明 `42207`。

### 7.9 科普文章管理（11 个）

#### A-ART-01 文章分类列表

- **用途/端/认证权限：** 查询文章分类及文章数量；Web 后台；需 `article_category.view`。
- **方法与 URL：** `GET /api/v1/admin/article-categories`。
- **参数/校验：** Query：`keyword`、`is_enabled`、`page`、`page_size`。
- **业务/数据/并发：** 按 `sort_order` 返回分类、启停状态、文章数；关联 `science_article_categories`、`science_articles`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":1,"name":"古生物演化","sort_order":1,"is_enabled":true,"article_count":12}],"pagination":{"page":1,"page_size":20,"total":4,"total_pages":1,"has_more":false}},"request_id":"req_229"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看文章分类","data":null,"request_id":"req_230"}`。

#### A-ART-02 新增文章分类

- **用途/端/认证权限：** 创建文章分类；Web 后台；需 `article_category.create`。
- **方法与 URL：** `POST /api/v1/admin/article-categories`。
- **参数/校验：** Body：`name` 必填（≤100，唯一）、`sort_order` 可选（≥0）、`is_enabled` 可选默认 true。
- **业务/数据/并发：** 写入 `science_article_categories` 并写日志；唯一名称防重复；关联分类、日志；事务提交。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":5,"name":"标本制作技术","sort_order":5,"is_enabled":true},"request_id":"req_231"}`。
- **失败：** `409` `{"code":40901,"message":"文章分类名称已存在","data":null,"request_id":"req_232"}`。

#### A-ART-03 修改文章分类及启停

- **用途/端/认证权限：** 修改名称、排序或启用状态；Web 后台；需 `article_category.update`。
- **方法与 URL：** `PATCH /api/v1/admin/article-categories/{id}`。
- **参数/校验：** Path：`id`；Body：`name`/`sort_order`/`is_enabled` 可选，至少一项；未提交字段保持原值；名称唯一。
- **业务/数据/并发：** 更新分类；禁用后不可用于新建文章；写日志；关联分类、文章、日志；事务提交，缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":2,"name":"植物标本制作","sort_order":2,"is_enabled":false},"request_id":"req_233"}`。
- **失败：** `404` `{"code":40401,"message":"文章分类不存在","data":null,"request_id":"req_234"}`。

#### A-ART-04 删除文章分类

- **用途/端/认证权限：** 删除未被文章引用的分类；Web 后台；需 `article_category.delete`。
- **方法与 URL：** `DELETE /api/v1/admin/article-categories/{id}`。
- **参数/校验：** Path：`id`；存在任何文章引用（含软删除仍受外键约束）则拒绝。
- **业务/数据/并发：** 事务内检查 `science_articles` 引用；无引用时物理删除分类并写 `operation_logs`；有引用返回 `40901` 并回滚，只能禁用；关联分类、文章、日志。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":5,"deleted":true},"request_id":"req_235"}`。
- **失败：** `409` `{"code":40901,"message":"分类下存在文章，不能删除","data":null,"request_id":"req_236"}`。

#### A-ART-05 文章列表

- **用途/端/认证权限：** 分页查询全部状态的文章；Web 后台；需 `article.view`。
- **方法与 URL：** `GET /api/v1/admin/articles`。
- **参数/校验：** Query：`keyword`、`category_id`、`status`（三种）、`is_pinned`（0/1）、`page`、`page_size`。
- **业务/数据/并发：** 按置顶/发布时间倒序返回标题、分类、作者、状态、置顶、浏览量、发布时间、缓存；关联 `science_articles`、`science_article_categories`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":5,"title":"寒武纪海洋霸主：三叶虫如何留下五亿年的石化印记","category_name":"古生物演化","author":"周远航 副教授","status":"published","is_pinned":true,"view_count":1428,"published_at":"2026-12-08T10:30:00+08:00"}],"pagination":{"page":1,"page_size":20,"total":38,"total_pages":2,"has_more":true}},"request_id":"req_237"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"status":["不支持的文章状态"]}},"request_id":"req_238"}`。

#### A-ART-06 文章详情

- **用途/端/认证权限：** 查询文章完整编辑数据；Web 后台；需 `article.view`。
- **方法与 URL：** `GET /api/v1/admin/articles/{id}`。
- **参数/校验：** Path：`id`；不存在 `40401`。
- **业务/数据/并发：** 返回全部字段、分类、封面路径、浏览/收藏计数；关联 `science_articles`、`science_article_categories`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":5,"category_id":1,"title":"寒武纪海洋霸主：三叶虫如何留下五亿年的石化印记","cover_image_path":"articles/cover-5.jpg","summary":"解析三叶虫背甲构造与保存机制","content":"正文内容","author":"周远航 副教授","status":"published","is_pinned":true,"published_at":"2026-12-08T10:30:00+08:00","view_count":1428,"favorite_count":96},"request_id":"req_239"}`。
- **失败：** `404` `{"code":40401,"message":"文章不存在","data":null,"request_id":"req_240"}`。

#### A-ART-07 新增文章

- **用途/端/认证权限：** 创建科普文章；Web 后台；需 `article.create`。
- **方法与 URL：** `POST /api/v1/admin/articles`。
- **参数/校验：** Body：`category_id`、`title`、`content`、`author` 必填；`cover_image_path`、`summary` 可选；`status` 可选（默认 `draft`）、`is_pinned` 可选默认 false、`published_at` 条件可选（`status=published` 时必填或服务端生成）。禁止提交关联标本字段。
- **业务/数据/并发：** 校验分类存在且启用（发布时）；按规则写入 `science_articles`，写日志；关联文章、分类、日志；事务提交，公共列表缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":39,"title":"一叶知秋：银杏植物腊叶标本","status":"draft","published_at":null},"request_id":"req_241"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"title":["标题不能为空"]}},"request_id":"req_242"}`。

#### A-ART-08 修改文章

- **用途/端/认证权限：** 修改文章内容与发布配置；Web 后台；需 `article.update`。
- **方法与 URL：** `PATCH /api/v1/admin/articles/{id}`。
- **参数/校验：** Path：`id`；Body：`category_id`、`title`、`cover_image_path`、`summary`、`content`、`author`、`is_pinned` 可选，至少一项；未提交字段保持原值；不得提交 `status`、`published_at`（由 `A-ART-09` 发布状态接口负责）；若调整分类，新分类须存在且启用。
- **业务/数据/并发：** 白名单更新 `science_articles` 内容字段并写日志；发布状态和发布时间不在此接口修改；关联文章、分类、日志；事务提交，公共缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":5,"updated":true,"title":"寒武纪海洋霸主：三叶虫如何留下五亿年的石化印记"},"request_id":"req_243"}`。
- **失败：** `409` `{"code":40901,"message":"已发布文章缺少发布时间","data":null,"request_id":"req_244"}`。

#### A-ART-09 文章发布/下架状态

- **用途/端/认证权限：** 修改文章发布状态；Web 后台；需 `article.status`。
- **方法与 URL：** `PATCH /api/v1/admin/articles/{id}/status`。
- **参数/校验：** Path：`id`；Body：`status` 必填（`draft|published|offline`）、`published_at` 可选（首次发布未提供则服务端置当前时间）；仅更新发布状态及必要发布时间，其他文章内容字段保持原值；分类禁用时不可发布。
- **业务/数据/并发：** 更新 `status`/`published_at`；下架保留原发布时间；写日志；关联文章、分类、日志；事务提交，缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":5,"status":"published","published_at":"2026-12-08T10:30:00+08:00"},"request_id":"req_245"}`。
- **失败：** `409` `{"code":40901,"message":"所属分类已禁用，不能发布","data":null,"request_id":"req_246"}`。

#### A-ART-10 删除文章

- **用途/端/认证权限：** 软删除文章并保留收藏、浏览和轮播引用审计；Web 后台；需 `article.delete`。
- **方法与 URL：** `DELETE /api/v1/admin/articles/{id}`。
- **参数/校验：** Path：`id`；不存在 `40401`。
- **业务/数据/并发：** 设置 `deleted_at=now()`，不物理删除，不删除收藏/浏览/通知历史；写日志；关联文章、收藏、浏览、日志；事务提交，缓存失效；幂等重复删除返回已删除。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":5,"deleted":true,"history_preserved":true},"request_id":"req_247"}`。
- **失败：** `404` `{"code":40401,"message":"文章不存在","data":null,"request_id":"req_248"}`。

#### A-ART-11 文章浏览与收藏数据

- **用途/端/认证权限：** 查询文章累计浏览量、收藏人数及收藏用户列表；Web 后台；需 `article.engagement`。
- **方法与 URL：** `GET /api/v1/admin/articles/{id}/engagement`。
- **参数/校验：** Path：`id`；Query：`page`、`page_size`（用于收藏用户分页）。
- **业务/数据/并发：** 返回 `view_count`（数据库累计值，不提供事件明细）、`favorite_count`、收藏用户摘要及收藏时间；关联 `science_articles`、`science_article_favorites`、`users`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"article_id":5,"view_count":1428,"favorite_count":96,"items":[{"user_id":12,"nickname":"知夏在看标本","favorited_at":"2026-12-10T09:00:00+08:00"}],"pagination":{"page":1,"page_size":20,"total":96,"total_pages":5,"has_more":true}},"request_id":"req_249"}`。
- **失败：** `404` `{"code":40401,"message":"文章不存在","data":null,"request_id":"req_250"}`。

### 7.10 科普活动管理（11 个）

#### A-ACT-01 活动列表

- **用途/端/认证权限：** 分页查询活动及报名概况；Web 后台；需 `activity.view`。
- **方法与 URL：** `GET /api/v1/admin/activities`。
- **参数/校验：** Query：`keyword`、`category`、`publish_status`、`display_status`、`page`、`page_size`。
- **业务/数据/并发：** 返回活动、分类、时间、发布状态、时间派生展示状态、已占用/容量；关联 `activities`、`activity_registrations`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":1,"title":"冬季校园植物腊叶标本制作工作坊","category":"specimen_making","publish_status":"published","display_status":"registration_open","capacity":30,"occupied_count":22,"remaining_count":8}],"pagination":{"page":1,"page_size":20,"total":12,"total_pages":1,"has_more":false}},"request_id":"req_251"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看活动","data":null,"request_id":"req_252"}`。

#### A-ACT-02 活动详情

- **用途/端/认证权限：** 查询活动完整信息和报名统计；Web 后台；需 `activity.view`。
- **方法与 URL：** `GET /api/v1/admin/activities/{id}`。
- **参数/校验：** Path：`id`；不存在 `40401`。
- **业务/数据/并发：** 返回全部编辑字段、派生展示状态、占用名额、剩余名额和报名统计；关联 `activities`、`activity_registrations`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":1,"title":"冬季校园植物腊叶标本制作工作坊","category":"specimen_making","cover_image_path":"activities/cover-1.jpg","intro":"工作坊介绍","notice":"参与须知","start_at":"2026-12-20T14:00:00+08:00","end_at":"2026-12-20T16:30:00+08:00","location":"生科楼东翼102室","registration_start_at":"2026-12-10T09:00:00+08:00","registration_end_at":"2026-12-19T18:00:00+08:00","capacity":30,"requires_review":true,"speaker":"张明德 教授","publish_status":"published","occupied_count":22,"remaining_count":8},"request_id":"req_253"}`。
- **失败：** `404` `{"code":40401,"message":"活动不存在","data":null,"request_id":"req_254"}`。

#### A-ACT-03 新增活动

- **用途/端/认证权限：** 创建科普活动；Web 后台；需 `activity.create`。
- **方法与 URL：** `POST /api/v1/admin/activities`。
- **参数/校验：** Body：`title`、`category`、`start_at`、`end_at`、`location`、`registration_start_at`、`registration_end_at`、`capacity` 必填；`cover_image_path`、`intro`、`notice`、`requires_review`、`speaker`、`publish_status` 可选。校验 `end_at>start_at`、`registration_start_at<registration_end_at`、`registration_end_at<=start_at`、`capacity>0`、分类枚举。
- **业务/数据/并发：** 写入 `activities` 并写日志；关联活动、日志；事务提交，活动列表缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":13,"title":"新科普活动","category":"lecture","publish_status":"draft","capacity":30,"requires_review":true},"request_id":"req_255"}`。
- **失败：** `422` `{"code":42201,"message":"时间或容量规则不合法","data":null,"request_id":"req_256"}`。

#### A-ACT-04 修改活动

- **用途/端/认证权限：** 修改活动内容和容量；Web 后台；需 `activity.update`。
- **方法与 URL：** `PATCH /api/v1/admin/activities/{id}`。
- **参数/校验：** Path：`id`；Body：`title`、`category`、`cover_image_path`、`intro`、`notice`、`start_at`、`end_at`、`location`、`registration_start_at`、`registration_end_at`、`capacity`、`requires_review`、`speaker` 可选，至少一项；未提交字段保持原值；不得提交 `publish_status`（由 `A-ACT-05` 负责）；若修改 `capacity`，新值不得小于当前占用名额；时间字段仍须满足先后约束。
- **业务/数据/并发：** 事务锁定活动行，统计 `pending_review+approved+attended+no_show`；容量小于占用返回 `40908`；更新 `activities` 并写日志；关联活动、报名、日志；提交后缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":1,"capacity":35,"occupied_count":22,"updated":true},"request_id":"req_257"}`。
- **失败：** `409` `{"code":40908,"message":"活动容量不能低于当前已占用名额","data":null,"request_id":"req_258"}`。

#### A-ACT-05 活动发布、下架与草稿状态

- **用途/端/认证权限：** 修改活动后台发布状态；Web 后台；需 `activity.status`。
- **方法与 URL：** `PATCH /api/v1/admin/activities/{id}/status`。
- **参数/校验：** Path：`id`；Body：`publish_status` 必填（`draft|published|offline`）；仅更新发布状态字段，其他活动内容字段保持原值；发布时校验必填内容和时间。
- **业务/数据/并发：** 事务内更新 `activities.publish_status` 并写 `operation_logs`，提交后缓存失效；派生展示状态按时间实时计算，不落库；关联活动、日志；不删除报名记录。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":1,"publish_status":"offline","display_status":"registration_closed"},"request_id":"req_259"}`。
- **失败：** `422` `{"code":42201,"message":"活动必填信息不完整，无法发布","data":null,"request_id":"req_260"}`。

#### A-ACT-06 删除活动

- **用途/端/认证权限：** 软删除活动并保留报名历史；Web 后台；需 `activity.delete`。
- **方法与 URL：** `DELETE /api/v1/admin/activities/{id}`。
- **参数/校验：** Path：`id`；活动存在且未删除。
- **业务/数据/并发：** 置 `deleted_at=now()`，不删除 `activity_registrations`；写日志；关联活动、报名、日志；事务提交，缓存失效；幂等重复删除。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":13,"deleted":true,"registrations_preserved":true},"request_id":"req_261"}`。
- **失败：** `404` `{"code":40401,"message":"活动不存在","data":null,"request_id":"req_262"}`。

#### A-ACT-07 活动报名名单与统计

- **用途/端/认证权限：** 查询活动全部报名名单和汇总统计；Web 后台；需 `activity.registration_view`。
- **方法与 URL：** `GET /api/v1/admin/activities/{id}/registrations`。
- **参数/校验：** Path：`id`；Query：`status`（六种）、`keyword`、`page`、`page_size`。
- **业务/数据/并发：** 返回报名人、学院/学号摘要、电话掩码、报名时间、审核状态、到场结果；返回 `summary`：报名总人数、待审核、已通过、已拒绝、已取消、实际参加、爽约、已占用、剩余名额；关联 `activities`、`activity_registrations`、`users`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"summary":{"registration_total":22,"pending_review":4,"approved":16,"rejected":1,"cancelled":1,"attended":1,"no_show":1,"occupied":22,"remaining":8},"items":[{"id":41,"user_id":12,"user_name":"林知夏","student_staff_no":"20230418","phone":"138****6210","registered_at":"2026-12-14T09:12:00+08:00","status":"approved","status_label":"已通过"}],"pagination":{"page":1,"page_size":20,"total":22,"total_pages":2,"has_more":true}},"request_id":"req_263"}`。
- **失败：** `404` `{"code":40401,"message":"活动不存在","data":null,"request_id":"req_264"}`。

#### A-ACT-08 活动报名审核通过

- **用途/端/认证权限：** 将通过审核的待审核报名置为已通过；Web 后台；需 `activity.review`。
- **方法与 URL：** `POST /api/v1/admin/activity-registrations/{id}/approve`。
- **参数/校验：** Path：`id`；Body：`review_note` 可选（≤1000）；仅 `pending_review` 可处理。
- **业务/数据/并发：** 事务先锁 `activities` 行再锁 `activity_registrations` 行（与 `U-ACT-03/A-ACT-04/09/10/11` 保持统一锁序），置 `approved`，写审核人/时间/意见；名额原本已占用，不改变占用人数；写日志；**核心业务事务提交后**再生成去重 `activity_registration_approved` 通知，通知失败不回滚审核结果；关联活动、报名、日志、通知。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":41,"status":"approved","status_label":"已通过","occupied_count":22},"request_id":"req_265"}`。
- **失败：** `409` `{"code":40901,"message":"仅待审核报名可通过","data":null,"request_id":"req_266"}`。

#### A-ACT-09 活动报名审核拒绝

- **用途/端/认证权限：** 拒绝待审核报名并释放名额；Web 后台；需 `activity.review`。
- **方法与 URL：** `POST /api/v1/admin/activity-registrations/{id}/reject`。
- **参数/校验：** Path：`id`；Body：`review_note` 必填（1～1000）；仅 `pending_review` 可拒绝。
- **业务/数据/并发：** 事务锁定活动行与报名，置 `rejected`、写审核人/时间/原因；状态移出占用集合释放名额；写日志；**核心业务事务提交后**再生成去重 `activity_registration_rejected` 通知，通知失败不回滚拒绝状态；关联活动、报名、日志、通知。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":42,"status":"rejected","status_label":"已拒绝","occupied_count":21,"quota_released":true},"request_id":"req_267"}`。
- **失败：** `422` `{"code":42201,"message":"拒绝原因必填","data":{"errors":{"review_note":["required"]}},"request_id":"req_268"}`。

#### A-ACT-10 后台取消活动报名

- **用途/端/认证权限：** 后台取消报名并释放名额；Web 后台；需 `activity.cancel`。
- **方法与 URL：** `POST /api/v1/admin/activity-registrations/{id}/cancel`。
- **参数/校验：** Path：`id`；Body：`cancel_reason` 必填（1～1000）；仅 `pending_review`、`approved` 可取消。
- **业务/数据/并发：** 事务先锁活动行再锁报名记录，置 `cancelled`、`cancelled_by_type=admin`、管理员 ID、时间、原因；释放名额；写日志；关联活动、报名、日志；终态不可再取消；重复取消幂等。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":41,"status":"cancelled","status_label":"已取消","quota_released":true},"request_id":"req_269"}`。
- **失败：** `409` `{"code":40901,"message":"当前报名状态不可取消","data":null,"request_id":"req_270"}`。

#### A-ACT-11 实际参加或爽约登记

- **用途/端/认证权限：** 活动结束后登记实际参加或爽约；Web 后台；需 `activity.attendance`。
- **方法与 URL：** `POST /api/v1/admin/activity-registrations/{id}/attendance`。
- **参数/校验：** Path：`id`；Body：`result` 必填（`attended|no_show`）、`attendance_note` 可选（≤1000）；当前状态必须 `approved`，且仅活动结束后登记。
- **业务/数据/并发：** 事务固定先锁 `activities` 行再锁 `activity_registrations` 行（与 `U-ACT-03/A-ACT-04/08/09/10` 统一锁序，依次校验活动存在、活动已结束、报名状态为 `approved`），将状态置为 `attended` 或 `no_show`，写 `attendance_recorded_by/at/note`；两者仍属于历史占用状态，不释放名额；写日志；关联 `activities`、`activity_registrations`、`operation_logs`；非法状态 `40901`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":41,"status":"attended","status_label":"已参加","attendance_recorded_at":"2026-12-20T17:00:00+08:00"},"request_id":"req_271"}`。
- **失败：** `409` `{"code":40901,"message":"仅已通过且活动结束后的报名可登记到场","data":null,"request_id":"req_272"}`。

### 7.11 公告管理（6 个）

#### A-ANN-01 公告列表

- **用途/端/认证权限：** 分页查询全部状态公告；Web 后台；需 `announcement.view`。
- **方法与 URL：** `GET /api/v1/admin/announcements`。
- **参数/校验：** Query：`category`、`status`、`keyword`、`page`、`page_size`。
- **业务/数据/并发：** 返回标题、分类、发布机构、置顶、浏览量、发布时间、状态；关联 `announcements`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":3,"title":"关于期末周标本库盘点临时闭馆的通知","category":"closure_notice","publisher":"青麓大学自然标本馆管理办公室","is_pinned":true,"view_count":864,"status":"published","published_at":"2026-12-14T09:30:00+08:00"}],"pagination":{"page":1,"page_size":20,"total":4,"total_pages":1,"has_more":false}},"request_id":"req_273"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看公告","data":null,"request_id":"req_274"}`。

#### A-ANN-02 公告详情

- **用途/端/认证权限：** 查询公告完整内容和状态；Web 后台；需 `announcement.view`。
- **方法与 URL：** `GET /api/v1/admin/announcements/{id}`。
- **参数/校验：** Path：`id`；不存在 `40401`。
- **业务/数据/并发：** 返回全部字段及软删除标记；关联 `announcements`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":3,"title":"关于期末周标本库盘点临时闭馆的通知","category":"closure_notice","content":"公告正文","publisher":"青麓大学自然标本馆管理办公室","is_pinned":true,"status":"published","published_at":"2026-12-14T09:30:00+08:00","view_count":864},"request_id":"req_275"}`。
- **失败：** `404` `{"code":40401,"message":"公告不存在","data":null,"request_id":"req_276"}`。

#### A-ANN-03 新增公告

- **用途/端/认证权限：** 创建草稿或发布公告；Web 后台；需 `announcement.create`。
- **方法与 URL：** `POST /api/v1/admin/announcements`。
- **参数/校验：** Body：`title`、`category`、`content`、`publisher` 必填；`is_pinned` 可选默认 false；`status` 可选默认 draft；`published_at` 在 `status=published` 时可选（缺省当前时间）。分类五种枚举。
- **业务/数据/并发：** 写入 `announcements`、写日志；发布状态必须有 `published_at`；关联公告、日志；事务提交，公共缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":5,"title":"新公告","status":"draft","published_at":null},"request_id":"req_277"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"publisher":["发布机构不能为空"]}},"request_id":"req_278"}`。

#### A-ANN-04 修改公告内容

- **用途/端/认证权限：** 修改公告标题、分类、正文、发布机构和置顶；Web 后台；需 `announcement.update`。
- **方法与 URL：** `PATCH /api/v1/admin/announcements/{id}`。
- **参数/校验：** Path：`id`；Body：`title`、`category`、`content`、`publisher`、`is_pinned` 可选，至少一项；未提交字段保持原值；状态及发布时间修改走 `A-ANN-05`，不得在本接口提交 `status`、`published_at`。
- **业务/数据/并发：** 更新 `announcements` 白名单字段并写日志；关联公告、日志；事务提交，缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":3,"title":"更新后的公告","is_pinned":true,"updated":true},"request_id":"req_279"}`。
- **失败：** `404` `{"code":40401,"message":"公告不存在","data":null,"request_id":"req_280"}`。

#### A-ANN-05 公告发布、撤回或保存草稿

- **用途/端/认证权限：** 修改公告状态；Web 后台；需 `announcement.status`。
- **方法与 URL：** `PATCH /api/v1/admin/announcements/{id}/status`。
- **参数/校验：** Path：`id`；Body：`status` 必填（`draft|published|withdrawn`）、`published_at` 可选（首次发布缺省当前时间）；仅更新公告状态及必要发布时间，其他公告内容字段保持原值。
- **业务/数据/并发：** 发布时确保 `published_at` 非空；撤回保留原发布时间；写日志，公共缓存失效；关联公告、日志；事务提交。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":3,"status":"withdrawn","published_at":"2026-12-14T09:30:00+08:00"},"request_id":"req_281"}`。
- **失败：** `409` `{"code":40901,"message":"当前状态不允许执行该操作","data":null,"request_id":"req_282"}`。

#### A-ANN-06 删除公告

- **用途/端/认证权限：** 软删除公告；Web 后台；需 `announcement.delete`。
- **方法与 URL：** `DELETE /api/v1/admin/announcements/{id}`。
- **参数/校验：** Path：`id`；公告存在。
- **业务/数据/并发：** 事务内设置 `deleted_at=now()` 并写 `operation_logs`，提交后缓存失效；保留历史；若被轮播引用则外键仍可保留目标记录，前台对不可用目标不展示；关联公告、轮播、日志；幂等。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":3,"deleted":true},"request_id":"req_283"}`。
- **失败：** `404` `{"code":40401,"message":"公告不存在","data":null,"request_id":"req_284"}`。

### 7.12 轮播图管理（6 个）

#### A-BAN-01 轮播图列表

- **用途/端/认证权限：** 查询全部轮播图配置；Web 后台；需 `banner.view`。
- **方法与 URL：** `GET /api/v1/admin/banners`。
- **参数/校验：** Query：`is_enabled`、`target_type`、`page`、`page_size`。
- **业务/数据/并发：** 返回标题、图片、类型、目标 ID/摘要、排序、状态；关联 `banners` 与四类目标表；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":1,"title":"主展厅冬季开放预约","image_url":"https://example.test/banner-1.jpg","target_type":"announcement","target_id":3,"sort_order":1,"is_enabled":true}],"pagination":{"page":1,"page_size":20,"total":3,"total_pages":1,"has_more":false}},"request_id":"req_285"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看轮播图","data":null,"request_id":"req_286"}`。

#### A-BAN-02 新增轮播图

- **用途/端/认证权限：** 创建轮播图及类型化目标；Web 后台；需 `banner.create`。
- **方法与 URL：** `POST /api/v1/admin/banners`。
- **参数/校验：** Body：`title`、`image_path`、`target_type` 必填；`target_id` 条件必填（非 `none` 时必填）；`sort_order` 可选（≥0）、`is_enabled` 可选默认 true。`target_type` 仅五种，服务端将 `target_id` 映射到对应可空外键并验证目标存在且未删除。
- **业务/数据/并发：** 写入 `banners`，确保与 `target_type` 匹配的外键唯一非空；写日志；关联轮播及目标表、日志；事务提交，缓存失效。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":4,"title":"新轮播","target_type":"specimen","target_id":8,"sort_order":4,"is_enabled":true},"request_id":"req_287"}`。
- **失败：** `422` `{"code":42208,"message":"跳转类型与目标不合法","data":null,"request_id":"req_288"}`。

#### A-BAN-03 修改轮播图

- **用途/端/认证权限：** 修改轮播图标题、图片、目标和排序；Web 后台；需 `banner.update`。
- **方法与 URL：** `PATCH /api/v1/admin/banners/{id}`。
- **参数/校验：** Path：`id`；Body：`title`、`image_path`、`target_type`、`target_id`、`sort_order` 可选，至少一项；未提交字段保持原值；不得提交 `is_enabled`（由 `A-BAN-04` 负责）；类型/目标匹配校验，不能增加预约页等未定义类型。
- **业务/数据/并发：** 写入前清空无关目标外键并设置对应目标，保证 CHECK 一致；更新 `banners` 内容与目标字段并写日志；启停状态不在此接口修改；关联轮播、目标表、日志；事务提交。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":4,"target_type":"article","target_id":5,"updated":true},"request_id":"req_289"}`。
- **失败：** `404` `{"code":40401,"message":"轮播图不存在","data":null,"request_id":"req_290"}`。

#### A-BAN-04 启用或停用轮播图

- **用途/端/认证权限：** 修改轮播图启停；Web 后台；需 `banner.status`。
- **方法与 URL：** `PATCH /api/v1/admin/banners/{id}/status`。
- **参数/校验：** Path：`id`；Body：`is_enabled` boolean 必填；仅更新该启停字段，其他轮播内容字段保持原值。
- **业务/数据/并发：** 事务内更新 `banners.is_enabled` 并写 `operation_logs`，提交后首页缓存失效；关联轮播、日志；不删除配置。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":1,"is_enabled":false},"request_id":"req_291"}`。
- **失败：** `404` `{"code":40401,"message":"轮播图不存在","data":null,"request_id":"req_292"}`。

#### A-BAN-05 轮播图排序

- **用途/端/认证权限：** 批量调整轮播图排序；Web 后台；需 `banner.sort`。
- **方法与 URL：** `PUT /api/v1/admin/banners/sort`。
- **参数/校验：** Body：`items` array 必填，元素 `{id:int, sort_order:int>=0}`；必须完整覆盖全部未删除轮播图，ID 不重复且均存在（完整替换排序集合）。
- **业务/数据/并发：** 事务内批量更新 `sort_order`，写日志，首页缓存失效；关联 `banners`、`operation_logs`；失败回滚。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"updated_count":3},"request_id":"req_293"}`。
- **失败：** `422` `{"code":42201,"message":"排序参数不合法","data":null,"request_id":"req_294"}`。

#### A-BAN-06 删除轮播图

- **用途/端/认证权限：** 软删除轮播图；Web 后台；需 `banner.delete`。
- **方法与 URL：** `DELETE /api/v1/admin/banners/{id}`。
- **参数/校验：** Path：`id`；存在。
- **业务/数据/并发：** 事务内设置 `deleted_at=now()` 并写 `operation_logs`，提交后首页缓存失效；关联 `banners`、`operation_logs`；幂等。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":4,"deleted":true},"request_id":"req_295"}`。
- **失败：** `404` `{"code":40401,"message":"轮播图不存在","data":null,"request_id":"req_296"}`。

### 7.13 系统配置管理（2 个）

#### A-CFG-01 查询系统配置

- **用途/端/认证权限：** 读取单行场馆配置及提醒配置；Web 后台；需 `system_setting.view`。
- **方法与 URL：** `GET /api/v1/admin/system-settings`。
- **参数/校验：** 无 Path/Query/Body；`system_settings.id=1` 必须存在且可读，运行期缺失或不可读返回 HTTP 503/`50301`。
- **业务/数据/并发：** 返回 `system_settings` 的场馆及预约配置字段（不含系统审计时间），并返回部署环境配置提供的 `reminder_advance_hours` 有效值；`REMINDER_ADVANCE_HOURS` 必须在应用启动/配置校验阶段验证为正整数，缺失或非正整数时明确报错，不静默回退 24 小时，也不归入运行期 `50301`；只读可缓存 5 分钟；关联 `system_settings`。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":1,"museum_name":"青麓校园标本馆","museum_intro":"校园教学科普展馆","opening_hours":"09:00-17:00","closed_day_note":"每周一闭馆维护","address":"生科楼东翼102室","contact_phone":"021-65890124","advance_booking_days":14,"max_reservation_people":15,"reminder_advance_hours":24},"request_id":"req_297"}`。
- **失败：** `503` `{"code":50301,"message":"系统配置初始化异常","data":null,"request_id":"req_298"}`。

#### A-CFG-02 修改系统设置

- **用途/端/认证权限：** 更新 `id=1` 场馆资料、预约提前天数与单次人数上限；Web 后台；需 `system_setting.update`。
- **方法与 URL：** `PUT /api/v1/admin/system-settings`。
- **参数/校验：** Body：`museum_name`、`museum_intro`、`opening_hours`、`closed_day_note`、`address`、`contact_phone`、`advance_booking_days`、`max_reservation_people` 全部必填（完整替换，`closed_day_note` 可为 null）；均对应字段类型；天数与人数必须 `>0`；不能提交 `id`、不能新增行。
- **业务/数据/并发：** 事务内只更新 `system_settings.id=1`，缺失时返回 `50301`，不自动补建；同时写操作日志；关联 `system_settings`、`operation_logs`；提交后配置与预约规则缓存失效；不能物理删除。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":1,"advance_booking_days":14,"max_reservation_people":15,"updated":true},"request_id":"req_299"}`。
- **失败：** `422` `{"code":42201,"message":"参数校验失败","data":{"errors":{"max_reservation_people":["必须大于0"]}},"request_id":"req_300"}`。

### 7.14 通知查询管理（3 个，不提供群发）

#### A-NOT-01 后台通知列表

- **用途/端/认证权限：** 按用户、类型、已读状态查询系统生成通知；Web 后台；需 `notification.view`。
- **方法与 URL：** `GET /api/v1/admin/notifications`。
- **参数/校验：** Query：`user_id`、`notification_type`、`business_type`、`read_status`（`unread|read|all`）、`date_from`、`date_to`、`page`、`page_size`。
- **业务/数据/并发：** 返回通知概要、业务关联、已读时间和创建时间；关联 `notifications`、`users`；只读；无新增/群发接口。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":101,"user_id":12,"notification_type":"borrowing_approved","business_type":"specimen_borrowing","business_id":31,"title":"借用审批通过","read_at":null,"created_at":"2026-12-16T09:50:00+08:00"}],"pagination":{"page":1,"page_size":20,"total":6,"total_pages":1,"has_more":false}},"request_id":"req_303"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看通知","data":null,"request_id":"req_304"}`。

#### A-NOT-02 后台通知详情

- **用途/端/认证权限：** 查询通知完整内容和业务关联；Web 后台；需 `notification.view`。
- **方法与 URL：** `GET /api/v1/admin/notifications/{id}`。
- **参数/校验：** Path：`id`；不存在 `40401`。
- **业务/数据/并发：** 返回正文、类型、业务类型/ID、已读时间、目标是否存在；关联 `notifications` 和对应业务表存在性校验；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":101,"user_id":12,"notification_type":"borrowing_approved","title":"借用审批通过","content":"您的借用申请已转为待借出","business_type":"specimen_borrowing","business_id":31,"target_exists":true,"read_at":null,"created_at":"2026-12-16T09:50:00+08:00"},"request_id":"req_305"}`。
- **失败：** `404` `{"code":40401,"message":"通知不存在","data":null,"request_id":"req_306"}`。

#### A-NOT-03 通知统计查询

- **用途/端/认证权限：** 统计周期内生成、已读、未读和按类型分布；Web 后台；需 `notification.stats`。
- **方法与 URL：** `GET /api/v1/admin/notifications/stats`。
- **参数/校验：** Query：`date_from`、`date_to`（可选，默认近 30 天）。
- **业务/数据/并发：** 聚合 `notifications` 的 total/read/unread 和按 notification_type 数量；只读；不提供发送或批量已读接口。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"total":38,"read":31,"unread":7,"by_type":[{"notification_type":"borrowing_approved","count":6},{"notification_type":"reservation_upcoming","count":12}]},"request_id":"req_307"}`。
- **失败：** `422` `{"code":42201,"message":"日期范围不合法","data":null,"request_id":"req_308"}`。

### 7.15 操作日志（2 个）

#### A-LOG-01 操作日志列表

- **用途/端/认证权限：** 分页筛选登录和业务操作日志；Web 后台；需 `operation_log.view`。
- **方法与 URL：** `GET /api/v1/admin/operation-logs`。
- **参数/校验：** Query：`admin_user_id`、`module`、`action`、`event_type`、`date_from`、`date_to`、`keyword`（账号/摘要）、`page`、`page_size`。
- **业务/数据/并发：** 按 `created_at DESC, id DESC` 返回操作人快照、模块、动作、摘要、目标、IP、时间；关联 `operation_logs`；只读。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"items":[{"id":501,"event_type":"business_operation","actor_account":"A1006","actor_name":"王建国","actor_roles":"借用管理员","module":"borrowing","action":"return","summary":"登记 BRW-20261210-01 部分归还","created_at":"2026-12-15T09:42:18+08:00"}],"pagination":{"page":1,"page_size":20,"total":128,"total_pages":7,"has_more":true}},"request_id":"req_309"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看操作日志","data":null,"request_id":"req_310"}`。

#### A-LOG-02 操作日志详情

- **用途/端/认证权限：** 查看单条审计日志完整详情；Web 后台；需 `operation_log.view`。
- **方法与 URL：** `GET /api/v1/admin/operation-logs/{id}`。
- **参数/校验：** Path：`id`；不存在 `40401`。
- **业务/数据/并发：** 返回所有日志字段及 `detail` JSONB 变更快照、IP、User-Agent；关联 `operation_logs`；只读；不提供更新删除接口。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"id":501,"event_type":"business_operation","actor_account":"A1006","actor_name":"王建国","actor_roles":"借用管理员","module":"borrowing","action":"return","target_type":"specimen_borrowing","target_id":31,"summary":"登记 BRW-20261210-01 部分归还","detail":{"good_quantity":1,"damaged_quantity":1,"lost_quantity":0},"ip_address":"10.16.24.88","user_agent":"Mozilla/5.0","created_at":"2026-12-15T09:42:18+08:00"},"request_id":"req_311"}`。
- **失败：** `404` `{"code":40401,"message":"操作日志不存在","data":null,"request_id":"req_312"}`。

### 7.16 管理后台数据统计（2 个）

#### A-STAT-01 首页仪表盘

- **用途/端/认证权限：** 返回首页运营指标和待办摘要；Web 后台；需 `dashboard.view`。
- **方法与 URL：** `GET /api/v1/admin/dashboard`。
- **参数/校验：** Query：`date_from`、`date_to` 可选（默认近 30 天）。
- **业务/数据/并发：** 聚合标本总数/已发布数、分类数、待审核预约、预约总人数、借用申请单数、当前借出数量、实际借出数量（默认借用数量）、文章数、活动数、注册用户数及待审核/异常待办数；关联 `specimens`、`specimen_categories`、`visit_reservations`、`specimen_borrowings`、`specimen_borrowing_lends`、`science_articles`、`activities`、`users`、`specimen_inventory_anomalies`；只读聚合，缓存 30～60 秒，统计口径见 7.1/第八章。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"specimen_total":2480,"specimen_published":2316,"category_count":6,"pending_reservations":14,"reservation_people_total":328,"borrowing_application_count":48,"borrowing_application_quantity":72,"actual_lent_quantity":64,"current_borrowed_quantity":36,"article_count":38,"activity_count":12,"registered_user_count":1842,"pending_inventory_anomalies":3},"request_id":"req_313"}`。
- **失败：** `403` `{"code":40301,"message":"无权查看仪表盘","data":null,"request_id":"req_314"}`。

#### A-STAT-02 分维度统计查询

- **用途/端/认证权限：** 按标本、预约、借用、活动、用户、内容维度统计；Web 后台；需 `statistics.view`。
- **方法与 URL：** `GET /api/v1/admin/statistics`。
- **参数/校验：** Query：`domain` 必填（`specimens|reservations|borrowings|activities|users|content`）、`date_from`、`date_to`、`group_by` 可选（`day|month|category|status`，按 domain 白名单）。
- **业务/数据/并发：** 
  - `borrowings` 必须同时返回 `application_quantity`（SUM `request_quantity`）、`actual_lent_quantity`（SUM `lends.actual_quantity`）、`application_count`（COUNT 申请记录），并将 `borrow_quantity` 定义为 `actual_lent_quantity`；
  - `reservations` 按日期/月份统计预约数与人数；`specimens` 按分类统计数量与浏览量；`activities` 按月份统计报名人数；`users` 统计注册与身份；`content` 统计文章/公告浏览与收藏；关联相应业务表；只读聚合，可按日期/统计缓存 60 秒。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"domain":"borrowings","date_from":"2026-12-01","date_to":"2026-12-31","metrics":{"application_quantity":72,"actual_lent_quantity":64,"borrow_quantity":64,"application_count":48},"series":[{"period":"2026-12","application_quantity":72,"actual_lent_quantity":64,"application_count":48}]},"request_id":"req_315"}`。
- **失败：** `422` `{"code":42201,"message":"统计维度或分组不合法","data":null,"request_id":"req_316"}`。

### 7.17 公共媒体上传（1 个）

#### A-MEDIA-01 后台上传业务图片

- **用途/端/认证权限：** 为分类、文章、活动、轮播上传图片并返回可保存路径；Web 后台；需 `media.upload`。
- **方法与 URL：** `POST /api/v1/admin/media/images`（`multipart/form-data`）。
- **参数/校验：** Body：`file` file 必填（JPEG/PNG/WebP，≤10 MB，真实 MIME 校验）、`usage` string 必填（`specimen_category|article_cover|activity_cover|banner`）。
- **业务/数据/并发：** 以随机文件名保存到公共图片存储，返回 `image_path` 和 `image_url`，不新增数据库表；写操作日志；创建/修改分类、文章、活动、轮播时只接收本接口返回的路径；失败清理临时文件。
- **成功 200：** `{"code":200,"message":"获取成功","data":{"usage":"article_cover","image_path":"articles/2026/12/random-uuid.jpg","image_url":"https://example.test/articles/2026/12/random-uuid.jpg","mime_type":"image/jpeg","file_size_bytes":328400},"request_id":"req_317"}`。
- **失败：** `422` `{"code":42203,"message":"图片格式或大小不符合要求","data":null,"request_id":"req_318"}`。

## 八、核心业务流程与状态流转

### 8.1 标本借用流程

```text
待审核(pending_review)
  ├─ 审核通过 → 待借出(pending_lend)
  ├─ 审核拒绝 → 已拒绝(rejected)
  └─ 用户撤回/管理员取消 → 已取消(cancelled)
待借出(pending_lend)
  ├─ 实际借出登记 → 借用中(borrowed)
  └─ 管理员取消 → 已取消(cancelled)
借用中(borrowed)
  ├─ 部分归还 → 部分归还(partially_returned)
  └─ 全部归还 → 已归还(returned)
部分归还(partially_returned)
  ├─ 继续部分归还 → 部分归还
  └─ 剩余全部归还 → 已归还
```

- 申请提交：`U-BRW-01`，只创建申请，不扣库存。
- 审核：`A-BRW-04/05`，通过只进入 `pending_lend`。
- 实际借出：`A-BRW-07`，必须满足 `0 < actual_quantity <= request_quantity` 且不超过当前 `available_quantity`；同一申请仅一条借出记录。
- 归还验收：`A-BRW-08`，每次各自登记完好/损坏/丢失，合计不得超过剩余未还；损坏生成待修复异常、丢失生成已登记异常。
- 逾期不是状态：当状态为 `borrowed/partially_returned`、当前日期晚于 `expected_return_date` 且剩余未还大于 0 时，由响应中的 `is_overdue` 派生。
- 归还全部完成后产生 `return_completed` 通知；每笔业务同类通知只生成一次。

### 8.2 参观预约流程

```text
待审核(pending_review) ──通过──→ 已通过(approved) ──到馆登记──→ 已完成(completed)
   │                                  │
   ├──拒绝──→ 已拒绝(rejected)         └──取消──→ 已取消(cancelled)
   └──用户/管理员取消──→ 已取消
```

- 提交预约 `U-VIS-04` 立即占用名额，状态 `pending_review`；`pending_review`、`approved` 计入占用，拒绝、取消不计入。
- 审核通过 `A-VIS-03` 保留名额；拒绝 `A-VIS-04` 释放名额。
- 用户取消 `U-VIS-08` 或管理员取消 `A-VIS-05` 释放名额；已完成不可取消。
- 到馆登记 `A-VIS-06` 将状态更新为 `completed` 并保存 `arrival_result`：`attended` 时 `1 <= actual_attendee_count <= party_size`，`no_show` 时 `actual_attendee_count=0`。
- 预约保存时段名称与起止时间快照；名额按具体日期+时段实时汇总，不新增每日名额表。
- 预约提交 `U-VIS-04`、时段修改 `A-VIS-09`、时段启停 `A-VIS-10`、闭馆日期新增/解除 `A-VIS-12/13` 统一以 `visit_time_slots` 行作为并发锁对象；只在对应时段被停用后拒绝新预约，不停用或删除已有预约。
- 修改时段容量时，新容量不得低于受影响未来日期中任一天 `pending_review/approved` 预约的 `party_size` 合计；不满足返回 `40910` 并回滚。新增或解除闭馆日期时，目标日期存在有效预约则返回 `40911` 并回滚。
- 闭馆日期维护涉及多条时段记录时，必须按 `visit_time_slots.id` 升序锁定；所有检查与写入处于同一事务。已有预约的时段名称和时间快照不因时段配置修改而变化。

### 8.3 科普活动报名流程

```text
待审核(pending_review) ──通过──→ 已通过(approved) ──活动结束登记──→ 已参加(attended) / 已爽约(no_show)
   │                                  │
   ├──拒绝──→ 已拒绝(rejected)         └──取消──→ 已取消(cancelled)
   └──用户/管理员取消──→ 已取消
```

- 提交报名 `U-ACT-03` 即占名额；无需审核直接 `approved`，需审核为 `pending_review`；同一用户同活动只允许一条记录。
- 占用名额状态：`pending_review`、`approved`、`attended`、`no_show`；`rejected`、`cancelled` 不占用。
- 审核通过 `A-ACT-08` 不改变占用数；拒绝 `A-ACT-09` 与取消 `A-ACT-10` 释放名额。
- 到场登记 `A-ACT-11` 将 `approved` 改为 `attended/no_show`，仍作为历史占用，不释放名额；活动容量调整不得低于当前占用数。
- `attended`、`no_show` 分别是实际参加人数、爽约人数统计口径，不等同历史报名总人数。

### 8.4 库存变化与异常处理

| 业务动作 | total | available | borrowed | abnormal_pending |
|---|---:|---:|---:|---:|
| 正常入库/盘盈补增 N | +N | +N | — | — |
| 盘亏核减 N | -N | -N | — | — |
| 转入待修复 N | — | -N | — | +N |
| 实际借出 N | — | -N | +N | — |
| 完好归还 N | — | +N | -N | — |
| 损坏归还 N | — | — | -N | +N |
| 丢失登记 N | -N | — | -N | — |
| 修复完成 N | — | +N | — | -N |
| 报废核销 N | -N | — | — | -N |

- 库存四项始终保持 `total_quantity = available_quantity + borrowed_quantity + abnormal_pending_quantity`。
- 一次库存操作必须记录该操作涉及的完整指标流水组，每行只对应一个 `balance_type`；同组共享 `operation_no` 和业务关联字段。
- 流水唯一约束 `uq_inventory_logs_operation_balance(operation_no, balance_type)` 只防重复指标，不替代完整性校验；服务层提交前校验组合并整体回滚。
- 损坏归还后为 `damaged+pending_repair`，修复成功为 `damaged+repaired`，无法修复为 `damaged+scrapped`；丢失为 `lost+registered`，只登记不计入异常待处理。
- 一次混合归还（同时含完好/损坏/丢失）时，为避免同组重复 `balance_type`，按三个变动类型分别生成 `operation_no` 的完整流水组，共享同一 `borrowing_return_id`，全部处于同一数据库事务。

### 8.5 权限与超级管理员保护

- `super_admin` 固定全部核心系统权限，不能通过 `A-RBAC-10` 移除；其他四类角色可按权限矩阵调整。
- 只有状态有效且通过 `admin_user_roles`、`roles.code='super_admin'` 实际拥有超级管理员角色的账号，才能调用 `A-RBAC-03` 创建管理员、`A-RBAC-10` 调整角色权限矩阵；`admin_user.create`、`role.update_permission` 仅作超级管理员专属标记，不通过权限矩阵授予其他角色，其他角色即使持有相同权限码也返回 `40303`。
- `A-RBAC-03` 在创建管理员并分配 `super_admin` 角色时，必须使用 `super_admin` 角色保护锁和统一锁顺序，校验调整后仍至少保留一名有效超级管理员；`A-RBAC-10` 仅允许调整除 `super_admin` 外的四类角色权限。
- `A-RBAC-03/05/07/10` 事务必须先锁 `super_admin` 角色行（`A-RBAC-03` 在分配 `super_admin` 角色时执行），随后按角色、权限、管理员 id 升序锁定，再校验至少一名有效超级管理员，最后写入并提交。
- 禁止创建/删除后台角色的 API；不提供角色 CRUD 新增删除接口。

### 8.6 通知事件流程

- 预约审核通过/拒绝：由 `A-VIS-03/04` 核心业务事务提交后生成；预约临近：提前 `reminder_advance_hours` 由 Scheduler 扫描生成一次，禁止普通详情 GET 触发。
- 借用审核通过/拒绝：由 `A-BRW-04/05` 核心业务事务提交后生成；借用到期：提前 `reminder_advance_hours` 由 Scheduler 扫描生成一次；首次逾期：由 Scheduler 确认逾期后首次使用独立类型 `borrowing_overdue_first` 生成一次，不重复。
- 归还完成：由 `A-BRW-08` 全部归还后生成；活动报名审核通过/拒绝：由 `A-ACT-08/09` 生成；活动开始前：提前 `reminder_advance_hours` 由 Scheduler 扫描生成一次，禁止普通详情 GET 触发。
- 所有通知以 `dedup_key` 唯一去重，仅站内通知，不调用微信订阅消息，不提供后台发送接口。
- 通知生成均发生在核心业务事务成功提交之后；通知失败不回滚预约、借用、归还、审核、报名等已提交业务，也不修改业务主状态；失败需记录运行日志/失败任务并支持重试，重试继续用 `dedup_key` 防重。

---

## 九、分页、筛选、排序和文件上传规范

- 列表接口统一支持 `page`、`page_size`，响应统一 `pagination`。
- 状态筛选遵循各模块枚举；不作任意字符串模糊匹配；日期范围参数闭区间；时间戳输出带时区。
- 排序字段仅在接口白名单内；`specimens` 热门排序为 `view_count DESC, favorite_count DESC, id ASC`；文章/活动/公告默认按业务时间倒序。
- 公开图片通过媒体上传接口获取路径后写入对应表字段；借用证明附件为私有文件，通过 `U-BRW-02/03` 管理，后台通过 `A-BRW-03` 获取 10 分钟签名 URL。
- 数据库只保存路径和元数据；文件名随机化；禁止路径穿越；上传扩展名校验之外必须校验真实 MIME 和大小。
- 上传限制：借用证明仅 PDF/JPEG/PNG、单文件 ≤10 MB；公共业务图片 JPEG/PNG/WebP、单文件 ≤10 MB；超出返回 `42203`。

---

## 十、幂等性、事务和并发控制设计

### 10.1 幂等控制

- **支持 `Idempotency-Key` 的关键写接口：** 预约提交 `U-VIS-04`、活动报名 `U-ACT-03`、借用提交 `U-BRW-01`、实际借出 `A-BRW-07`、归还验收 `A-BRW-08`、库存入库 `A-INV-03`、库存调整 `A-INV-04`、异常修复/报废 `A-INV-08/09`。
- **统一作用域：** `调用主体类型 + 调用主体ID + HTTP 方法 + 请求路径 + Idempotency-Key`。普通用户调用时主体类型为 `user`，后台管理员调用时主体类型为 `admin`；不同主体即使使用同一幂等键和同一路径也互不影响。
- **相同请求：** 同一调用主体、同一接口、同一幂等键且请求体相同，重复请求必须返回第一次成功执行的业务结果，不得再次扣减库存、占用/释放名额或重复写业务记录。
- **相同键不同请求体：** 返回 HTTP `409`，业务码 `40902`，不执行第二次业务操作。
- **并发重复请求与异常保护（Fail-Closed）：** 服务层需在业务执行前对幂等键做原子占位/加锁；并发的相同请求不得同时进入核心业务事务，后到请求等待首个请求完成后返回其已保存结果，或若仍处于处理中返回 `40902` 提示稍后查询，不得重复执行业务。必须严格区分**明确回滚**与**提交结果不确定**：仅当业务事务明确失败回滚时，才释放处理中占位并允许客户端以同键重试；若发生 `DB::commit()` 异常/断连等提交结果不确定情形，**严禁释放处理中标记**（后续同键请求返回 `40902` 提示查询结果，防止重复写入）。若幂等存储不可用、跨代覆盖连续性无法证明或读写异常，统一执行 **Fail-Closed** 返回 HTTP `500`/业务码 `50001`，禁止降级跳过幂等校验。
- **与业务事务关系：** 幂等占位在业务事务之前完成；核心业务事务提交成功后保存最终结果快照与 HTTP 状态/业务码（建议保留 24 小时）；业务事务失败不得保存成功快照。幂等记录存储由第五/六阶段确定（缓存/专用幂等存储等），**不新增业务表，不修改 31 张业务表**。
- **自然幂等操作：** 收藏/取消收藏、通知已读、取消操作按自然幂等处理；数据库唯一约束和状态条件作为第二道防线。

### 10.2 关键事务边界

| 操作 | 同事务内容 | 并发保护 |
|---|---|---|
| `U-VIS-04` 提交预约 | 先锁 `system_settings.id=1` 协调锁再锁目标时段行，校验启用、闭馆、规则、重复和名额，写预约和时段快照 | `system_settings.id=1` → 目标 `visit_time_slots` 行 + 有效预约部分唯一索引 |
| `A-VIS-03/04/05` 预约状态 | 锁预约，更新状态/审核/取消字段；通知不进入业务事务，提交后按 11.2 生成 | 预约行锁 + 条件状态校验 |
| `A-VIS-06` 到馆登记 | 更新预约状态为 completed、到馆结果/人数/经办信息 | 预约行锁 + 状态校验；实际人数服务层规则 |
| `A-VIS-08` 新增时段 | 先锁 `system_settings.id=1` 协调锁，校验时间/容量并写入时段与日志 | `system_settings.id=1` 协调锁，与预约提交/闭馆维护串行化 |
| `A-VIS-09` 时段配置修改 | 先锁 `system_settings.id=1` 再锁时段行；按受影响的未来日期汇总有效占用并校验新容量，再更新时段配置，不改预约快照 | `system_settings.id=1` → 目标 `visit_time_slots` 行 |
| `A-VIS-10` 时段启停 | 先锁 `system_settings.id=1` 再锁时段行并检查有效预约，更新 `is_enabled`；停用后保留既有预约但拒绝新预约 | `system_settings.id=1` → 目标 `visit_time_slots` 行 |
| `A-VIS-12/13` 闭馆日期新增/解除 | 先锁 `system_settings.id=1`，再按 `visit_time_slots.id` 升序锁定相关时段，检查目标日期有效预约后再写入或软删除；冲突返回 `40911` | `system_settings.id=1` → 多时段按 id 升序锁定，与预约提交/时段维护串行化 |
| `U-ACT-03` 活动报名 | 锁活动、统计占用状态、校验容量/唯一、写报名 | `activities` 行锁 + `(activity_id,user_id)` 唯一 |
| `A-ACT-07/08/09/10/11` | 报名审核/取消/到场历史；`A-ACT-08/09/10/11` 统一先锁 `activities` 再锁 `activity_registrations`；通知不进入业务事务，提交后按 11.2 生成 | `activities` 行锁 → `activity_registrations` 行锁 + 条件状态；容量不得低于占用 |
| `U-BRW-01` 借用提交 | 锁标本校验可借及数量，写申请 | 标本行锁 + 请求校验 |
| `A-BRW-07` 实际借出 | 写借出记录、改申请状态、更新库存四计数、写两条流水、写日志 | 申请行锁→标本行锁；`borrowing_id` 唯一 |
| `A-BRW-08` 归还验收 | 写归还、更新库存、生成异常、写对应流水组、改申请状态；通知在提交后生成 | 申请行锁→标本行锁；剩余量事务校验；幂等键 |
| `A-INV-03/04` 入库/调整 | 更新库存、写完整流水组/异常、日志 | 标本行锁 + 库存恒等式 + 幂等键 |
| `A-INV-08/09` 修复/报废 | 更新异常状态、库存、写流水组、日志 | 异常行锁→标本行锁；状态 CHECK |
| `A-RBAC-03/05/07/10` 管理员创建/权限/角色 | 锁定 `super_admin` 角色及关联管理员/角色/权限，校验后更新；`A-RBAC-03` 仅在分配 `super_admin` 时纳入保护 | 统一锁顺序 + 至少一名有效超级管理员 |

### 10.3 并发保护汇总

- 名额/活动容量：采用活动或时段行锁 + 聚合占用状态 + 唯一约束，不维护无锁人数计数器。
- 预约与闭馆日期：预约提交、时段新增/配置修改/启停、闭馆日期新增/解除统一按 `system_settings.id=1`（协调锁）→ 相关 `visit_time_slots` 行（多时段按 `id ASC`）顺序锁定，详见 10.4。
- 库存：标本行锁 + 四计数 CHECK + 流水组合完整校验 + 事务回滚。
- 浏览量：登录用户/游客稳定访客键 + 30 分钟缓存占位 + 原子递增，见 `U-SP-04`、`U-ART-03`。
- 超级管理员保护：固定 `super_admin` 角色行锁串行化全部保护性操作，禁止只锁目标管理员。
- 任何事务失败均不得留下“库存已改但流水缺失”“部分流水已写”“名额已占但报名未建”等半完成状态。

### 10.4 预约时段、闭馆日期统一并发锁定

预约提交、时段新增/配置修改/启停、闭馆日期新增与解除必须采用以下统一锁定策略，不得只依赖事务隔离级别或普通查询：

1. **统一锁定顺序：** `system_settings.id=1`（协调锁）→ 相关 `visit_time_slots` 记录（多条按 `id ASC`）。引入协调锁可使 `A-VIS-08` 新增时段与闭馆维护、预约提交严格串行化，杜绝新时段绕过并发检查。
2. **单时段与新增时段操作：** `A-VIS-08` 新增时段先锁 `system_settings.id=1`；`U-VIS-04` 提交预约、`A-VIS-09` 修改时段、`A-VIS-10` 启停时段均在事务开始时先锁 `system_settings.id=1`，再对目标 `visit_time_slots` 行加排他锁。
3. **闭馆日期操作：** `A-VIS-12` 新增闭馆日期、`A-VIS-13` 解除闭馆日期时，必须在事务内先锁 `system_settings.id=1`，再按 `visit_time_slots.id ASC` 锁定全部相关时段记录；未来若涉及多时段批量操作，同样按 `system_settings.id=1` → `visit_time_slots.id ASC` 锁定，避免死锁。
4. **预约提交流程：** 锁 `system_settings.id=1` → 锁定目标时段行 → 检查时段启用、日期窗口、闭馆日期 → 汇总该日期该时段 `pending_review + approved` 的 `party_size` → 校验剩余名额 → 写入预约快照。闭馆或超出日期窗口返回 `42204`，时段停用返回 `40901`，名额不足返回 `40904`。
5. **时段修改流程：** 锁 `system_settings.id=1` → 锁定时段行 → 若调整容量，按未来受影响日期分别汇总 `pending_review + approved` 的 `party_size`，新容量不得低于任意日期的占用人数，否则返回 `40910` → 更新时段配置。预约快照字段不修改。
6. **时段启停流程：** 锁 `system_settings.id=1` → 锁定时段行 → 检查有效预约 → 更新 `is_enabled`；停用允许保留已创建的预约，但停用后新提交预约返回 `40901`。
7. **闭馆日期新增流程：** 锁 `system_settings.id=1` → 按 id 升序锁定时段行 → 检查目标日期是否存在 `pending_review/approved` 预约 → 存在则 HTTP `409`/业务码 `40911` 并回滚；不存在才写入 `visit_closed_dates`。
8. **闭馆日期解除流程：** 锁 `system_settings.id=1` → 按 id 升序锁定时段行 → 检查目标日期有效预约 → 存在返回 `40911`；否则软删除闭馆记录。
9. 所有检查和修改必须在同一数据库事务内完成；事务提交后失效相关预约规则缓存。

---

## 十一、操作日志与站内通知设计

### 11.1 操作日志

- 所有后台写接口在业务成功后记录 `operation_logs`：操作人 ID（可空）、账号快照、姓名/角色快照、事件类型、模块、动作、业务对象类型/ID、摘要、`detail` JSONB、IP、User-Agent、时间。
- 登录成功、登录失败、退出登录使用 `login_success`、`login_failed`、`logout`，其他使用 `business_operation`。
- 登录失败允许 `admin_user_id=NULL`，通过 `actor_account` 保留账号快照；除登录失败外必须有管理员 ID。
- 操作日志只追加，不提供修改/删除接口，不随业务表软删除而删除。
- 查询接口：`A-LOG-01` 列表、`A-LOG-02` 详情；不返回数据库连接信息或密码等敏感内容。

### 11.2 站内通知

| 通知类型 | 业务触发接口 | 业务关联 |
|---|---|---|
| `reservation_approved` / `reservation_rejected` | `A-VIS-03/04` | `visit_reservation_id` |
| `reservation_upcoming` | 预约开始前 `reminder_advance_hours`（部署模板默认 24 小时）由后端 Scheduler 扫描/补偿任务生成；禁止普通详情 GET 生成 | `visit_reservation_id` |
| `borrowing_approved` / `borrowing_rejected` | `A-BRW-04/05` | `specimen_borrowing_id` |
| `borrowing_due` | 预计归还前 `reminder_advance_hours`（部署模板默认 24 小时）由后端 Scheduler 扫描/补偿任务生成；禁止普通详情 GET 生成 | `specimen_borrowing_id` |
| `borrowing_overdue_first` | 首次确认逾期 | `specimen_borrowing_id` |
| `return_completed` | `A-BRW-08` 状态变为已归还 | `specimen_borrowing_id` |
| `activity_registration_approved` / `rejected` | `A-ACT-08/09` | `activity_registration_id` |
| `activity_upcoming` | 活动开始前 `reminder_advance_hours`（部署模板默认 24 小时）由后端 Scheduler 扫描/补偿任务生成；禁止普通详情 GET 生成 | `activity_registration_id` |

- 同一用户、同一业务、同一通知类型只生成一条；`dedup_key` 唯一约束兜底；首次逾期不每日重复。
- 通知只读查询和已读接口：`U-NOT-01` 至 `U-NOT-05`，后台查询 `A-NOT-01` 至 `A-NOT-03`；无发送/群发/订阅消息接口。
- 提醒提前小时数由环境项 `REMINDER_ADVANCE_HOURS` 统一提供，部署配置模板默认 24 小时，实际运行环境须为正整数并在启动/配置校验阶段验证；后台不提供动态修改接口。预约临近、借用到期、活动开始前提醒统一由后端 Scheduler 扫描与补偿任务生成，禁止普通详情 GET 接口生成定时提醒通知；逾期标签实时派生，不强依赖每日定时改业务状态。
- **通知事务边界：** 所有业务通知（预约审核结果、借用审核结果、归还完成、活动报名审核结果等）必须在核心业务事务成功提交后生成；通知生成失败不得回滚已经提交的预约、借用、归还、审核、报名或库存变更，也不得改变业务主状态，核心接口仍返回业务成功结果。
- **失败补偿与重试：** 通知生成失败应记录到应用运行日志/失败任务记录并支持重试，具体任务与存储实现留待第五、六阶段；不得新增业务表。重试或重复投递时使用 `dedup_key` 去重，首次逾期提醒使用独立类型 `borrowing_overdue_first`，同一业务同类通知只生成一次。

---

## 十二、API 与数据库实体映射

### 12.1 31 张表与主要接口映射

| 表名 | 主要 API/职责 |
|---|---|
| `users` | `U-AUTH-01/02`、`U-USER-01`~`05`、`A-USR-01`~`04` |
| `admin_users` | `A-AUTH-01`~`04`、`A-RBAC-01`~`07`、各后台审核/经办接口、`A-LOG-*` |
| `roles` | `A-RBAC-08`~`10`；固定五角色、保护锁对象 |
| `permissions` | `A-RBAC-10/11` |
| `admin_user_roles` | `A-RBAC-01/02/03/05/07` |
| `role_permission` | `A-RBAC-09/10`、`A-AUTH-03` |
| `specimen_categories` | `U-SP-01`、`A-SCAT-01`~`05`、`A-MEDIA-01` |
| `specimens` | `U-SP-02`~`04`、`U-BRW-01`、`A-SP-01`~`06`、`A-INV-*` |
| `specimen_images` | `U-SP-04`、`A-SP-07`~`09`、`A-MEDIA-01` |
| `specimen_favorites` | `U-SP-02/04/05/06/07` |
| `specimen_browse_histories` | `U-SP-04/08/09` |
| `specimen_inventory_anomalies` | `A-INV-04/06/07/08/09`、`U-BRW-05` |
| `specimen_inventory_logs` | `A-INV-03/04/05/08/09`、`A-BRW-07/08`、`U-BRW-05` |
| `visit_time_slots` | `U-VIS-03/04`、`A-VIS-07`~`10` |
| `visit_closed_dates` | `U-VIS-02/03/04`、`A-VIS-11`~`13` |
| `visit_reservations` | `U-VIS-04`~`08`、`A-VIS-01`~`06`、通知/统计 |
| `specimen_borrowings` | `U-BRW-01/04/05/06`、`A-BRW-01`~`08`、通知/统计 |
| `specimen_borrowing_attachments` | `U-BRW-02/03/05`、`A-BRW-02/03` |
| `specimen_borrowing_lends` | `U-BRW-04/05`、`A-BRW-07`、统计 |
| `specimen_borrowing_returns` | `U-BRW-05`、`A-BRW-08`、异常/流水 |
| `science_article_categories` | `U-ART-01`、`A-ART-01`~`04` |
| `science_articles` | `U-ART-02`~`05`、`A-ART-05`~`11`、`U-PUB-01`、统计 |
| `science_article_favorites` | `U-ART-04/05`、`U-SP-07`、`A-ART-11` |
| `science_article_browse_histories` | `U-ART-03`、`U-SP-08/09` |
| `activities` | `U-ACT-01`~`03`、`A-ACT-01`~`06`、`U-PUB-01`、统计 |
| `activity_registrations` | `U-ACT-03`~`06`、`A-ACT-07`~`11`、通知/统计 |
| `announcements` | `U-PUB-01`、`U-ANN-01/02`、`A-ANN-01`~`06`、统计 |
| `banners` | `U-PUB-01/02`、`A-BAN-01`~`06`、`A-MEDIA-01` |
| `notifications` | `U-NOT-01`~`05`、`A-NOT-01`~`03`、各业务事件生成 |
| `operation_logs` | 所有后台写接口、`A-AUTH-01/02`、`A-LOG-01/02` |
| `system_settings` | `U-PUB-03`、`U-VIS-01/02/04`、`A-CFG-01/02`、`A-STAT-01/02` |

### 12.2 字段与约束使用确认

- API 字段名与数据字典一致；不新增 `specimen_borrowing_items`、每日名额表、报名名额流水表、浏览量事件表、通知群发表、协议表。
- 状态编码与 `CHECK` 枚举一致：借用、预约、活动报名、库存异常、文章/活动/公告、轮播目标等均使用数据库既有编码。
- `U-SP-04`、`U-ART-03` 的 `view_count` 写入 `specimens.view_count` / `science_articles.view_count`；`U-SP-08`、`U-SP-09` 操作两张最近浏览表；两者不互相替代。
- `U-SP-07`、`U-ART-04/05` 使用 `specimen_favorites`、`science_article_favorites` 唯一组合约束。
- 通知 `dedup_key`、实际借出唯一 `borrowing_id`、预约部分唯一、活动报名组合唯一均作为接口实现约束。
- `A-RBAC-10` 的权限批量更新使用 `role_permission`；不新增角色新增/删除接口。

---

## 十三、已确认业务规则落实情况

| 规则 | API 落实位置 | 落实方式 |
|---|---|---|
| 7.1 借用统计三指标 | `A-STAT-01`、`A-STAT-02`、`A-BRW-01` | 同时返回申请数量、实际借出数量、申请单数；`borrow_quantity=actual_lent_quantity` |
| 7.2 提醒提前 24 小时、部署配置、去重 | `A-CFG-01`、`U-PUB-03`、`U-VIS-01`、`U-NOT-*`、各业务事件 | 默认 24 小时，由部署环境配置统一提供，后台只读不提供在线修改；配置缺失/格式错误启动报错；同类业务/类型 `dedup_key` 唯一；首次逾期只一次 |
| 7.3 浏览量统计与 30 分钟去重 | `U-SP-04`、`U-ART-03`、`U-SP-02`、`U-SP-08/09` | 登录/游客均计内容累计视图；稳定访客键+30 分钟缓存去重；游客不写浏览历史；热门按浏览量、收藏数次级；不新增事件表 |
| 7.4 用户身份编码映射 | `U-USER-01/02`、`A-USR-01/02` | `student→学生`、`teacher→教师`、`other_campus→校外人员`，同时返回编码与中文 |
| 7.5 协议/隐私静态维护 | 本 API 范围说明与第六章无协议接口 | 前端静态页面维护，不设计后台动态协议接口或数据库表 |
| 7.6 实际到馆人数边界 | `A-VIS-06`、`U-VIS-06/07` | 已完成状态 `attended` 时 `1..party_size`，`no_show` 时为 0；超限返回 `42206` |

---

## 十四、技术实现注意事项

### 14.1 API、服务与数据库职责

- API 层：接收请求、统一参数验证、认证、权限检查、调用服务、统一响应结构与错误码、生成 `request_id`。
- Service 层：负责状态机、事务边界、行锁顺序、库存/名额计算、幂等键、通知去重、访客浏览量缓存逻辑。
- 数据库层：主键、外键、唯一/部分唯一索引、CHECK 约束、事务回滚；不把跨表并发规则伪装成单个 CHECK。

### 14.2 缓存与失效

- 游客稳定访客标识：客户端生成 UUID，或服务端首次签发并返回；缓存键由内容类型、内容 ID、访客键组成，TTL 30 分钟。
- 登录用户内容浏览量缓存同样 30 分钟；个人最近浏览写 `specimen_browse_histories` / `science_article_browse_histories`。
- 首页聚合、分类、文章/活动/公告列表可缓存 60 秒；后台对应内容发布、修改、下架、删除、分类变更时失效。
- 验证码缓存 TTL 5 分钟并限制重发；幂等键缓存建议 24 小时；用户未读数可短缓存并在已读时失效。
- 任何缓存失败不应破坏库存/名额数据库事务；浏览量缓存采用先占位后原子计数，需处理异常并避免重复计数。

### 14.3 定时任务与 Scheduler 扫描

- 预约临近、借用到期、活动开始前提醒：按部署配置 `reminder_advance_hours`（模板默认 24 小时）统一由后端 Scheduler 扫描与补偿任务生成；禁止普通详情 GET 接口生成定时提醒通知，`dedup_key` 保证只一次。
- 首次逾期提醒：扫描借用状态为 `borrowed/partially_returned`、超过预计归还日期且剩余未还>0，首次生成 `borrowing_overdue_first`，不每日重复。
- 逾期标签始终由日期与剩余未还实时计算，不依赖定时任务修改业务状态。
- 提醒配置由环境项 `REMINDER_ADVANCE_HOURS` 提供并统一为 `reminder_advance_hours`（不在 `system_settings` 表中），启动/配置校验阶段统一校验；所有提醒任务读取同一配置，配置缺失或非正整数时应用启动/配置校验明确失败，不静默回退 24 小时，也不归入运行期 `50301`；本期不支持后台在线修改。

### 14.4 文件与统计实现

- 私有借用附件通过鉴权下载接口或短期签名 URL 返回；公共封面/图集通过公共存储访问。
- 统计接口实时聚合为主；30～60 秒缓存可接受，不得修改业务表保存无依据的冗余计数（除 `view_count` 等既定字段）。
- 借用“默认借用数量”统一取实际借出数量；保留申请数量和申请单数用于不同报表，避免混淆。

---

## 十五、问题清单与后续开发注意事项

### 15.1 需求功能覆盖检查

| 正式需求模块 | 对应 API 分组 | 覆盖情况 |
|---|---|---|
| 小程序首页/标本/收藏/浏览 | `U-PUB-01/02`、`U-SP-01`~`09` | 完整覆盖 |
| 小程序预约 | `U-VIS-01`~`08` | 完整覆盖 |
| 小程序借用 | `U-BRW-01`~`06`、`U-SP-02`（borrowable） | 完整覆盖 |
| 小程序科普文章 | `U-ART-01`~`05`、`U-SP-07/08/09` | 完整覆盖 |
| 小程序活动 | `U-ACT-01`~`06` | 完整覆盖 |
| 小程序公告/轮播 | `U-ANN-01/02`、`U-PUB-01/02` | 完整覆盖 |
| 小程序个人中心/手机绑定/通知 | `U-AUTH-*`、`U-USER-*`、`U-NOT-*`、`U-SP-07/08/09` | 完整覆盖 |
| 后台登录、管理员与权限 | `A-AUTH-*`、`A-RBAC-01`~`11` | 完整覆盖且固定五角色 |
| 后台用户管理 | `A-USR-01`~`04` | 完整覆盖 |
| 后台标本分类/标本管理 | `A-SCAT-01`~`05`、`A-SP-01`~`09`、`A-MEDIA-01` | 完整覆盖 |
| 后台库存管理 | `A-INV-01`~`09` | 完整覆盖 |
| 后台预约管理 | `A-VIS-01`~`13` | 完整覆盖 |
| 后台借阅管理 | `A-BRW-01`~`08` | 完整覆盖 |
| 后台文章/活动/公告/轮播 | `A-ART-*`、`A-ACT-*`、`A-ANN-*`、`A-BAN-*`、`A-MEDIA-01` | 完整覆盖 |
| 后台系统设置/日志/统计 | `A-CFG-*`、`A-NOT-*`、`A-LOG-*`、`A-STAT-*` | 完整覆盖 |

### 15.2 数据库一致性检查

- 所称 31 张表全部在接口映射中出现，无新增业务表；`personal_access_tokens` 仅作 Sanctum 支撑表。
- 状态编码与数据字典一致：`pending_review/pending_lend/borrowed/partially_returned/returned/rejected/cancelled`、`pending_repair/repaired/scrapped/registered`、五种预约状态、六种活动报名状态等。
- `specimen_inventory_logs` 的 `after_quantity = before_quantity + quantity_delta`、`(operation_no,balance_type)` 唯一、全指标流水组合完整性均在接口业务处理中明确。
- `specimens` 四计数恒等式、`activities.capacity` 与占用人数、预约部分唯一、`specimen_borrowing_lends.borrowing_id` 唯一均已在接口校验/并发设计中体现。
- 没有通过 API 增加数据库不存在的字段；`X-Visitor-Id`、`Idempotency-Key`、配置项 `reminder_advance_hours` 为协议/应用配置，不是新增数据库列。

### 15.3 权限、异常与并发检查

- 小程序个人资源均校验归属；后台端点均绑定权限码；管理员与普通用户 Token 能力隔离。
- 重复提交由 `Idempotency-Key` 与数据库唯一约束双重保护；并发预约/报名/库存由行锁和状态条件保护。
- 事务失败回滚覆盖库存、流水、借出、归还、异常、名额与业务状态；通知在核心事务提交后生成，通知失败不回滚业务或改变业务状态。
- 预约并发检查覆盖预约提交、时段容量修改、时段启停和闭馆日期维护：统一锁定 `visit_time_slots`，容量收缩不得低于受影响未来日期的有效占用人次（`40910`），闭馆日期冲突返回 `40911`，多时段按 `id` 升序锁定。
- 超级管理员保护采用固定角色行锁及统一锁定顺序；`A-RBAC-03` 与 `A-RBAC-10` 仅实际 `super_admin` 角色可调用，不能仅凭可配置权限码授权，未新增保护表。

### 15.4 后续技术实现注意事项

1. **提醒时间配置：** 已确定采用部署环境配置方案，默认业务规则为提前 24 小时。配置缺失或格式错误必须在配置加载/启动校验阶段明确报错；后台只读展示有效值，不提供在线修改接口；后续若需要在线调整，必须另行经过需求与数据库设计变更流程。
2. **第三方环境配置：** 微信 `code` 换取 `openid` 需要小程序 AppID/Secret 环境配置；短信服务在生产环境需要真实通道，演示环境使用测试码；这些属于部署配置，不改变接口字段。
3. **运行任务与缓存可靠性：** 预约临近、借用到期、首次逾期、活动开始提醒统一由后端 Scheduler 扫描与补偿任务负责，并配合唯一去重键；禁止普通详情 GET 接口生成定时提醒通知；缓存需配置持久化或可接受重建策略。

### 15.5 接口数量与最终结论

- 普通用户端接口：**51 个**。
- Web 管理后台接口：**107 个**（含公共媒体上传 1 个）。
- 接口总数：**158 个**。
- 已覆盖正式需求全部小程序与后台模块、31 张业务表、54 个外键相关业务关系和六项正式确认规则。
- 当前没有因 API 设计需要而修改前三阶段数据库表结构；不存在阻断后续开发的接口级冲突。上述 15.4 为后续技术实现/部署关注项。本文档已完成本次复审修订，作为第四阶段定稿候选版本等待独立复审。
