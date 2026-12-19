# 校园标本馆系统

## 第五阶段第四项：Laravel 后端架构设计文档

- 文档日期：2026-12-19（最终修订及正式定稿）
- 文档阶段：第五阶段第四项——Laravel 后端专项架构设计
- 文档状态：已由项目负责人确认正式定稿
- 后端基线：Laravel RESTful API、PHP 8.3+、Laravel 13（本轮任务明确版本；既有阶段文档未冻结版本）、Laravel Sanctum、Laravel Cache、Laravel Queue/Scheduler；数据库为 PostgreSQL
- 业务基线：需求文档 V1.1、31 张业务表、158 个 API（普通用户端 51 个、后台端 107 个）、五类固定后台角色、既有六项已确认业务规则
- 设计依据：需求、数据库三阶段设计报告、第四阶段 API 设计与复审修订资料、技术栈统一修订报告、第五阶段整体/小程序/Web 后台架构与修订记录
- 本次范围：后端总体架构与目录、模块划分、认证授权、A-* / U-* 路由组织、核心业务服务、数据库事务与并发、文件访问、缓存/队列/调度、异常与日志、配置、安全、测试与实施建议
- 本次不包含：工程脚手架初始化、Composer/依赖安装、Migration/Seeder、模型/控制器/服务/路由/测试代码，Laravel 业务实现，CloudBase 部署架构，第六阶段正式开发

---

## 一、文档说明与设计目标

### 1.1 文档定位

本文把已经冻结的需求、数据库、API 和前端架构映射为可落地的 Laravel 后端分工与执行边界：请求从哪里进入，谁做参数校验、事务和锁，谁做权限和响应，文件/缓存/任务如何与核心事务隔离，未来第六阶段如何按模块实现。

本文不是 Migration/Model/Controller 的代码生成稿，也不是修改第四阶段协议的“后端重新设计”。若早期文档或原型与已定稿基线在表述上不同，以以下顺序解释：

1. 正式需求 V1.1 与已确认六项业务规则；
2. 第一至第三阶段正式数据库设计（31 张业务表及唯一/检查/部分唯一约束）；
3. 第四阶段 API 文档及复审修订/最终修订记录（158 个接口、认证三态、统一响应/错误码、幂等与锁）；
4. 技术栈统一修订报告与总体架构已确认项（React + shadcn/ui、Laravel REST API、Sanctum、PostgreSQL）；
5. 已定稿小程序/Web 前端架构及第五阶段第一项总体架构中已经确认的公共边界；
6. UI 原型和其随附历史副本不作为后端口径来源。

### 1.2 已确认技术基线与本次边界

| 项 | 已确认基线 | 本次设计遵守方式 |
|---|---|---|
| 后端 / 语言 | Laravel 13 / PHP 8.3+（任务给定）；RESTful API 单体应用 | 不拆分微服务；只设计目录与分层，不生成工程/代码 |
| 数据库 | PostgreSQL；31 张业务表固定；`personal_access_tokens` 为 Sanctum 支撑表 | 不改表/字段；用事务、行锁和使用既有约束，不新增业务表 |
| 认证 | Laravel Sanctum，Personal Access Token 能力 `mini_user` / `admin` | 不合并 users/admin_users；不引入 OAuth/JWT/Refresh Token 方案 |
| 缓存 | Laravel Cache；驱动可以是文件/数据库/Redis 等，具体驱动**待确认** | 只定义缓存边界、键与失效；不把缓存当权威状态 |
| 队列/调度 | Laravel Queue / Scheduler 机制；具体驱动、部署 worker/调度方式**待确认** | 通知、任务与请求中的核心业务事务分离，不用队列保证库存原子性 |
| 客户端/API | 微信小程序原生、React + shadcn/ui、RESTful `/api/v1`；后台 107，用户端 51 | 修改/后端专属模块不改老 API；不把 Web 配套技术带入 Laravel |

> 任务中明确的 Laravel 13/PHP 8.3+ 是本轮后端基线；既有阶段性文档多写 Laravel/REST API 而未冻结 PHP/Laravel 版本。除 Laravel/Cache/Queue/Scheduler 等框架能力外，Redis、队列驱动、队列 worker 部署、外部对象存储供应商与 CloudBase 承载不属于已确认技术，保持待确认（第 16 章）。

### 1.3 固定业务约束

1. 31 张业务表和 158 个 API 的数量、表名、URL/方法/参数/响应/错误码不变；不改需求功能。
2. 普通用户 `users` / `User` / `mini_user` 与后台管理员 `admin_users` / `AdminUser` / `admin` 两套账号、Guard、Token 能力、访问路径均隔离。
3. 后台固定五类角色（`super_admin`、`specimen_admin`、`reservation_admin`、`borrowing_admin`、`content_admin`）；不开放角色新增/删除；`super_admin` 核心权限不可被权限矩阵删减，系统始终保留至少一名有效 super_admin。
4. `total_quantity = available_quantity + borrowed_quantity + abnormal_pending_quantity`；每次库存变化和对应流水组在同一事务内完成，失败整体回滚。
5. 借用审核通过不扣库存；实际借出登记才扣库存；一笔申请最多一条实际借出记录；归还可部分，数量与异常说明受约束。
6. 预约提交与活动报名提交即占用名额；待审核/已通过（活动还包含已参加/已爽约）仍占用，拒绝或取消释放；容量/库存关键操作有行锁与约束兜底。
7. 浏览量为登录/游客访问内容累计；标本详情 `U-SP-04` 和文章详情 `U-ART-03` 同一访客同内容 30 分钟内去重；公告详情 `U-ANN-02` 每次成功访问累计、不使用该去重；游客不写个人浏览历史；热门标本按浏览量降序、收藏数次级、ID 升序；不建浏览事件表。
8. 预约临近、借用到期、活动开始前按同一提前量提醒，部署配置模板默认提前 24 小时；实际运行环境须提供正整数环境项 `REMINDER_ADVANCE_HOURS`（配置键 `reminder_advance_hours`），缺失/格式例外启动配置校验失败；后台只读、无修改接口；首次逾期提醒不使用提前量，只生成一次，不每日重复。
9. 用户协议与隐私政策由静态前端维护，不建后台动态管理 API/表；无管理员群发通知、微信订阅消息、支付、AI/AR/3D、二维码识别等范围外能力。
10. 通知在核心业务事务**提交后**生成，失败不回滚业务；`dedup_key` 唯一防重。操作日志只追加记录审计，无修改/删除。

### 1.4 设计质量自查口径

- 每条业务经 Request → Controller → Service → Model/DB 的协作，不把 Rule 写进路由/Controller，也不在 Model 中放文件、缓存、通知编排。
- 事务内不调用微信/短信、不删除/上传对象存储文件、不调用队列 worker；事务提交后做副作用，并借助可靠保留的幂等状态、失败重试/补偿任务。
- 每个复杂操作明确“先锁哪行、如何重统计、何时写入、哪些错误码/回滚”，不以数据库约束替代服务层状态机。
- 本文只提供架构和推荐方案，不执行任何编程、Migration 或环境安装任务。

---

## 二、后端架构总体设计

### 2.1 Laravel 在系统中的职责

```mermaid
flowchart LR
    MP["微信小程序<br/>用户/游客"] -->|"HTTPS /api/v1<br/>Bearer: mini_user"| API["Laravel 13 单体后端<br/>REST API 接入层"]
    WEB["Web 管理后台<br/>React + shadcn/ui"] -->|"HTTPS /api/v1/admin/*<br/>Bearer: admin"| API
    API --> MW["认证/Guard/Ability/状态<br/>RBAC/资源归属<br/>Request/异常/响应"]
    MW --> SVC["Services/业务应用层<br/>状态机、事务、行锁、幂等、通知提交事件"]
    SVC --> ORM["Eloquent Models / Query Builder<br/>PostgreSQL 事务"]
    SVC --> FILE["文件存储适配器<br/>公共图片/私有附件"]
    SVC --> CACHE["Laravel Cache<br/>浏览量/缓存/验证码/幂等占位"]
    SVC --> JOBS["Queue/Scheduler<br/>通知、提醒、重试"]
    ORM --> PG[("PostgreSQL<br/>31 业务表 + personal_access_tokens")]
    API --> WX["微信 jscode2session"]
    SVC --> SMS["短信验证码发送"]
```

Laravel 后端是整个系统唯一的业务规则与数据写入入口：身份认证、RBAC、资源归属、请求校验、状态流转、事务/行锁、库存四计数及流水、预约/活动名额、借用归还、通知生成、操作审计、文件元数据与访问控制均不由前端替代。数据库只由 Laravel 访问，文件内容与元数据分离；外部的微信/短信/文件存储经适配器封装。

### 2.2 设计目标与取舍

| 目标 | 做法 | 不采用 |
|---|---|---|
| 本科项目完整且可控 | 单体 Laravel、按业务 Service 拆分、少量共享基础设施、统一接口协议 | 微服务、CQRS/事件溯源、复杂 DDD 分层、通用 Repository 框架 |
| 规则集中在服务层 | 一个业务用例对应一个 Service 方法，Controller/Request/Resource 只做 HTTP 与展示转换 | Controller 堆业务逻辑或 Model 中查询外部服务/事务大混杂 |
| 强一致性 | PostgreSQL 事务、行锁、已有 CHECK/唯一/部分唯一约束、按接口契约的幂等与业务约束 | 用缓存计数器或队列 worker 代替库存/名额事务 |
| API 契约稳定 | 158 路由映射固定，统一成功/失败响应、分页、错误码和 `request_id` | 后端重做/擅增 URL/字段或用前后端类型替代服务端校验 |
| 测试和排错 | Feature 验证接口/权限/错误码，Unit 验证纯规则，数据库并行集成测试验证锁/回滚，request_id 贯穿日志 | 依赖真实计费短信/全云平台才能跑核心测试 |

### 2.3 逻辑分层与依赖方向

```mermaid
flowchart TD
    R["routes/api.php<br/>+ routes/admin.php / user.php"] --> MW["Middleware<br/>auth guards / ability / account status / permission / rate limit / request id"]
    MW --> C["Controllers<br/>Http/Controllers/User|Admin 业务域"]
    C --> REQ["FormRequests<br/>输入校验、白名单/枚举/分页/日期"]
    C --> SVC["Services/<br/>业务用例、状态机、事务/锁、幂等"]
    C --> RES["Resources<br/>统一接口字段/日期/分页"]
    SVC --> MODEL["Models + Query/数据库事务<br/>Eloquent/Query Builder"]
    SVC --> ADAPTOR["Adapters/Services 支撑<br/>Cache/Queue/Storage/WeChat/SMS"]
    SVC --> LOG["OperationLog / Notification<br/>同事务（日志） / 提交后（通知）"]
    REQ --> ENUM["Enums/Constants<br/>权限/状态/库存指标/错误码"]
    RES --> ENUM
```

| 层 | 负责 | 不负责 |
|---|---|---|
| 路由与中间件 | URL 归属、Guard 绑定、请求认证三态、账号模型/Ability/状态、RBAC 权限门控、限流和 `request_id` | 不写业务状态判断/库存计数/查询聚合 |
| Controller | 接收已验证请求、调用一个主要 Service 用例、返回 Resource/统一 `ApiResponse`；简单只读查询可组合 Query/Query Service | 不直接代码写库存/流水、不把 `DB::transaction` 复制进每个 Controller |
| FormRequest | 结构/类型/必填/长度/枚举/日期格式/排序白名单/分页；与第四阶段 Request 字段一致；可选 Token 校验前置 | 不替代 Service 的业务并发/库存/归属/状态机校验 |
| Service | 业务用例、跨表组合、状态流转、事务边界、行锁顺序、幂等、库存流水组合、通知提交事件、操作日志调用 | 不返回 Response 对象、不直接处理 HTTP 状态/路由跳转；不调用前端 |
| Model | 表/主键/时间戳与软删除、casts、Eloquent 关联、局部查询辅助/枚举辅助 | 不做文件下载/临时 URL 生成；不把跨表事务流程写进静态模型方法；不直接返回未筛选密码字段 |
| Resource | 把数据转换为正式 API JSON 字段；隐藏敏感列；每接口禁用字段按规范 | 不改真实状态/数据库；不悄然改变业务码 |
| 支撑适配器 | 文件存储、微信 jscode2session、短信、缓存、队列——可替换供应商 | 不决定业务何时可借、库存/名额可否通过 |

### 2.4 请求处理总体流程

```mermaid
sequenceDiagram
    participant Client as 小程序 / Web
    participant HTTP as Laravel HTTP 内核
    participant Auth as 认证/权限中间件
    participant Req as FormRequest
    participant Ctrl as Controller
    participant Svc as Service
    participant DB as PostgreSQL / 外部适配器
    Client->>HTTP: /api/v1/... 请求（JSON/multipart）
    HTTP->>HTTP: 生成 request_id；解析路由与 api 中间件
    HTTP->>Auth: 按接口声明执行 none / optional / required
    Auth->>HTTP: 校验账号模型、Bearer Token、Ability、状态（外部另加 admin RBAC）
    HTTP->>Req: 校验方法/字段/枚举/日期/分页/文件声明
    Req-->>HTTP: 合法输入或 42201/42203/40001...
    HTTP->>Ctrl: 已验证输入 + 已认证主体（由 Guard 注入，非 userId 参数）
    Ctrl->>Svc: 调用单用例；需时携带 current user/admin、幂等 key
    Svc->>DB: 事务/行锁/约束、查询、更新；按场景提交
    Svc-->>Ctrl: 业务结果 / 业务异常
    Ctrl-->>Client: 统一响应 code/message/data/request_id
```

确切锁顺序、幂等与异常见第 5、8、11 章。GET 只允许第四阶段 API 明确声明的副作用：`U-SP-04` 标本详情浏览量、`U-ART-03` 文章详情浏览量、`U-ANN-02` 公告详情浏览量，以及登录用户访问详情时更新对应的最近浏览记录；标本/文章详情同一访客同内容 30 分钟去重，公告详情按正式 API 每次成功访问累计，游客不写个人最近浏览。**普通详情 GET 不生成 `reservation_upcoming`、`borrowing_due`、`borrowing_overdue_first` 或 `activity_upcoming` 等提醒通知**，这些提醒由 Scheduler 任务（含失败重试扫描）负责；GET 不执行预约提交、借用申请、实际借出、库存修改、报名/审核/取消等业务状态变更。

### 2.5 Controller、Service、Model 边界与不采用的重型模式

- **Controller**：薄层 HTTP 协调：接受 validated、authorize 调用或路由权限保障、注入当前 principal、调用一个 Service 用例、调用 Resource/统一 responder；不能直接写 `Specimen::where(...)->update` 后拼多个流水。
- **Service**：按业务域/业务子域区分（例 `SpecimenService` 管建档/上下架/作废，`InventoryService` 管入库/调整/异常，`VisitReservationService` 管提交/审核，`BorrowingService` 管审核/借出/归还），不建一个“GodBaseService”。
- **Model**：定义真实 31 表模型及每个表的关联与 casts；为可重复的单表读取提供 scopes/relationship 查询（如 `visibleOnMini()`）可以，该 scope 不替代服务层业务校验。
- **DTO/Action/Domain 的采用范围**：Service 方法参数用已校验数组 + typed context（如 `AuthPrincipal`/`Actor`）即可，关键复杂入参可选 `FormRequests` 或少量只读 DTO；库存变化可抽为 `InventoryService` 的内部“库存变化条目”值对象，不引入全局 DDD Event Storage、Domain Repository 自动生成。CQRS/事件总线/通用 Action 流水线不采用。
- **Repository 评估**：本项目以 Eloquent 为主，31 张表可直接经 Model/Query Builder 做事务锁和关系查询；为每张表机械建 Repository 会产生大量仅 wrap Eloquent 的样板。**默认不采用通用 Repository 模式**；只有当一处复杂的只读聚合查询（例如后台仪表盘/库存流水/报表）有重复或独立可测需求时，可在对应 Service 内封装 Query/Query Object/Dedicated Query Service，不新增表、不抢走 Service 的事务职责。

### 2.6 模块边界和避免跨模块直接写表

- 业务归属：`InventoryService` 是 `specimens` 库存四计数与 `specimen_inventory_logs` 的唯一业务写入口；借用（实际借出/归还）、库存（入库/调整/异常）通过 Inventory 协作方法在**调用方同一事务**更新，不允许各自复制计数公式。
- 预约：`VisitReservationService`/`VisitSettingService` 统一以 `system_settings.id=1` → 相关 `visit_time_slots` 的固定锁顺序协作；活动：`ActivityService` 与报名提交/容量/审核/取消/到场共用 `activities` 行锁（报名行随后）；角色权限：`RbacService` 集中超级管理员保护锁与 RBAC 校验。
- 读跨域聚合准许受控读取相关 Model（例如仪表盘聚合读 specimens/borrowings），但写业务表只能由所属 Laravel Service 经明确方法修改；通知由 `NotificationService` 在业务提交后调用，操作日志由 `OperationLogService` 使用统一追加契约（可在同事务中写）。

---

## 三、Laravel 项目目录结构

### 3.1 推荐目录（命名示例，开发时按 Laravel 13 默认骨架落地）

> 根目录/`bootstrap/app.php` 按 Laravel 13 实际默认组织；以下为本次架构建议的 `backend/` 或仓库根部署位置，**不创建实际目录/工程**。目录只列出承担本项目职责的部分，不建立空目录。

```text
backend/                                  # 若部署为 monorepo 子目录；也可在独立 Laravel 仓库根
├─ app/
│  ├─ Console/Commands/
│  │  ├─ SendReservationReminders.php     # 预约临近提醒（扫描/复扫入口）
│  │  ├─ SendBorrowingDueReminders.php    # 借用到期提醒
│  │  ├─ SendBorrowingOverdueReminders.php # 首次逾期提醒
│  │  ├─ SendActivityReminders.php        # 活动开始前提醒
│  │  └─ RetryFailedNotifications.php     # 通知生成失败重试（可选薄入口）
│  ├─ Enums/
│  │  ├─ PermissionCode.php               # 与初始化权限项一致的权限常量
│  │  ├─ UserIdentityType.php / AccountStatus.php
│  │  ├─ SpecimenDisplayStatus.php / ArticleStatus.php / ActivityPublishStatus.php / AnnouncementStatus.php
│  │  ├─ ReservationStatus.php / ReservationArrivalResult.php
│  │  ├─ BorrowingStatus.php / BorrowingAnomalyType.php / BorrowingAnomalyStatus.php
│  │  ├─ ActivityRegistrationStatus.php / ActivityCategory.php / AnnouncementCategory.php / BannerTargetType.php
│  │  ├─ NotificationType.php
│  │  ├─ InventoryBalanceType.php / InventoryChangeType.php / InventoryAdjustmentType.php
│  │  └─ ErrorCode.php                     # 与第四阶段业务码数值/HTTP 一致
│  ├─ Exceptions/
│  │  ├─ ApiException.php                  # 带 HTTP/业务码/字段 errors/公开 message 的统一 API 异常
│  │  ├─ ApiExceptionRenderer.php          # 统一异常转 JSON + request_id
│  │  └─ SystemConfigurationException.php  # 运行期 system_settings.id=1 缺失/不可读；运行期业务配置异常映射 50301
│  ├─ Http/
│  │  ├─ Controllers/
│  │  │  ├─ User/                          # 小程序公开/个人业务；按领域 Controller
│  │  │  │  ├─ AuthController.php          # U-AUTH-01/02
│  │  │  │  ├─ UserController.php          # U-USER-01..05
│  │  │  │  ├─ PublicContentController.php # U-PUB-01..03（首页/轮播/公开设置）
│  │  │  │  ├─ SpecimenController.php      # U-SP-01..04
│  │  │  │  ├─ SpecimenFavoriteHistoryController.php # U-SP-05..09
│  │  │  │  ├─ VisitReservationController.php # U-VIS-01..08
│  │  │  │  ├─ BorrowingController.php     # U-BRW-01..06（含附件上传/删除）
│  │  │  │  ├─ ArticleController.php       # U-ART-01..05
│  │  │  │  ├─ ActivityController.php      # U-ACT-01..06
│  │  │  │  ├─ AnnouncementController.php  # U-ANN-01..02
│  │  │  │  └─ NotificationController.php  # U-NOT-01..05
│  │  │  └─ Admin/                         # 后台管理；业务模块按领域，Controller 轻调用 Service
│  │  │     ├─ AuthController.php          # A-AUTH-01..04
│  │  │     ├─ AdminUserController.php     # A-RBAC-01..07
│  │  │     ├─ RolePermissionController.php# A-RBAC-08..11
│  │  │     ├─ UserController.php          # A-USR-01..04
│  │  │     ├─ SpecimenCategoryController.php # A-SCAT-01..05
│  │  │     ├─ SpecimenController.php      # A-SP-01..09
│  │  │     ├─ InventoryController.php     # A-INV-01..09
│  │  │     ├─ ReservationController.php   # A-VIS-01..06
│  │  │     ├─ VisitSettingController.php  # A-VIS-07..13
│  │  │     ├─ BorrowingController.php     # A-BRW-01..08
│  │  │     ├─ ArticleController.php       # A-ART-01..11
│  │  │     ├─ ActivityController.php      # A-ACT-01..11
│  │  │     ├─ AnnouncementController.php  # A-ANN-01..06
│  │  │     ├─ BannerController.php        # A-BAN-01..06
│  │  │     ├─ NotificationController.php  # A-NOT-01..03
│  │  │     ├─ OperationLogController.php  # A-LOG-01..02
│  │  │     ├─ DashboardController.php     # A-STAT-01/02（可并 StatisticsController）
│  │  │     ├─ SettingController.php       # A-CFG-01/02
│  │  │     └─ MediaController.php         # A-MEDIA-01
│  │  ├─ Requests/                         # 按 User/Admin 与领域分组；请求校验仅形态/格式；规则与 API 一致
│  │  │  ├─ User/
│  │  │  │  ├─ SendPhoneCodeRequest.php    # U-USER-03
│  │  │  │  ├─ VerifyPhoneRequest.php      # U-USER-04
│  │  │  │  ├─ VisitReservationStoreRequest.php # U-VIS-04
│  │  │  │  ├─ BorrowingStoreRequest.php   # U-BRW-01
│  │  │  │  ├─ BorrowingAttachmentStoreRequest.php # U-BRW-02
│  │  │  │  └─ ActivityRegistrationStoreRequest.php # U-ACT-03
│  │  │  └─ Admin/                         # Auth、RBAC、Specimen、Inventory、Reservation/Borrowing、Content、Setting 的 FormRequest
│  │  ├─ Resources/
│  │  │  ├─ SpecimenResource.php           # 按接口输出形态投影，不改变契约
│  │  │  ├─ SpecimenImageResource.php / VisitReservationResource.php / BorrowingResource.php
│  │  │  ├─ AdminResources/                # 管理员/角色/用户/日志/设置响应（排除敏感字段）
│  │  │  └─ Shared/ApiCollection.php       # 映射 data.items + data.pagination
│  │  ├─ Middleware/
│  │  │  ├─ AssignRequestId.php            # 生成/响应头 request_id 并写日志上下文
│  │  │  ├─ EnsureAdminAbility.php         # admin Bearer、AdminUser 模型、Ability、状态
│  │  │  ├─ EnsureMiniUserAbility.php      # mini_user Bearer、User、Ability、状态
│  │  │  ├─ RequirePermission.php          # 后台权限码校验（可从 Route 声明）
│  │  │  └─ RequireSuperAdminRole.php      # 实际 super_admin 角色限定（保护性调用）
│  │  └─ Presenter/
│  │     ├─ ApiResponse.php                # 成功/失败统一 envelope；无业务逻辑
│  │     └─ ApiCollection.php              # 仅分页/items/pagination 字段形态适配
│  ├─ Models/                              # 与 31 张业务表对应的 Eloquent 模型（Sanctum Token 用框架模型）
│  │  ├─ User.php / AdminUser.php / Role.php / Permission.php / AdminUserRole.php / RolePermission.php
│  │  ├─ SpecimenCategory.php / Specimen.php / SpecimenImage.php / SpecimenFavorite.php / SpecimenBrowseHistory.php
│  │  ├─ SpecimenInventoryAnomaly.php / SpecimenInventoryLog.php
│  │  ├─ VisitTimeSlot.php / VisitClosedDate.php / VisitReservation.php
│  │  ├─ SpecimenBorrowing.php / SpecimenBorrowingAttachment.php / SpecimenBorrowingLend.php / SpecimenBorrowingReturn.php
│  │  ├─ ScienceArticleCategory.php / ScienceArticle.php / ScienceArticleFavorite.php / ScienceArticleBrowseHistory.php
│  │  ├─ Activity.php / ActivityRegistration.php / Announcement.php / Banner.php
│  │  ├─ Notification.php / OperationLog.php / SystemSetting.php
│  ├─ Services/
│  │  ├─ Auth/                          # UserAuthService, AdminAuthService, TokenAbilityService,
│  │  │                                      # AccountStatusService；双账号、不建共享账号表
│  │  ├─ Rbac/                          # RbacService、RolePermissionService、SuperAdminGuardService、
│  │  │                                      # PermissionResolver/RbacPermissionCache（缓存可选）
│  │  ├─ Specimens/                     # SpecimenCategoryService, SpecimenService, SpecimenImageService
│  │  ├─ Inventory/                     # InventoryService, InventoryAdjustmentService, InventoryAnomalyService,
│  │  │                                      # InventoryLedger（流水组/检查）
│  │  ├─ Reservations/                  # VisitReservationService, VisitSettingService, ReservationPolicy
│  │  ├─ Borrowings/                     # BorrowingService, BorrowingLendingService, BorrowingReturnService,
│  │  │                                      # BorrowingAttachmentService
│  │  ├─ Content/                       # ArticleService, ArticleCategoryService, ActivityService, ActivityRegistrationService,
│  │  │                                      # AnnouncementService, BannerService, PublicContentService
│  │  ├─ FavoritesHistory/              # FavoriteService, BrowseHistoryService, ViewCounterService
│  │  ├─ Notifications/                 # NotificationService, NotificationDispatcher, NotificationReadState
│  │  ├─ Users/                         # MiniUserService（资料/手机绑定/后台查看用户），PhoneVerificationService
│  │  ├─ Settings/                      # SystemSettingService, ReminderConfig
│  │  ├─ Audit/                         # OperationLogService
│  │  ├─ Reporting/                     # DashboardService, StatisticsService
│  │  ├─ Media/                         # MediaUploadService, PrivateAttachmentService, AttachmentMeta、签名 URL
│  │  ├─ Idempotency/                   # IdempotencyService（独立幂等存储占位/快照、连续性及跨代覆盖；载体待确认）
│  │  └─ Integration/                   # WeChatAuthClient（adapter）、短信发送适配器
│  ├─ Actions/                           # 不建立通用 Action 层；复杂用例封装在对应 Service 内
│  ├─ Jobs/
│  │  ├─ GenerateNotificationJob.php    # 提交后通知生成/重试入口（可选）
│  │  ├─ SendReservationUpcomingReminderJob.php / SendBorrowingDueJob.php /
│  │  │  SendBorrowingOverdueReminderJob.php / SendActivityUpcomingJob.php
│  │  └─ CleanupTemporaryMediaJob.php   # 可选孤儿临时对象清理/补偿，非业务表
│  ├─ Notifications/                    # 若需要 Laravel Notification 消息模板；业务存储仍为自定义 notifications 表
│  ├─ Policies/
│  │  ├─ UserOwnedResourcePolicy.php    # 资源归属校验：预约/借用/报名/通知/收藏/浏览
│  │  ├─ BorrowingAttachmentPolicy.php
│  │  └─ 仅必要处按 Resource 授权；后台权限码由中间件+Service 二次判定
│  ├─ Providers/
│  │  ├─ AppServiceProvider.php         # 绑定适配器接口、模型序列化默认
│  │  ├─ AuthServiceProvider.php        # 双 guard 用户解析与 Policy 注册（按 Laravel 13 实际）
│  │  └─ EventServiceProvider.php       # 按 Laravel 13 实际默认组织；不新建审批事件存储表
│  └─ Support/
│     ├─ Auth/AuthPrincipal.php         # 类型 user/admin + User/AdminUser context
│     ├─ DateClock.php                  # 通过配置/系统时钟获取今天/now（按 Asia/Shanghai+08:00）
│     ├─ Redactor.php                   # 日志敏感字段脱敏（不使用日志记录私有 URL/Token）
│     └─ Timezone.php                   # 统一应用时区和日期时间格式化
├─ bootstrap/app.php                      # Laravel 13 应用引导、withRouting(api: 'routes/api.php', apiPrefix: 'api/v1')（只在开发阶段实现）
├─ config/
│  ├─ auth.php                            # guards: mini_user, admin; providers: users/admin_users
│  ├─ sanctum.php                         # expiration、token model/abilities 等默认配置
│  ├─ database.php / cache.php / queue.php / filesystems.php
│  ├─ services.php                        # wechat/appid secret、sms 供应商等非敏感名字/环境键
│  └─ app.php / logging.php / cors.php    # APP_TIMEZONE=Asia/Shanghai，日志通道/脱敏通道
├─ routes/
│  ├─ api.php                             # U-* 51 + Route::prefix('admin')->group(base_path('routes/admin.php')); 不重复挂 api 中间件
│  ├─ admin.php                           # A-* 107 的业务路由段；不写 api/v1/admin 前缀，认证/权限中间件在各路由显式声明
│  └─ console.php                         # Laravel scheduler 任务登记（Laravel 13 默认风格）
├─ database/
│  ├─ factories/                         # 测试数据工厂（不用于伪造运行期默认值）
│  ├─ seeders/                           # 31 表初始化：五类角色与权限、固定 system_settings id=1 等
│  └─ migrations/                        # 第六阶段创建；不在本文生成文件；表不增/不改
├─ lang/zh_CN/                           # 可选：错误/提示翻译；错误码协议以 API 为准
├─ storage/
│  ├─ app/private/borrowing-attachments/ # 方案之一：私有附件文件（若用本地磁盘；对象存储适配时另实现）
│  ├─ app/public/media/                   # 本地磁盘方案下公共图片（具体存储/供应商待确认）
│  └─ logs/laravel.log                    # 运行日志（脱敏；私有 URL/Token 不入日志）
└─ tests/
   ├─ Feature/
   │  ├─ Admin/                          # 后台 API 权限/契约/审核/流转
   │  ├─ User/                           # 用户登录/资料/预约/借用/活动/浏览
   │  ├─ Concurrency/                    # 预约/活动/库存并发与幂等测试
   │  └─ Media/                          # 公共图片/私有附件访问与错误边界
   ├─ Unit/
   │  ├─ Services/                       # 状态机/库存流水组合/日期窗口等纯规则
   │  ├─ Policies/                       # 资源归属与后台权限保护
   │  └─ Support/                        # 时钟、脱敏、错误归一化
   └─ Databases/                         # 数据库集成测试夹具/测试策略（见第 14 章；不增业务表）
```

> 上表名称清单是未来第六阶段实现的参考命名，**不是已创建目录或生成代码**；开发时按 Laravel 13 实际官方脚手架名修正（例如某些惯例/命名以官方版本为准），但不更改 Service/Model/API 责任边界。

### 3.2 目录规则简述

1. `app/Http/Controllers/Admin`、`User` 与 `Requests` 分组，不建统一“GodApiController”；一个 Controller 可承载同领域多个路由，每个动作方法保持 1～2 个 Service 调用、输出 Resource。
2. `app/Models` 与 31 张表一对一（Sanctum `PersonalAccessToken` 用框架模型，不另增业务 Model）；所有关联与软删除按第三阶段契约。
3. `app/Services` 按业务域组织，跨域写协作需显式调用同一事务上下文；Service 不含 HTTP 依赖；不创建一大组仅转发带空壳的 abstract service。
4. `app/Http/Resources` 负责输出映射，可复用按响应上下文不同的 Resource/投影；禁止将 `password_hash`、`openid` 等无意字段暴露给后台或公开用户 API。
5. `app/Actions`、`app/Repositories`、`app/Domain` 不默认立项；需要专用查询对象时在 Service 内封装。
6. 全局助手（response/错误码/当前时钟/request_id/日志脱敏）放 `Support`、`Http/Presenter` 或 `Exceptions`，不让页面/框架 event kernel 成为业务规则存放处。

---

## 四、业务模块划分

### 4.1 模块总览

```mermaid
flowchart LR
    AUTH["用户与认证<br/>+ 管理员认证/后台用户"] --> RBAC["RBAC<br/>角色+权限"]
    SPEC["标本/分类/图片"] --> INV["库存+异常/流水"]
    BORROW["标本借用/归还/私有证明"] --> INV
    VIS["参观预约/时段/闭馆"] --> COMMON["系统设置/通知/日志/缓存/文件"]
    ACT["活动/文章/公告/轮播"] --> COMMON
    USER["小程序用户/浏览/收藏/通知"] --> COMMON
    ADMIN["五类管理员管理模块"] --> RBAC
```

### 4.2 逐模块职责、表、接口与边界

| 模块（Service 子域） | 主要职责 | 涉及业务表 | 主要 API（模块/编号） | 跨模块边界 |
|---|---|---|---|---|
| 用户与认证（User Auth） | 微信 code 换 openid/unionid、首登用户创建、`mini_user` Token 签发/撤销、个人资料/手机号短信缓存与绑定/个人概览 | `users`、`personal_access_tokens`（Sanctum） | U-AUTH-01/02（2）、U-USER-01..05（5） | 不能读/信任客户端 openid；手机绑定验证码只缓存哈希，不落库；不新增管理员自助注册或用户软删；管理员认证由下一行独立承担 |
| 后台管理员与 RBAC | 管理员账号密码认证/改密（当前）、管理员 CRUD 白名单、固定角色列表/详情、角色权限调整、权限项查询、超级管理员锁与不变量保护；管理员 Token 撤销/禁用 | `admin_users`、`roles`、`permissions`、`admin_user_roles`、`role_permission`、`personal_access_tokens`、`operation_logs` | A-AUTH-01..04（4）、A-RBAC-01..11（11） | 五类固定角色；不新建/删除角色；密码/初始密码不回显；业务写操作都要审计 |
| 小程序用户后台管理 | 用户列表/详情/资料摘要、状态启停、禁用户撤 token、按 type 分页取该用户预约/借用/活动记录；不删除业务记录 | `users`、`personal_access_tokens`、`visit_reservations`、`specimen_borrowings`、`activity_registrations`、`operation_logs` | A-USR-01..04（4） | 用户状态不改变历史；用户只有本人可通过 U-USER-02 改允许字段；后台不新增用户资料外操作 |
| 标本分类与标本管理 | 分类读取/维护/删除前引用检查；标本档案、分类/来源/保存/科普资料、上下架、软删除前未完结借用检查；状态与借用开关 | `specimen_categories`、`specimens`、`specimen_images`、`specimen_favorites`、`specimen_browse_histories`、`specimen_borrowings` 只读引用校验、`operation_logs` | U-SP-01..09（分类只读、标本列表/搜索/详情、收藏/取消、我收藏/浏览/清空）、A-SCAT-01..05（5）、A-SP-01..09（9；含图片） | 图片二进制不存 DB；库存计数只由 InventoryService 写；标本档案接口不得改库存/display_status（状态走 A-SP-05）；收藏/最近浏览/浏览量按用户及内容分口径 |
| 标本图片与媒体访问 | 管理标本图上传/排序/封面/删除（A-SP-07..09）及公共图片上传（A-MEDIA-01），返回公共 URL/path；格式/真实 MIME/10MB/随机名；移除时补偿清理 | `specimen_images`、其他内容主表的封面/路径字段；文件存储外部；不另建媒体表 | A-SP-07/08/09（3）、A-MEDIA-01（1）；U-SP-04/U-ART-03 等图片 URL 输出 | 私有借用证明不能走 A-MEDIA-01/A-SP-07；文件写入/删除不在数据库事务内同步做阻断；本模块不新增“孤儿文件表” |
| 标本浏览记录与收藏（用户侧） | 标本/文章收藏幂等增删与个人列表；登录用户浏览最近记录 upsert、清空；浏览记录不等于 `view_count` | `specimen_favorites`、`specimen_browse_histories`、`science_article_favorites`、`science_article_browse_histories`、`specimens`、`science_articles` | U-SP-05..09（含标本收藏/取消/我的收藏/浏览/清空）、U-ART-04/05（文章收藏） | 只写当前 authenticated `User` 的行；不写游客历史；清空记录不回滚累计浏览量；删除收藏时自然幂等 |
| 库存管理 | 库存四计数读取/校验、正常入库、盘盈/盘亏/转入待修复、流水查询、异常列表/详情；损坏修复/报废核销；按业务联动实际借出/归还 | `specimens`（四计数）、`specimen_inventory_logs`、`specimen_inventory_anomalies`、`specimen_borrowings`、`specimen_borrowing_lends/returns` 关联、`operation_logs` | A-INV-01..09（9）；写库存的间接入口：实际借出 A-BRW-07/归还 A-BRW-08（U-BRW-01 只创建待审核申请，不扣存） | **唯一库存计数/流水写点**；所有变更与借用/归还/调整同事务；库存流水只追加；丢失异常无修复/报废动作 |
| 参观预约 | 场馆公开预约规则/可预约日期/时段余量；提交预约占位；用户取消；后台列表/详情/审核/取消/到馆登记；时段/容量/启停/闭馆日期并发维护 | `visit_reservations`、`visit_time_slots`、`visit_closed_dates`、`system_settings`、`notifications` 提交后、`operation_logs` | U-VIS-01..08（8）、A-VIS-01..06（6）、A-VIS-07..13（7） | 提交、时段新增/修改/启停、闭馆日期新增/解除统一先锁 `system_settings.id=1` 再锁相关 `visit_time_slots`（后者按 id 升序）；预约存时段名称/时间快照不随配置变化；同一用户/日期/时段有效预约唯一（部分唯一 DB兜底） |
| 标本借用 | 申请（单标本、多件可借校验、不扣库存）、审核通过/拒绝（通过进入 `pending_lend`）、待借出阶段取消、上传/删除本人待审核私有证明附件、我的列表/详情、用户撤回；后台审核/取消/实际借出登记/归还验收、历次异常 | `specimen_borrowings`、`specimen_borrowing_attachments`、`specimen_borrowing_lends`、`specimen_borrowing_returns`、`specimen_inventory_anomalies`、`specimen_inventory_logs`（经 Inventory）、`users`、`specimens`、`notifications`（提交后）、`operation_logs` | U-BRW-01..06（6）、A-BRW-01..08（8） | 每申请 1 种标本、无 items；实际借出才扣库存且一申请只一条 lend 唯一；归还按三类数量与剩余量校验、混合归还每类型流水组同事务；私有附件只在申请本人 `pending_review` 可增删；审核/借出状态与库存逻辑在 Service |
| 科普文章 | 文章分类及文章后台 CRUD、发布/下架/删除软删、浏览收藏统计查询；用户端文章分类/列表/搜索/详情、登录/游客浏览量与最近历史、文章收藏/取消 | `science_article_categories`、`science_articles`、`science_article_favorites`、`science_article_browse_histories`、`banners` 目标存在性引用 | U-ART-01..05（5）、A-ART-01..11（11） | 未发布/下架/删除不在小程序返回；不新增文章-标本关联；`content` 格式/清洗由配置（待确认）后的统一规则处理；作者等字段与 API 一致 |
| 活动与报名 | 活动 CRUD/发布下架（不删除已有报名历史）、活动展示状态派生；报名（审核配置，提交即占名额，无需审核自动 approved）、我的报名/取消、后台报名名单/统计、审核通过/拒绝/后台取消、活动结束登记 attended/no_show；活动容量维护并发 | `activities`、`activity_registrations`、`banners` 目标引用、`notifications` 提交后、`operation_logs` | U-ACT-01..06（6）、A-ACT-01..11（11） | 占用状态 `pending_review/approved/attended/no_show`；拒绝/取消释放；活动结束才到场登记；容量修改不得低于占用量；同一用户/活动复合唯一；报名提交/容量/审核/取消/到场统一先锁 `activities`、再锁目标报名行 |
| 公告与轮播 | 公告后台 CRUD、状态发布/撤回/草稿、置顶与浏览量；公开公告列表/详情；轮播后台 CRUD、目标类型/目标 ID 四种目标 FK 一致性、启停/排序/软删；首页轮播公开 | `announcements`、`banners`、`notifications` 不自动群发、`operation_logs`；公告/标本/活动/文章目标存在性 read | U-ANN-01/02（2）、U-PUB-01..03（3 包含首页聚合/轮播/公开设置）、A-ANN-01..06（6）、A-BAN-01..06（6） | A-BAN-02/03 映射类型化外键，不能提交无关目标/永久预约等未定义；A-BAN-05 完整覆盖未删轮播集合；删除/下架目标时公共输出过滤不可用目标；不改协议/隐私动态管理 |
| 站内通知（读取与触发） | 用户通知列表/详情/单条/全部已读/未读数；后台通知只读列表/详情/统计；各业务事件自动生成 11 类站内通知、`dedup_key` 防重、事务提交后生成/重试 | `notifications`（业务主表）、上游 `visit_reservations`/`specimen_borrowings`/`activity_registrations`、无独立群发表 | U-NOT-01..05（5）、A-NOT-01..03（3）；写/提交后的调用来自 A-VIS、A-BRW、A-ACT 等事件 | 不提供管理员群发、管理员批量已读、微信订阅消息；通知失败不回滚业务；不凭通知表重建业务状态 |
| 操作日志与统计/配置 | 全部后台写操作与管理员登录成功/失败/退出追加 `operation_logs`；日志列表/详情；A-STAT 仪表盘和分维度聚合；A-CFG 系统设置单行查询/完整更新；提醒配置加载 | `operation_logs`、`system_settings`，聚合读业务各表 | A-LOG-01/02（2）、A-STAT-01/02（2）、A-CFG-01/02（2）；A-LOG 由后台写/认证服务调用 | 日志不可修改/删除；运行期 `system_settings.id=1` 缺失/不可读按 HTTP 503 `50301`，不自动补默认或增行；环境 `REMINDER_ADVANCE_HOURS` 缺失/格式错在启动配置校验失败、不归为运行期 50301；`reminder_advance_hours` 只读；统计以 API 既定 borrowing 三指标/默认 `borrow_quantity=actual_lent_quantity` |

> 模块覆盖完整：31 张表均在上表出现（`personal_access_tokens` 为 Sanctum 支撑表，不计业务表）；158 个 API 按字段分组、Controller 可复用归属，仍由 API 文档为唯一契约。不以任何原型为理由新增导出、预览、关联标本、角色自定义、群发等 API/字段/功能。

### 4.3 模块调用与依赖（不跨领域直接写）

```mermaid
flowchart TD
    BRW["BorrowingService"] -->|"same DB transaction:<br/>lock borrow → specimen"| INV["InventoryService"]
    INV -->|"updates four counters + ledger"| SPECDB[("specimens + inventory_logs")]
    BRW -->|"create anomalies/returns/lends"| BRWDB[("borrowing tables")]
    VIS["VisitReservationService"] -->|"lock system_settings.id=1 then visit_time_slots"| SLOT[("system_settings + visit_time_slots + visit_reservations")]
    ACT["ActivityRegistrationService"] -->|"lock activities"| ACTDB[("activities + registrations")]
    CONTENT["Article/Activity/Announcement/Banner services"] -->|"public cache invalidation after commit"| CACHE["Laravel Cache"]
    BRW -->|"after commit only"| NOTI["NotificationService"]
    VIS -->|"after commit only"| NOTI
    ACT -->|"after commit only"| NOTI
    RBAC["RbacService"] -->|"role/permission cache invalidation"| CACHE
    AUTH["Admin Auth & OperationLoginService"] -->|"append audit"| LOGDB[("operation_logs")]
```

---

## 五、认证与授权架构

### 5.1 双账号、双 Guard 与 Sanctum 隔离

**独立配置边界（配置在 `config/auth.php` 和 `config/sanctum.php`，具体 env 分环境）**：

| 体系 | 模型/账号表 | Guard 名称（本后端约定，落配置） | Sanctum Token 能力 | 允许路由 |
|---|---|---|---|---|
| 小程序普通用户 | `App\Models\User` / `users` | `mini_user`，`driver=sanctum`，provider->model `User` | `'mini_user'` | `/api/v1/...` 的用户/公开（无 bearer、可携带 `mini_user`）；绝不 `/api/v1/admin/*` |
| Web 后台管理员 | `App\Models\AdminUser` / `admin_users` | `admin`，`driver=sanctum`，provider->model `AdminUser` | `'admin'` | `/api/v1/admin/*` 除登录外；绝不通过用户身份代管 |

- 前端只发 `Authorization: Bearer <token>`；Sanctum 的 Personal Access Token 存 `personal_access_tokens`，多态 `tokenable_type` 必须对应 `User` 或 `AdminUser`；token `abilities`（存为数组序列化）属于审核/授权依据之一，**不能只检查 ability 就忽略 tokenable_type**。
- 每个路由使用一个服务/API guard 或自定义认证中间件绑定目标账号模型与 Ability；明确要求 `tokenable_type === expected`（`User` vs `AdminUser`）、有效且未过期/未撤销、具有且只接受对应 Ability、账号 `status='active'`；任一项不符按 `40101`（未认证/无效）或 `40102`（有效 token 的账号禁用）响应，不切换为另一 guard 继续访问。
- 配置两套 providers 即使都指向对应 Eloquent 模型，认证中间件仍必须复核上述身份类型与状态，避免通过 `Sanctum::actingAs`/其他 guard/API token 误放行。路由模型绑定的 `admin_users` 不可被 `users` 请求进入。

### 5.2 Token 创建、传递与撤销

1. **小程序登录** `U-AUTH-01`：后端用请求 `code` 调微信 `jscode2session` 取 `openid`（按返回保存可选 `unionid`）；不保存 `session_key`，不信任客户端 openid；事务中按 openid 查找/创建或复用 `users`、更新 `last_login_at`，签发能力 `mini_user` 的 Sanctum Token，响应 `token`/`token_type`/`expires_at` 等既有字段。
2. **后台管理员登录** `A-AUTH-01`：FormRequest 校验账号密码格式，`Hash::check` 对 `admin_users.password_hash`，必须 `status='active'`；更新 `last_login_at`、签发能力 `admin` Token、返回 admin/roles/permissions（初始态）；账号不存在/密码错误/禁用统一 `401` `40103` “账号或密码错误”；登录成功/失败写 `operation_logs`（失败 `admin_user_id` 可空、`actor_account` 快照；不记录密码/完整 token）。
3. **Token 过期**由 Sanctum `expiration` 配置统一控制；演示初始建议 7 天，可通过环境配置调整；请求库自动比较过期时间；不新增 `expires_at` 字段。**未定义 Refresh Token**，不签发或自动刷新，按单 Bearer Token 生命周期管理。
4. **退出** `U-AUTH-02`/`A-AUTH-02`：删除当前 token（revoke current）；后台 logout 写 `operation_logs` 退出；前端本地清理属前端责任。
5. **禁用账号**：`A-USR-03` 禁用用户或 `A-RBAC-05` 禁用管理员时撤销该账号全部 token，且当前/以后请求也检查账号状态，`status='disabled'` 返回 `401/40102`（非登录接口）；登录接口禁用仍 `40103`，不泄露禁用状态。
6. **管理员重置他人密码** `A-RBAC-06`：hash 写入、`must_change_password=true`、撤销该管理员所有 token；`A-AUTH-04` 改当前密码：transaction 写新 hash、必须变 false、撤销其他 token 保留当前 token；不将密码/确认明文写操作日志。

### 5.3 请求认证三态与中间件顺序

第四阶段定义的认证声明对每个接口固定如下：

| 声明 | 未携带 Authorization | 携带有效 Token | 携带无效/过期/撤销 Token | 账号被禁用（token 有效或按主键） |
|---|---|---|---|---|
| 公开 `none` | 公开数据 | 公开数据（不为用户身份改变访问范围；不强制认证；**免除**可选 token 校验） | 同公开（公开接口不强制认证）；相关规则仅公开真实身份无影响 | 公开数据仍按 none；不隐式用户上下文 |
| 公开/可选登录 `optional` | 按游客上下文公开数据；U-SP-04/U-ART-03 读取 `X-Visitor-Id` 或生成并响应头返回 | 按登录身份返回个性化/适用字段 | `401/40101`，**不降级游客** | `401/40102` |
| 需登录 `required` | `401/40101` | 按当前 `User`/`AdminUser` 执行后续 | `401/40101` | `401/40102` |

具体路由认证标志允许从第四阶段 API 清单映射为路由 metadata，不要逐 Controller 手写不一致判断。`optional` 需要“若请求实际带 Authorization，就必须校验并拒绝坏 token；不带则游客”；不可使用会吞失败的 `auth:admin` 默认降级实现误导三态。

**后台请求认证/授权中间件推荐顺序（概念桶，名称可依 Laravel 13 实际自定义）**：

1. 基础 web/api 组（JSON、路由、请求日志/RequestId 设置但不打印敏感请求体）→
2. **Guard / Token 认证**：解析 Bearer、确认 token 存在/未过期/未撤销、所属 `AdminUser`、Ability `admin`、`status=active`（以统一认证中间件返回 40101/40102）→
3. **RBAC Permission**：按该 API 固定权限码查 `permissions` 与当前管理员关联角色；`super_admin` 有核心全权，其他按 `role_permission`；缺 `40301`；超级管理员专属核心接口在 Service 中二次 `40303` 保护（不单依赖 matrix）；
4. **Route binding / 资源定位**（如 `/admin-users/{id}` 等，在 Service 或 scoped binding 下统一 `40401`）→
5. **FormRequest** 参数校验（`42201`/范围/日期枚举等），File 上传由 Media/Service 做真实 MIME/大小、`42203` →
6. Controller/Service；`A-*` 操作成功写 `operation_logs`（认证失败登录/退出由 auth service 写），`A-*` 通知失败补偿在业务提交后。

用户请求同顺序使用 `mini_user` 认证中间件；无后台 RBAC 权限码，而是用户上下文 + 资源归属校验（Policy/Scoped Query）。

### 5.4 资源归属与 Policy

- 只允许从认证 guard 获取当前 `users.id`，**绝不信任 body/query/header 的 `user_id`** 来查询或写入个人资源。后台管理另由管理员身份 + 权限码判定。
- 普通用户的预约、借用、活动报名、通知、收藏、浏览历史等：查询条件强制 `where('user_id', currentUserId)`；Action 取对应 model 后 `Gate::authorize` 或 Policy 校验 `resource->user_id === currentUserId`；不符合时依 API 明确定义返回 `40302`（资源存在但不属于当前用户）或 `40401`（不泄露他人私有数据存在性，如使用 scoped binding/不存在时）。
- 同一用户个人偏好/已读/取消都作用在本人资源；如 `U-BRW-02/03` 附件只允许申请本人的 `pending_review` 借用（不靠前端隐藏按钮）；`A-*` 管理员不因存在 admin 权限自动可访问用户私有附件，后台附件按 `borrowing.view`+申请/附件关系校验。
- 资源归属的 Policy 负责单资源判断，不替代 Service 的并发状态/占用量校验；管理员资源级权限不设计学院/部门数据范围。

### 5.5 RBAC 校验、权限加载与超级管理员保护

1. **权限加载**：权限码来源 `permissions` 表 + `role_permission` 与 `admin_user_roles` 关联；路由权限码以 `PermissionCode`/Route metadata 与 `A-*` 文档一致。当前管理员 `A-AUTH-03`（与登录成功）返回角色/有效 `permissions`；前端用它显示菜单/按钮，后端始终在自己的请求上读取/校验数据库/授权缓存。
2. **路由级权限中间件**：`RequirePermission('specimen.view')` 检查管理员 Authoritative permission（不因前端拥有列表而自动放行；不把 permission 作为前端传入参数）；没有返回 HTTP 403、业务 `40301`。但权限矩阵保护 `admin_user.create`/`role.update_permission` 不能仅看矩阵码，必须再在 service 校验实际 `super_admin` 角色：
3. **Policy/Controller 权限**：资源归属（用户策略）与后台 CRUD 资源级允许判断；控制器动作不可绕过路由权限；同权限下仍检查关系（例如有 `borrowing.view` 才读 A-BRW-03 附件；有 `activity.registration_view` 才读报名名单）。
4. **超级管理员保护**：`super_admin` 五类固定角色之一；同事务先对 `roles.code='super_admin'` 行 `lockForUpdate`（全局锁），其他角色按 `roles.id` 升序、权限按 `permissions.id` 升序、管理员按 `admin_users.id` 升序锁定，再校验调整后至少存在一名 `status='active'` 且关联 `super_admin` 管理员（否则 `40909` 并回滚）；`A-RBAC-10` 不能修改 `super_admin` 矩阵（只读全选，尝试 `40303`）。`A-RBAC-03` 创建管理员/分角色 `A-RBAC-07`、`A-RBAC-05` 停用管理员、`A-RBAC-10` 角色权限更新使用同一保护锁与顺序；冲突不得强改/跳过。
5. **权限变更生效**：角色权限矩阵/管理员角色变更/管理员停用成功后，事务提交时撤销受影响账号权限缓存（若启用）；下一次请求从 DB/重新缓存取最新权限；不以陈旧缓存继续放行。权限缓存非必须；未启用则直接实时查询数据库。
6. **全链路约束**：前端仅决定显示/隐藏菜单按钮，不替代后端；API 后端对每个请求检查真实权限码、Token 所属模型/Ability、账号状态，敏感给 `40301/40302/40303` 与 `40909` 精确响应。

---

## 六、API 路由与请求处理架构

### 6.1 路由文件组织与路由模型

- **Laravel 13 路由注册及前缀（唯一应用方案）**：Laravel 13 默认把 `api:` 文件挂到 `/api`，本项目在 `bootstrap/app.php` 的 `withRouting(api: __DIR__.'/../routes/api.php', apiPrefix: 'api/v1', ...)` 中将该文件设为 `/api/v1`（其余参数沿用 Laravel 13 设置）。**`apiPrefix` 仅作用于 `api:` 文件；不在 `withRouting(then: ...)` 中另外注册或加载 `admin.php`**，避免遗漏 `/api` 或重复前缀/中间件。`routes/api.php` 已在外层 `api` 中间件组内，普通 U-* 与后台路由共用这一层；内嵌后台分组为 `Route::prefix('admin')->group(base_path('routes/admin.php'));`，**不再重复声明 `middleware('api')`**。`routes/api.php` 定义普通 U-* 业务段（不加 `/v1`），`admin.php` 只加载这一次。`routes/admin.php` 的各条路由只声明 `/api/v1/admin` 之后的业务段，如 `/borrowings/{id}/returns`，不声明 `api`、`v1`、`admin` 前缀，也不额外声明 `api` 中间件；认证三态、Guard/Ability 与 RBAC 中间件仍在相应路由或后台分组显式声明，不用前缀代替中间件。**前缀归属**：`apiPrefix` 提供 `/api/v1`；`api.php` 的 admin 分组只提供 `/admin`；`admin.php` 提供业务段，参数由该路由提供。于是 `api.php` 的 `/specimens/{id}` 得到 `/api/v1/specimens/{id}`，`admin.php` 的 `/borrowings/{id}/returns` 得到 `/api/v1/admin/borrowings/{id}/returns`；不可缺 `/api`、重复 `/api/v1`、`/admin/admin` 或重复 `api` 中间件。开发时用 `php artisan route:list` 核对全部 URL 和中间件；本次只创建文档示例，不创建工程。
- 普通/公开 U-*（51 个）放 `routes/api.php`；后台 A-*（107 个）放 `routes/admin.php`，按上一项只加载一次。所有接口方法/路径/参数 **严格对齐第四阶段文档**（`/api/v1/specimens/{id}`、`/api/v1/admin/borrowings/{id}/returns` 等原文）；不得为了 REST 美观改已有路径，禁止通过控制器加兼容旧前缀。
- 每个路由显式绑定 Controller@method、认证声明（`none`/`optional`/`required`）、实际权限码（后台）、限流 name；`A-AUTH-01`/`U-AUTH-01` 为公开 none 等按第四阶段。
- 路由名建议 `admin.borrowings.return` 类或直接按 `route:list` 区分；Controller 命名 `Admin\BorrowingController@storeReturn`、`User\VisitReservationController@index`；命名只为开发维护，不等于改 URL/契约。后台与用户同名 Controller 放不同目录避免混用 Guard。
- `Route::model`/scoped binding 可按要校验的 `id`；绑定后的归属由 Policy+query（用户）和 Permission（后台）负责；模型不存在/软删/不可见统一业务 `40401` 的响应转换（不泄 SQL/堆栈）。
- 158 个 API 全部保留（含只有 GET 的统计/通知查询）；不为未确认功能新增导出/群发/预览/角色新增删除等路由；查询接口与写接口方法分离，GET 不写业务状态（浏览统计等 `GET` 副作用遵循 2.4 的允许规则：U-SP-04 `specimens.view_count` 与标本最近浏览 upsert、U-ART-03 `science_articles.view_count` 与文章最近浏览 upsert、U-ANN-02 公告浏览量；`U-SP-08` GET 读取/合并本人最近浏览、`U-SP-09` DELETE 清空，均不等于内容累计浏览量；GET 不生成定时提醒通知；应用实现按 API 文档的每个方法）。

### 6.2 Request 验证与 Resource 输出

| 层 | 规则 |
|---|---|
| FormRequest | 验证 Body/Path/Query 类型、必填/长度、枚举、日期格式、日期先后、分页 `page>=1`/`page_size` 1..100、排序白名单；失败抛 Laravel ValidationException，由异常层转为 HTTP 422、业务 `42201`，保留字段 `data.errors`。业务状态/并发/库存/名额/跨行资源规则**不**只在 FormRequest 中判断（Service 重验） |
| Service 内校验 | 状态机前置（如审核只能 `pending_review`）、实际库存/额度/剩余/超限/重名/关联存在且可操作、资源归属、幂等、角色超级管理员数量等；违反返回统一 ApiException（对应 `409xx/422xx/403xx/40401/503xx`） |
| Resource | 数组输出使用正式字段名/枚举/日期 ISO8601，绝不输出 hash、password、内部存储路径、完整 openid 给不相关端；隐藏由 model `$hidden` 与 Resource 共同保障；不自行生成 mock 默认值 |
| 分页 | Laravel `LengthAwarePaginator` 的 `items()` 与 total/page 信息映射到 **API 固定** `data.items` + `data.pagination{page,page_size,total,total_pages,has_more}`；不让 Laravel 默认 `data`/`meta`/`links` 暴露在正式响应或其他定制字段 |
| 成功/失败 | 成功统一 HTTP 200，响应 `{code:200,message:"获取成功",data:...,request_id:"req..."}`（以第四阶段正式 API 文档 5.1 为准）。失败也统一 envelope，`request_id` 每个响应包括成功都存在；创建同样 HTTP 200 不设 201 |

### 6.3 错误码与统一响应实施口径

- HTTP 表达传输/资源处理结果、业务码 `code` 表达业务原因；由 `ErrorCode` enum + `ApiException` 映射与第四阶段表一致：
  - 400 `40001` 请求 JSON 格式错误（无效 JSON、Content-Type 错误等）；
  - 422 `42201/42203/42204/42205/42206/42207/42208` 参数/文件/日期/数量规则；
  - 401 `40101` Token 缺失/无效/过期/撤销/模型或 Ability 不符，`40102` 账号禁用，`40103` 管理员登录统一失败；
  - 403 `40301` 无权限、`40302` 资源归属不符、`40303` 超级管理员核心配置保护；
  - 404 `40401` 资源不存在/不可见；
  - 409 `40901..40911` 状态/唯一/库存/名额/超还/异常/容量/超管/时段/闭馆冲突；
  - 429 `42901` 请求频繁；
  - 500 `50001` 内部异常、503 `50301` 运行期 `system_settings.id=1` 缺失/不可读导致的系统配置初始化异常；`REMINDER_ADVANCE_HOURS` 环境配置缺失/格式错误在启动/配置校验失败，另行处理，不与运行期业务 50301 混为一类；`42202` 仅手机验证码错误/过期。
- 字段错误放 `data.errors`（键与字段名一致）；业务错误按文档可能 `data=null` 或结构化的 `data`（例如 `40910` max_occupied），Resource/异常转换不得丢掉协议要求的 `data`。

### 6.4 158 接口模块维护索引（不新增/删任何接口）

| 端分组 | 模块 Controller 组（目标 URL 前缀） | 接口编号 | 数量 |
|---|---|---|---:|
| 小程序公开/用户 | Auth（`/auth/*`）/ User（`/user/*`） | U-AUTH-01..02、U-USER-01..05 | 7 |
| 小程序公开/首页 | Public（`/public/*` 或 API 文档实际路径） | U-PUB-01..03 | 3 |
| 小程序标本 | Specimen（`/specimens/*`、`/specimen-categories`） | U-SP-01..09 | 9 |
| 小程序预约 | Visit（`/visit-*`、用户预约） | U-VIS-01..08 | 8 |
| 小程序借用 | Borrowing（`/borrowings/*`、附件） | U-BRW-01..06 | 6 |
| 小程序科普/公告/通知 | Article、Activity、Announcement、Notification | U-ART-01..05、U-ACT-01..06、U-ANN-01..02、U-NOT-01..05 | 5+6+2+5=18 |
| **小程序合计** | | | **51** |
| 后台认证/RBAC | Admin\Auth、Admin\AdminUser、Admin\RolePermission | A-AUTH-01..04、A-RBAC-01..11 | 4+11=15 |
| 后台用户 | Admin\User | A-USR-01..04 | 4 |
| 后台标本/库存 | Admin\SpecimenCategory、Admin\Specimen、Admin\Inventory | A-SCAT-01..05、A-SP-01..09、A-INV-01..09 | 5+9+9=23 |
| 后台预约/借用 | Admin\Reservation、Admin\VisitSetting、Admin\Borrowing | A-VIS-01..13、A-BRW-01..08 | 13+8=21 |
| 后台内容/公告 | Admin\Article、Admin\Activity、Admin\Announcement、Admin\Banner | A-ART-01..11、A-ACT-01..11、A-ANN-01..06、A-BAN-01..06 | 11+11+6+6=34 |
| 后台通知/日志/统计/配置/媒体 | Admin\Notification、Admin\OperationLog、Admin\Dashboard、Admin\Setting、Admin\Media | A-NOT-01..03、A-LOG-01..02、A-STAT-01..02、A-CFG-01..02、A-MEDIA-01 | 3+2+2+2+1=10 |
| **后台合计** | | | **107** |
| **总计** | **26 个 API 模块** | | **158** |

> 表中 URL 前缀简写仅为分组；**逐接口真实 URL/方法/Query/Body/响应必须以第四阶段手册为准**，不要把简写的路径名当作新契约。接口文档修订记录（公开可选 Token 校验统一、PUT 完整/PATCH 部分等）同样属于后端实现依据，未定义接口不新增。

---

## 七、核心业务服务架构

### 7.1 标本库存（唯一库存写入点）

**不变量**：`total_quantity = available_quantity + borrowed_quantity + abnormal_pending_quantity`，四项均 ≥0；当前值存 `specimens` 四计数，流水 `specimen_inventory_logs` 每行一个 `balance_type`，同操作多指标共享 `operation_no`，`uq_inventory_logs_operation_balance(operation_no, balance_type)` 防同组重复，但**不能证明应写的另一条流水存在**。Service 锁标本、计算前后差值、写齐该动作应有组合，再读/断言重复/恒等式、提交，否则整事务回滚。

| 业务动作（API） | 事务内锁顺序 | 库存计数变更（N 为数量） | 必须写齐的流水（N，`operation_no` 同组，`change_type`） |
|---|---|---|---|
| 正常入库 `A-INV-03`（幂等键） | 锁标本（`specimens`）→ 更新、写流水；入库成功写日志 | total +N，available +N；其余不变 | `total` +N、`available` +N；`inbound`；`balance_type` = total/available |
| 盘盈补增 `A-INV-04 increase`（幂等键） | 锁标本→更新/流水 | total +N、available +N | 同上两步的 `adjust_increase` |
| 盘亏核减 `A-INV-04 decrease` | 锁标本；校验 `available >= N`，不足 `40903` 回滚 | total −N、available −N | `adjust_decrease`：total −N、available −N |
| 转入待修复 `A-INV-04 transfer_to_abnormal` | 锁标本；校验 `available >= N`；建损坏异常 `pending_repair`；更新库存 | available −N、abnormal_pending +N | `transfer_to_abnormal`：available −N、abnormal_pending +N；流水/异常同 tx 且关联 `anomaly_id` |
| 实际借出 `A-BRW-07`（幂等键） | 锁借用申请→锁标本；状态 `pending_lend`、3边界（申请数量、可借、借出唯一 `borrowing_id`） | available −N、borrowed +N | `borrow_out`：available −N、borrowed +N；插入 `specimen_borrowing_lends`、状态 `borrowed`、日志同 tx |
| 完好归还 `A-BRW-08`（good>0） | 锁借用申请→锁标本；状态/剩余校验；插入 return | borrowed −N、available +N | `return_good`：borrowed −N、available +N |
| 损坏归还（damaged>0） | 同上；写 return 与损坏异常 `pending_repair`；要求 `anomaly_note`非空；不释放可借 | borrowed −N、abnormal_pending +N | `return_damaged`：borrowed −N、abnormal_pending +N；异常关联 return 同 tx |
| 丢失登记（lost>0） | 同上；写 lost 异常 `registered`；要求 `anomaly_note`；total 扣减 | borrowed −N、total −N | `return_lost`：borrowed −N、total −N |
| 损坏修复完成 `A-INV-08`（幂等键） | 锁异常→校验 `damaged+pending_repair`→锁标本；更新异常为 `repaired` 处理人/时间/note | abnormal_pending −N、available +N | `repair_completed`：abnormal_pending −N、available +N；异常终态与流水同 tx |
| 损坏报废核销 `A-INV-09`（幂等键） | 同上；更新 `scrapped`、处理人/时间/note | abnormal_pending −N、total −N | `scrap_writeoff`：abnormal_pending −N、total −N |

> 混合归还一次提交含 good/damaged/lost >0 时：同事务中按变动类型分别生成完整流水组（独立 `operation_no` 每组两条；共享 `borrowing_return_id`），每组数量/方向校验；任一异常/流水失败，插入 return、所有异常、所有流水、四计数、申请状态全部回滚。`uq_inventory_logs_operation_balance` 仅为重复写入的防重层；实际“应写齐 N 条”由 Service 的 ledger helper 断言，不满足时发生约束/完整性异常并回滚为 **50001**，不以缺行继续提交。请求 `A-INV-03/04/08/09` 幂等由 idempotency 服务放在事务入口前（第 8.4 节）；重复成功请求回同快照、同键异请求 `40902`。库存接口成功写 `operation_logs` 在核心事务内（整体回滚一致），不把成功库存写成失败日志导致误判。

**`operation_no` 与流水**：使用平台唯一编号（如 `OP-INBOUND-20261216-01`、`OP-ADJ-…`、`OP-BRW-…`、`OP-RET-GOOD-…`、`OP-RET-DMG-…`、`OP-RET-LOST-…`、`OP-REPAIR-…`、`OP-SCRAP-…`，与 API 输出兼容）；`operation_no` 在同一事务内唯一分组，所有指标共享；`before_quantity`/`after_quantity` 按 item 计算，`after = before + quantity_delta`，禁止只存净变化；是否成功以 DB 行数=期望组合与校验为准。当前数据库无专门库存操作队列表，不新增；在 Service 中生成唯一串（并发安全，如全局唯一随机后缀/UUID 风格）通过唯一约束兜底。

### 7.2 参观预约（时段、日期、闭馆与并发）

1. **公开规则/日期/时段** `U-VIS-01/02/03`：读 `system_settings.id=1` 规则（提前 `advance_booking_days`=默认14天，单次 `max_reservation_people`=默认15等；单行缺失/不可读返回 50301，环境 `REMINDER_ADVANCE_HOURS` 缺失/格式错误是启动配置校验失败，不归为此运行期 50301）；可预约日期从今天起允许天数范围、排除 `visit_closed_dates`；时段返回启用状态、容量、按该日期汇总剩余名额，不写业务状态、不保留每日名额计数表。缓存规则/可预约数据可在设置或时段变化后失效。
2. **统一预约并发锁协议（现有结构，不新增表）**：`system_settings.id=1` 作为单一协调行，所有改变预约可用日期/时段/容量的写入事务统一按 **`system_settings.id=1` → 相关 `visit_time_slots`（多条时 `id ASC`） → 校验/修改业务数据** 顺序获取行锁。应用以下六个动作：`U-VIS-04` 提交预约、`A-VIS-08` 新增时段、`A-VIS-09` 修改时段、`A-VIS-10` 启停时段、`A-VIS-12` 新增闭馆日期、`A-VIS-13` 删除闭馆日期；禁止混用另一套 advisory lock 或跳锁。预约记录变更（审核/取消/到馆登记）按 `visit_reservations` 行锁处理，不与配置锁并发冲突。
3. **提交 `U-VIS-04`**（按上述协议；幂等键）：
   - `DB::transaction` 中先 `system_settings.id=1` `lockForUpdate()`，再锁目标 `visit_time_slots` 行；
   - 读取核验 `system_settings` 行存在/可用、时段 `is_enabled=true`、日期在今天～提前天数内、非闭馆日期（`visit_closed_dates` 未删）、`party_size >=1`、`party_size <= system_settings.max_reservation_people`；
   - 按该日期+时段聚合所有 `status IN ('pending_review','approved')` 的 `party_size`，校验 `party_size_sum + new <= visit_time_slots.capacity`；不够 `40904`；
   - 核验暂无当前用户同日期+时段有效预约（`pending_review/approved`，DDL 部分唯一索引 `uq_visit_reservations_active_user_slot` 兜底 `40905`）；
   - 写预约 `pending_review`、保存 `slot_name`、`slot_start_time`、`slot_end_time` 快照（时段配置/名称后续不改历史快照）；用户端提交不额外写管理员操作日志，提交后返回预约；
   - 约定错误：闭馆/超日期窗口 `42204`，时段停用 `40901`，容量不足 `40904`，重复有效预约 `40905`；运行期规则行缺失/不可读返回 503/50301。
4. **状态流转** `A-VIS-03` approve/`A-VIS-04` reject/`A-VIS-05` admin cancel/`U-VIS-08` user cancel：锁定 `visit_reservations` 目标行（申请归属用户由 Policy 校验）；只允许 `pending_review`（取消还可按 API 对 `approved`）等正式转换，条件写入；拒绝/取消状态置 `rejected/cancelled` 即不再计入占用（不用手动减计数器），批准保留占用；记录审核/取消字段、原因必填按接口；事务提交后才生成相应 `reservation_*` 通知（失败不回滚）。
5. **人工到馆登记 `A-VIS-06`**：锁预约、`status='approved'` 才可；`arrival_result=attended` 时 `1 <= actual_attendee_count <= party_size`，`no_show` 时 `actual_attendee_count=0`；写 `completed`、到馆结果/人数/登记人/时间/备注；非法人数 `42206`、非法状态 `40901`；不改变历史占用计数口径；不得在 GET 中执行该业务登记。
6. **时段配置与闭馆日期维护（固定协调锁顺序，后台动作写操作日志）**：
   - `A-VIS-08` 新增时段：事务先锁 `system_settings.id=1` 再写 `visit_time_slots`；新增时段也必须该顺序，从而与闭馆日期维护和各时段写入互斥，不会绕过锁；合法 `start_time<end_time`、`capacity>0` 等校验按正式 API。
   - `A-VIS-09` 修改容量时段：锁 `system_settings.id=1` → 锁对应 `visit_time_slots`；若调整 `capacity`，按受影响未来日期各汇总 `pending_review+approved` `party_size`，新容量不得低于任一日占用，否则 `40910` 回滚；更新配置，预约快照不修改。
   - `A-VIS-10` 启停时段：锁 `system_settings.id=1` → 目标 `visit_time_slots`；停用保留已有有效预约但新的预约提交需被拒（提交时校验 `is_enabled=true`）；更新 `is_enabled`，不设物理删除接口。
   - `A-VIS-12` 新增闭馆日期 / `A-VIS-13` 软删除闭馆：锁 `system_settings.id=1` → 按 **`visit_time_slots.id ASC`** 锁定相关/全部时段行 → 检查目标日期是否存在 `pending_review/approved` 预约；存在返回 `40911` 回滚；无有效预约时才插入/软删除 `visit_closed_dates`；软删保留历史，操作审计落 `operation_logs`。
7. **所有数量判定以锁后当前 DB 的值聚合**，不维护无锁 daily quota/counter，不靠 `READ COMMITTED` 直觉；任何冲突回滚；缓存失效放事务提交后，不能用缓存剩余名额代替容量校验。

### 7.3 标本借用（申请→审核→借出→归还→异常）

- **单标本多件申请** `U-BRW-01`：FormRequest 校验字段/日期；事务中锁标本（验证 published/allow_borrow/available_quantity，申请数量上限；不足 `40903`），写 `specimen_borrowings`（`pending_review`），**不扣库存、不写 lend/流水**。同字段/同请求幂等键重试只建一申请（幂等服务）。
- **审核** `A-BRW-04` 通过/`A-BRW-05` 拒绝：锁申请，校验 `pending_review`；通过改 `pending_lend` 且不扣库存；拒绝改 `rejected` 并写审核必填原因；写事务内操作日志；事务提交后生成 `borrowing_approved/rejected` 通知，通知失败不回滚。其他状态 `40901`。
- **取消** `U-BRW-06` 用户仅 `pending_review` 可撤回（本人 Policy）；`A-BRW-06` 待审核/待借出管理员可取消且原因必填；事务锁记录置 `cancelled` +取消来源、取消人/时间/原因；尚未借出则不改库存；其他状态 `40901`；可取消幂等按正式 API 明示。
- **实际借出登记** `A-BRW-07`（幂等键）：
  1. `beginTransaction`，**先锁借用申请 `specimen_borrowings` → 再锁标本 `specimens`**；
  2. 校验状态 `pending_lend`、尚无对应 `specimen_borrowing_lends`（唯一 `borrowing_id`）；`actual_quantity>0`，`actual_quantity <= request_quantity`，且 `actual_quantity <= specimens.available_quantity`；不满足 `40903/42205`（状态 `40901`）；
  3. 插入实际借出（`actual_quantity`、`lent_at`、经办人、`remark`），调用 Inventory（同一 tx）`available −N`/`borrowed +N` + 两条 `borrow_out` 流水；申请状态改 `borrowed`；写操作日志；
  4. 校验库存恒等式/流水双行、提交；幂等重试回同结果，return 失败整体回滚。不存在“审核通过即扣库存”。
- **归还验收** `A-BRW-08`（幂等键）：
  1. 事务先锁 `specimen_borrowings`（校验状态 `borrowed/partially_returned`）→再锁 `specimens`；
  2. 计算剩余未还=`actual_quantity − SUM(good_quantity + damaged_quantity + lost_quantity)`（read from `specimen_borrowing_returns` under logical domain），校验本次三类合计 >0 且 ≤剩余，超 `40906`；损坏/丢失>0 要求 `anomaly_note` 非空（`42207`）；
  3. 插入 `specimen_borrowing_returns`；按好/损/失每个>0在**同一事务**调用 Inventory 更新 borrowed/available/abnormal/total 四计数并按类型生成完整流水组（好可用 `return_good`、坏 `return_damaged`、丢 `return_lost`，各自 `operation_no`，共享 `borrowing_return_id`）；坏创建 `specimen_inventory_anomalies` (`damaged + pending_repair`, `reason=anomaly_note` 拆分，处理字段 NULL)，丢创建 `lost + registered`（处理字段 NULL，reason必填）；更新申请状态：仍有未还 `partially_returned`，否则 `returned`；记录归还验收经办/时间；操作日志；
  4. 校验恒等式/每类流水完整、提交；全部完成状态 `returned` 时事务提交后生成 `return_completed` 通知（失败不回滚）。`actual_quantity` 不改，后续剩余从返回历史计算；不引入归还汇总冗余字段；归还记录不存 `total`。
- **异常后续**：只针对损坏 `pending_repair` 可 `A-INV-08` 修复（`abnormal_pending−N/available+N`、`repaired`、处理三字段）+`A-INV-09` 报废（`abnormal_pending−N/total−N`、`scrapped`+三字段）；丢失 `registered` 无修复/报废动作且不计异常待处理计数；状态非法 `40907`、幂等重放不重复改库存。
- **逾期**：非独立状态；Service/查询输出由当前日期（Asia/Shanghai）、`expected_return_date` 晚于、状态 `borrowed/partially_returned`、剩余未还>0 实时派生 `is_overdue`；定时只发首次提醒，状态前后端不改；并发重复归还由锁申请+幂等键+DB唯一/CHECK兜底。

### 7.4 活动报名（容量与报名同一活动锁）

- **提交 `U-ACT-03`**（幂等键，事务）：
  1. `lockForUpdate()` 指定 `activities` 行；
  2. 校验活动未软删除、对小程序 `publish_status=published`，当前时间在 `registration_start_at/registration_end_at` 合法窗口且活动展示状态允许报名；活动结束/下架不接收；活动 `requires_review` 决定新状态为 `pending_review` 或直接 `approved`（无需审核自动通过）。活动需开始/结束时间、报名截止前置等按正式 API；
  3. 同锁事务中聚合 `activity_registrations` 的有效占用数（`status IN ('pending_review','approved','attended','no_show')` COUNT）；当前占用 >= `capacity` 返回 `40904` 名额不足；聚合后检查当前用户于该活动是否已有唯一 `(activity_id,user_id)`（`uq_activity_registrations_activity_user` 兜底），重复返回 `40905`；**实时统计而非计数器**；
  4. 插入一条报名占位（无审核直接 approved，否则 pending_review）；用户报名写入本身不写后台 `operation_logs`，仅后台审核/取消/到场管理动作按现有规则写；提交后不生成通知（报名本身无通知，只有报名审核结果/活动开始前定时通知）。
  5. 并发：与容量修改同样锁活动行，保证报名请求不会穿透旧容量/活动修改不会穿透新名额。
- **取消/撤回** `U-ACT-06`：用户本人有效报名且符合 API 允许状态（pending_review/approved 等）；`A-ACT-10` 管理员取消原因必填；事务统一按**先锁 `activities` 对应活动行 → 再锁目标 `activity_registrations` 行**，校验状态后置 cancelled 并释放占位（聚合自动不计）；历史不物理删；状态非法 `40901`。
- **审核** `A-ACT-08/09`：通过/拒绝待审核报名；事务锁活动+报名，写审核人/时间/意见（拒绝 reason 必填）；通过占用不变，拒绝改 rejected 释放（不在占用状态集合）；提交后生成 `activity_registration_approved/rejected` 通知（去重，失败不回滚）。
- **实际参加/爽约** `A-ACT-11`（固定过程）：① 开启数据库事务；② 先 `activities` 对应活动行 `lockForUpdate()`；③ 再锁关联的 `activity_registrations` 报名行；④ 校验当前报名状态为 `approved` 且活动结束时间已过（按 Asia/Shanghai 当前时间）；⑤ 更新状态为 `attended` 或 `no_show`，记录实际登记时间、经办管理员及备注，写后台操作日志；⑥ 校验/提交事务。这两状态**仍占名额不释放**；非法状态/未结束时点 `40901`；不可以在提交报名时预写参加结果。提交报名、容量修改、审核、取消、到场全部保持 `activities` 在 `activity_registrations` 之前。
- **活动容量更新 `A-ACT-04`**：锁同一 `activities` 行，重聚合占用数（四状态）后校验新 `capacity >= occupied`，不满足 `40908` 回滚；容量变更与报名提交/取消/拒绝串行；活动时间窗口字段须满足备案 `end_at>start_at`、报名窗口与开始先后；活动状态发布走 `A-ACT-05`，下架/草稿不删报名历史。
- **统计口径**：当前占用数四状态；历史报名总人数所有状态行；实际参加仅 attended；爽约仅 no_show；剩余名额 = capacity − 当前占用（报名窗口内有意义）；`A-ACT-07` 的 summary 计算与规则一致。

### 7.5 文章/标本浏览与收藏/浏览量

- **通用规则**：登录用户只记录本人个人历史；游客不写任何 `specimen_browse_histories`/`science_article_browse_histories`；内容浏览量（标本 `U-SP-04` 写 `specimens.view_count`、文章 `U-ART-03` 写 `science_articles.view_count`、公告详情 `U-ANN-02` 单行原子累计 `announcements.view_count`）与个人历史、与收藏数不同口径；浏览历史表不以总浏览量代替，`U-ANN-02` 不写个人浏览最近历史。
- **详情 GET 允许的浏览量副作用**：`U-SP-04` 标本 / `U-ART-03` 文章详情按 30 分钟访客稳定键（`campus:view:{type}:{id}:user:{user_id}` 或 `:guest:{visitor_id}`，TTL 30 分钟）缓存去重，占位成功后对主体 `view_count` SQL 原子递增；同一访客重复命中不增，超时可计数。`U-ANN-02` 公告详情不适用该 30 分钟访客去重，按正式 API 每次成功访问通过单行原子 SQL 累计公告浏览量，不新增事件表，不改其他 GET。访问缓存锁/占位失败不阻塞详情正常返回；统计更新失败写运行日志但不破坏详情读取，不以内存计数或新增浏览事件表承载浏览量。
- **个人最近浏览**：`U-SP-04` 登录访问标本时 upsert `specimen_browse_histories(user_id, specimen_id)`（更新 `last_viewed_at` 与个人浏览次数，约束以既有唯一组合为准）；`U-ART-03` 登录访问文章时 upsert `science_article_browse_histories(user_id, science_article_id)`（既有唯一组合）；游客都不写个人历史，且与浏览量分开。`U-SP-08` GET（`/api/v1/user/browse-history`）按 `target_type=all|specimen|article` 读取当前用户的两张最近浏览表并返回各自个人浏览次数/可访问状态（不产生内容浏览量）；`U-SP-09` DELETE 清空本人指定/全部浏览记录，**不递减**任何内容 `view_count`，不新增事件表。普通 GET 不生成 `reservation_upcoming`、`borrowing_due`、`borrowing_overdue_first`、`activity_upcoming` 定时提醒通知。
- **收藏** `U-SP-05/06`、`U-ART-04/05`：记录属于当前用户；使用 `INSERT ... ON CONFLICT DO NOTHING`（自然幂等）或唯一 catch 不报重复；取消不存在也返回未收藏幂等；不删目标内容；帖子下架/删除不出现在公开列表/可用性按规范；收藏数可动态 `COUNT` 或短缓存（不能成为不准确的事实）；`U-SP-07` GET（`/api/v1/user/favorites`）按 `target_type=specimen|article` 查对应收藏表并限当前用户，返回目标可用性；文章关联不存在不虚构。
- **热门标本** U-SP-02 `view_count DESC, favorite_count DESC, id ASC`；收藏数 secondary 需聚合/受控查询或缓存，按 30～60s 可失效；下架不公开。文章不写条目事件明细。首页/公开列表缓存须过滤 `deleted_at`/published/可用状态；发布、下架、删除、收藏/视图/分类改动按第 10 章失效。

### 7.6 通知与操作日志

**通知（站内自动生成，不新增管理员发送）**：

1. 类型/业务关联按 API 11.2（11 类）：`reservation_approved/rejected`、`reservation_upcoming`、`borrowing_approved/rejected`、`borrowing_due`、`borrowing_overdue_first`、`return_completed`、`activity_registration_approved/rejected`、`activity_upcoming`；分别关联 `visit_reservation_id`/`specimen_borrowing_id`/`activity_registration_id`（业务类型对应 CHECK）。
2. 生成事件/去重键：`dedup_key` 由 `user_id + notification_type + business_type + business_id` 构造（与实际表唯一约束一致），同业务同用户同类型只生成一条；首次逾期用独立 `borrowing_overdue_first`，重复扫描/重试不重复；通知在业务事务 commit 后发给 NotificationService（可同步写或队列，按配置），失败记录运行日志/失败任务，支持重试，重试再加唯一约束兜底；**不回滚业务，不阻塞成功响应**。
3. 读取：`U-NOT-01/02/03/04/05` 只允许本人（Policy/SQL `user_id`）；未读= read_at null；`U-NOT-03/04` 设 read_at；后台 `A-NOT-01/02/03` 只读、不发送/不群发/不代用户已读；无群发表，无订阅消息、无推送供应商。业务目标不存在/软删除时返回协议规定 `target_exists` 等字段。
4. 提醒由 Scheduler 定时任务（含可重跑的失败重试扫描）负责，**不由 U-SP-04/U-ART-03/U-ANN-02 等普通详情 GET 生成通知**；`reservation_upcoming`/`borrowing_due`/`activity_upcoming` 同一时间基准读取部署配置 `reminder_advance_hours`（部署模板提供默认 24 小时，实际环境须为正整数；缺失/格式例外启动失败，不在运行期静默回退），检查“预计发生时间 − now <= 提前量且尚未触发”的已确认有效业务；首次逾期查找 `borrowed/partially_returned` 且 `today > expected_return_date` 且 `remaining>0`，不依赖同一提前量，只发一次。标签运行时算，不改业务状态；去重只靠 `dedup_key`。通知任务失败/漏派发时的恢复边界见 10.2。

```mermaid
flowchart TD
    B["审核/归还完成等业务 tx 提交成功"] --> EV["派发通知生成（同步/队列提交后）"]
    EV --> K["类型 + user_id + 业务类型/Target<br/>构造 dedup_key"]
    K --> T["事务查是否存在或 INSERT (dedup_key unique)"]
    T -->|"已存在/唯一冲突"| SKIP["幂等忽略，不计错误"]
    T -->|"新建成功"| N["notifications 行 read_at=null"]
    T -->|"DB/任务失败"| F["写运行日志/失败任务（不回滚业务）"]
    F --> R["稍后重试/扫描；同 dedup_key"]
    R --> T
    C["Laravel Scheduler<br/>提醒扫描/首次逾期扫描（非详情 GET）"] --> A["候选预约/借用/报名<br/>读环境配置 = reminder_advance_hours"]
    A --> EV
```

**通知恢复边界**：业务事务提交后生成通知为非核心但需补偿的后处理。推荐在 Service 提交后同步由 `NotificationService` 用相同 `dedup_key` 幂等插入；失败只记 Laravel 运行日志/失败任务记录，不回滚事务。如果进程在业务提交后、通知写入或队列派发前退出，单靠内存触发无法发现；**恢复需实现一个可重跑的通知核对/补偿任务**（Scheduler 或失败任务重试），按已提交事实（例：`A-VIS-03/04` 对应的预约 `reviewed_at/status/reviewer`、`A-BRW-04/05` 的 `reviewed_at/status`、`A-BRW-08` 归还完成后状态 `returned`、`A-ACT-08/09` 的报名审核状态与审核时间；以及后续提醒扫描覆盖仍未生成提醒的有效预约/借用/报名）扫描候选，按业务/用户/type 构造同一 `dedup_key` 执行 `INSERT ... ON CONFLICT DO NOTHING`。`operation_logs` 可辅助追溯已完成的管理员审核/借出/归还动作，但不作为唯一依据（用户申请/撤回等用户动作可能无管理员日志；`operation_logs` 不新增事件表/不可替代业务状态）。核对任务与消息队列至少一次送达语义下的重复生成由 `notifications.dedup_key` 唯一约束消除；在未配置/未运行可重跑补偿或队列驱动不可用前，**不承诺通知必然送达**，核心业务仍成功。补偿本身是独立幂等任务，不改变/回滚库存、预约、借用、报名、审核主状态，不把业务事务交给队列。

**操作日志**：

- 后台每次写业务成功（登录成功/失败、退出、所有 A-*）在同一数据库事务内追加 `operation_logs`（`admin_user_id` 可空仅登录失败、`actor_account` 等快照，业务字段按表字段）：记录 action/module/target、摘要、`detail` JSONB（只必要的变更快照，不含密码/Token/私有材料）、IP、User-Agent、created_at；任一步失败整体回滚业务与审计，不静默掩盖日志失败。登录失败日志在登录流程独立写入。
- `A-LOG-01/02` 只读、筛选（admin/module/action/event/date/keyword）、分页；不提供更新/删除/物理清理接口；不按主键级联删除（表/外键规则保护历史）；不新增 operation_logs action 快照表。

---

## 八、数据库访问与事务并发设计

### 8.1 Eloquent 与查询规范

- 31 个模型与真实表映射（见第三阶段第 5 章数据字典与第 6 章汇总清单列名与关系）；foreign keys、model `$fillable` 仅白名单可写字段（请求白名单再映射；防 mass assignment）；`casts` 布尔/int/date、JSONB detail 数组、notice/enum cast 和 date/timestamp 统一；`SoftDeletes` 仅 specimens/articles/activities/announcements/banners/visit_closed_dates；`system_settings` 单行 PK 不递增；attachment 使用 `uploaded_at` 无 cre/upd 模型；
- 需预加载：relation `with`/`load` 避免 N+1；列表分页用 query builder 投影+必要时 `with`，详情的图集/历次归还/异常不无界拉全表（按既有接口返回范围/分页）；统计使用 SELECT 聚合 `COUNT/SUM`，不要拉实体后循环；
- raw SQL 仅必要的 `FOR UPDATE`/复杂聚合/`on conflict`；表名/列名/criteria 全部代码内白名单，不拼用户输入；所有值参数绑定（Eloquent/Query Builder default）；ILIKE escapes `%/_` 防止用户模糊通配；禁止 `DB::raw` 包含请求 sort/field 原文；PostgreSQL `lockForUpdate` 中不对 aggregate 做不存在的行锁（例如无活动的行分析）。
- **事务要求**：关键写 Service 内通过 Laravel DB transaction 包裹（`DB::transaction(..., attempts)` 仅用于可安全重试的 deadlock/序列错误，业务异常不重试）；手动begin/commit容易漏 rollback，优先 closure；事务内无外部 HTTP/文件存储删除/队列 dispatch；异常抛回/转 ApiException、数据库异常记录后回滚。隔离级别以 PostgreSQL 默认 Read Committed + 显式锁保证本项目关键路径（需 SERIALIZABLE 时仅在测试证明必要，不在当前未确认引入全局改隔离）。

### 8.2 约束、Service 校验与锁的分工

| 责任层 | 负责 | 不负责 |
|---|---|---|
| PostgreSQL 约束/索引 | 单行可判规则：非负/库存恒等式 CHECK；外键 RESTRICT/级联规则、唯一/部分唯一 `uq_*`、CHECK 状态/枚举、JSONB 类型、时区时间；例如 `uq_inventory_logs_operation_balance(operation_no, balance_type)` 防重复 | 不替代跨表聚合、状态机、日期窗口/账号权限、应写齐全部流水的逻辑；唯一约束不保证业务全序列 |
| Service 层 | 权限/账号状态、资源归属、状态机、日期/时间窗口与容量、跨表/聚合计算、锁先读取最新行、事务内写全关联记录/流水/异常/日志、幂等、边界业务码 | 不假借缓存或 UI 保证约束，不只依赖数据库抛出 500；不把能数据库校验的都只做手写而无约束兜底 |
| 事务/行锁 | 多表原子提交/回滚、锁顺序统一防止超卖/超占/超借、防检查后状态变化（超级管理员/预约时段等） | 不把 HTTP/外部存储操作放事务中，不指望时间 delay 解决并发 |

### 8.3 锁顺序表（与本项目真实操作一致）

| 业务用例 | 必须先锁对象 | 后续锁定对象 | 锁后重统计/校验 |
|---|---|---|---|
| 预约配置类：`U-VIS-04` 提交预约、`A-VIS-08` 新增时段、`A-VIS-09` 修改时段、`A-VIS-10` 启停时段、`A-VIS-12` 新增闭馆日期、`A-VIS-13` 删除闭馆日期 | **`system_settings.id=1`**（单一配置协调锁） | 相关 `visit_time_slots`（目标时段或闭馆涉及多条按 **`id` ASC**；`A-VIS-08/09` 等不换顺序） | 时段启用/日期规则/闭馆、按日/时段聚合有效 `pending_review+approved`、容量下限 `40910`、闭馆有有效预约 `40911`；写操作全部同事务；新增时段 `A-VIS-08` 同样受协调锁，不能绕过闭馆/时段并发控制；不过度使用 advisory lock |
| 预约状态：`A-VIS-03/04/05/06`、`U-VIS-08` | 目标 `visit_reservations` 行 | 无多行预约锁 | 按 API 状态机/到馆人数规则审核/拒绝/取消/到馆；勿与预约提交/配置修改双重锁序冲突；通知提交后生成 |
| `U-ACT-03` 提交报名 / `A-ACT-04` 容量 / `A-ACT-08` 审核通过 / `A-ACT-09` 审核拒绝 / `A-ACT-10` 取消 / `A-ACT-11` 到场登记 | 目标 `activities` 行 | 目标 `activity_registrations` 行（审核/取消/到场时） | 按四占用状态统计 `COUNT`、容量/唯一用户；容量更新不得小于占用（`40908`）；拒绝/取消不占；`A-ACT-11` 固定锁活动→锁报名（非“必要时”）、状态 `approved` 且活动结束后、未释放名额 |
| `A-INV-03/04` 入库/盘点调整 | `specimens` 行 | —（写入流水/异常） | 更新前后四计数、可借足够、创建异常（如转入待修）、写完整流水组与操作日志 |
| `A-INV-08/09` 异常修复/报废 | `specimen_inventory_anomalies` 行 | `specimens` 行 | 异常 `damaged + pending_repair`，应用库存变化 + 流水两条 + 三项处理字段；`processing_note` 必填，处理人/时间由当前管理员和事务时刻自动写入 |
| `A-BRW-07` 实际借出 / `A-BRW-08` 归还 | `specimen_borrowings` 行 | `specimens` 行 | 借出状态/双上限/无 lend（唯一 `borrowing_id`）；归还状态、剩余未还及三类量，查/写异常与流水 |
| `A-RBAC-03/05/07/10` 创建/停用/分配角色/调权限 | `roles` `code='super_admin'` 行作保护锁 | 其他 `roles.id` ASC → `permissions.id` ASC → `admin_users.id` ASC（适用时），再写关联 | 在锁后重算至少一名 `active + super_admin`；不能把超管矩阵改/删核心权限，否则 `40909/40303`（对应权限码见正式 API） |
| `A-SP-08` 图集排序/封面 | 目标 `specimens` 或图片集合中前置锁定（可锁 specimen 行再替换；与图片删除/上传串行），按行 ID 升序 | `specimen_images` 行更新（先全撤封面，再设封面，避免部分唯一索引冲突） | 请求必须覆盖当前全部图集，id 不重复/最多一封面；版本变化 `40901` 令刷新 |
| 收藏/已读/取消等自然幂等 | 唯一约束或目标行；不需要人为锁全表 | 只按当前用户写单行 | 重复请求返回状态成功/idempotent；无额外权限绕过 |
| 登录认证/退出与失败日志 | 登录成功事务更新 `last_login_at` + 签发 Token；失败写日志 | 普通登录不涉及多行业务锁；同账号凭据检查由请求内的 uid 查询/哈希校验完成 | 失败统一 `40103`；限流 middleware 按账号/IP |

**死锁处理**：所有多行写使用固定排序（上面表/对应 Service 封装 `lockByIds`/按角色权限用户保证升序），避免同功能反向锁。捕获 PostgreSQL deadlock/serialization failure 只对幂等/无副作用事务**有限次**重试（建议 1～2 次，退避），重放过且不再重复外部副作用；业务异常不 catch 重试；失败后返回 50001/记录含 request_id，客户端不通过自动盲目重试写变更。队列/后台任务对数据库暂时性错误有限重试另见缓存/任务。

### 8.4 幂等键服务

- 作用域严格 **`principal_type(user/admin) + principal_id + HTTP method + request path + Idempotency-Key`**；不混合两端，同键不同主体互不影响；不使用客户端 body `userId` 作为主体。
- **作用域与查询顺序**：先确认本逻辑域旧、新存储连续且所查覆盖完整，**再在仍生效的旧/新分区内查 Key**；全部覆盖且均无该 Key 才可原子首占。逻辑幂等作用域是 `logical_domain + principal_type + principal_id + method + path + key`，**`generation` 只是记录版本/分区，改变它不产生新作用域**。普通 Cache 未命中、仅查新代未命中或新代哨兵健康均不构成首次请求证据。适用接口：`U-VIS-04`、`U-ACT-03`、`U-BRW-01`、`A-INV-03`、`A-INV-04`、`A-INV-08`、`A-INV-09`、`A-BRW-07`、`A-BRW-08`（9 个）；文档未定义幂等键的接口不擅自改变其重试语义；收藏/取关/通知已读是自然幂等。
- 流程：认证（不同主体互不共享）→ 查 Key 前独立连接确认存储连续及旧代覆盖完整，在完整逻辑作用域内对**生效记录查找/原子占位**；已完整迁移时只保留迁移目标记录，仍有旧代回溯时跨各实际分区查重，新代不可替代未迁漏的旧代 → 只有覆盖全部有效历史且完整作用域没有占用/处理中/未确认冲突，才可作首次并进入唯一 Service 事务。占位记录规范化请求体指纹、提交状态/持久处理中标记、短租约和记录版本，独立于租约，切换代际不会换掉该逻辑作用域 → 执行事务 → 确认提交后保存该 HTTP/业务响应快照（成功 `code=200`）；只有明确回滚/未提交才释放处理中标记、不保存成功快照，并允许同键重试；提交不确定时留在处理中/结果未确认，不保存未经确认的成功快照，不解除标记，按下方规则核对后处理。同键同请求仍在处理时并发等待或返回 `40902` 提示稍后查询，同键不同请求 `40902`，不得重复执行库存/名额。业务结果快照不得长期保存 Token/敏感文件 URL；幂等成功不自动重放外部通知。成功快照和保护记录至少保留 24 小时，具体清理/TTL 仍待确认，不用短的自淘汰。
- **载体推荐**：采用专用幂等存储的原子占位、请求指纹、处理中标记与结果快照（适配的缓存/存储接口可复用 Laravel 组件，但独立 store 与普通展示 Cache 分开；具体实现仍待确认，不据本文认定 Redis 必须）。**幂等锁与 PostgreSQL 事务不是原子提交**，短租约/执行锁可能过期；file/database cache 也须满足部署并发下的原子性、可靠与隔离，不能假定普通集群已有共享原子；优先用独立专用连接，不把 file 不共享、Redis 易失、database cache 表在业务库同批清空等默认当成合格。部署和配置确保只允许经专用域访问，不以共享业务数据库连接顺带访问该 Cache 表；不新增 31 张业务表或字段，不靠业务唯一约束替代幂等键记录，详见下节。
- **异常中断恢复与保证边界**（Cache 与 PostgreSQL 不能组成绝对原子提交；租约可能在事务提交或回滚前到期，也可能在已提交但成功快照未写入时到期）：
  - 租约仍有效但连接断开/后续请求等待：处理中按短超时等待首请求，不并发重执行；超时或租约过期请求先查看/探测业务事实，不使用 `DELETE` 快照让同键重放核心事务。
  - **异常中断恢复**：业务事务已提交但应用在保存成功快照前异常退出时，先按同一幂等作用域读取保留的**处理中标记**，依据现有业务唯一约束、业务记录和 `operation_logs` 核对：如预约/借用最后状态时间、单申请唯一实际借出 `specimen_borrowing_lends.borrowing_id`、已有归还/异常记录、库存 `operation_no` 及对应 `specimen_inventory_logs` 完整组；库存操作可把请求关联的 `Idempotency-Key` 摘要/业务单号记在既有允许的审计 `detail`/业务字段中，现有字段不足时**不新增字段/业务表**。可确认本次已提交时不得再次执行库存/借出/归还/报名/预约写事务，返回能安全重建的结果或“已处理/请查看记录”的明确提示；暂时无法确认时保持/返回处理中结果未确认，**统一以 HTTP 500 / `50001` 响应**（不宣称已证明 Key 不存在），要求核验业务记录，不伪作第一次成功响应、不自动重放。
  - **数据库事务提交结果不确定**（COMMIT 响应丢失、提交阶段连接中断、驱动抛出提交异常但无法证明回滚等）：应用未必知道事务已经生效，与“已明确回滚”不同，**不得释放处理中标记、不得删除或覆盖原 Key 的占位后让同键重放，也不得自动重试写事务**。捕获数据库/Laravel 的 `DB::commit()` 失败后不假定已回滚；保持原处理中/未确认记录（配对记录写入遇到不确定须复核或交给既有重试恢复，不能作为已确认回滚去清除标记），响应只返回通用 HTTP 500 / `50001`（不向客户端泄露 SQL/堆栈），提示写入结果尚未确认、请勿自动重复提交，并以 `request_id` 关联运行日志排查。应用重启或租约到期后，先按既有业务事实核对：与请求对应的业务记录及已有唯一约束、单据及其 `operation_no` 对应的完整流水组、允许记录的本次 `operation_logs`，核对数量、类型、状态并检查是否有原成功响应快照；仅看到单条副作用或孤立审计不能证明整个事务提交。确认已执行不得再写，按可安全重建的结果或“已处理/请查看记录”提示回复；明确证明仅回滚且本次没有提交时，方可按回滚释放重试；仍不能确认则保留未确认状态并提示人工核验。数据库连接/依赖无法判断结果与当前 Cache 不可用是两种情形，但都不得绕过保护执行写操作；客户端同键核对仅返回已处理/未确认状态，不把读回失败当作未执行。同键再次到达时核验原记录后返回已处理/未确认，不自动重放核心写事务；仅在明确未提交且获准重试的规则下才允许执行。
  - 对已经明确以同一 `Idempotency-Key` 保存成功快照的重复请求返回原结果；不同键或请求体变化不是同一个幂等作用域，按正常新请求校验并由业务唯一约束/状态机裁决。若原成功响应快照不可重建，保证边界是**防止同一致命库存/名额/状态写操作重复执行**，不承诺每次都能复现原 HTTP 响应体；通知/文件外部副作用由 `dedup_key`/清理补偿分别处理，不宣称跨数据库+缓存/队列的绝对原子投递。

  **两套状态与失败关闭**（具体驱动待确认，不新增数据库表/字段）：
  - **处理中标记不是可自动过期的执行锁**：短租约/原子执行锁只协调同一时刻谁在执行；原持有者的租约到期/失去锁时，原数据库事务未必已结束（提交也可能还在进行），下一次获得执行权也不能直接重放。到期后须等待或确认原事务的事实：可证明提交则不得再写，不能确认则保持处理中并拒绝重放，只有明确回滚且无残留写入才释放标记。处理中标记独立持久保留至事务回滚/业务失败确认后释放，或成功后记录成功快照并保留 24 小时；如成功快照写入失败，至少保留已提交/结果未确认状态，不退回可重新写业务的状态。能从现有业务记录确认已执行的仍禁止再写；不能确认的保持结果未确认。
- **专用幂等存储与连续性（待确认的独立基础设施方案）**：普通业务 Cache 的展示数据、短 TTL/验证码、浏览量去重可按策略失效、清理或重建；第 8.4、10.1 的幂等状态独立于其保留，默认另一份专用幂等存储，不复用展示数据键或清理任务。推荐评估 **独立 Laravel database cache 连接及权限受限的专用数据库 schema/表或独立库**（可仍用 PostgreSQL 服务，但须核实并隔离整库清空、恢复和备份策略，不与业务库同批清空或回滚）；须由运维提供、保证服务停止/重启及正常维护可可靠保留并按 BE-Q01 确认，未确认前不写成生产必需结构。可选经证实隔离且可靠保留的持久 Cache 服务或专用命名空间（Redis 仍未确认）；普通 file 或非持久 Cache 不天然具备跨实例可靠保留和清理隔离，不能仅因另设一个缓存名就宣称有连续性。专用 DB 方案建表/访问由开发前确认，表不列入 31 张业务表，不存完整 Token、私有 URL；上线前不创建基础设施或 Migration。
  - **连续性由存储保护与独立检查确认，不由查 Key 代替**：专用隔离连接（如专用 DB cache，或经证实隔离的 Cache 服务）不允许普通 `cache:clear`/自动筛选清理/跨组硬淘汰误删。配置记录并核对受控**逻辑幂等域**、**存储实例/持久卷**和发布配置**代际**：代际/域由实施方签发，清单放在与应用业务 DB 不同的运维配置/介质，发布、回滚、恢复流程**待确认**。连接只承载一个受控幂等域，普通业务 store 的 Cache 前缀不得与其重叠；共库/共用权限时不能只凭有前缀或另一个 logical domain 推出清理安全，应用与运维仍能清共用库或清未知后缀时连续性未确认。专用清理按逻辑域及精确键/范围，只清到期正/负记录与规定附件；禁止清理该域仍有效处理中/未确认记录或哨兵、代际记录等保护组件，不得用容量淘汰或通配清理。成功记录固定至少 24h，按成功时间而非可续期滑动 TTL，置于不可变的清理窗口；到期后只能按专用到期键整理并复核保护范围，处理中租约续期不能延长已到期成功记录保护，也不能因同域有较晚一条缓存 TTL 先删较早记录。**每次判定请求**在查客户端 Key 前读取独立连接上的持久域及发布态配置代际哨兵，并与受控配置比对，而非仅看插件状态：缺哨兵/无权限/连接或认证失败/域或代际不匹配、未初始化、发布切换未确认或恢复回滚、保留期或清理隔离无法证明，均在写业务前失败关闭。单独的不可变、固定保留且不随容量清理的域外发布记录（或只追加记录）用于辨识清除/恢复；读到越代或越代未解除时不得以旧域重放该 Key 或推断未使用，已确认的新域仍须通过独立检查。若哨兵和发布记录处于同一清空/回滚故障域、同时丢失或被越权改写，不保证检测到。健康探针、心跳、目标 Key 的 `exists`、可过期/可回收的单 Key 或不可跨实例读取的本地文件不能代替核对；这些检查**不证明历史上从未存在客户端 Key**，也不保证权限失控、介质损坏或不可信者下具有完整检测。
  - **旧 Key 在新代的覆盖**：`generation` 换号不改变逻辑作用域。在连续检查之后，所查分区必须覆盖全部有效旧记录（未到期成功、处理中/未确认在内）。分区清单与被迁移记录由受控部署流程校验；应用在放行首次占位或暂停写入前按此核对，不用新代单库哨兵代替。以下为主要情形：

    | 切换情形（下表称 A～D） | 应用查 Key 前和写前的实际规则 |
    |---|---|
    | A. 正常发布升级，原存储及记录完整 | 继续用原代查询；如确实另建新代，不得以健康新代替代原代记录，按 B 处理。 |
    | B. 存储迁移，旧代能完整迁移或继续查询 | 按逻辑作用域、状态完整复制校验旧记录（指纹/原响应/状态、原成功时间与边界不得变）。用可证明的原子作用域锁串行化同 Key 写入与迁移，复制时仍有未完成读取则仍查旧代；一份规范副本既可识别全部已生效记录时才只查它，不得漏另一份有效列表。迁移期间现写入不得只落一侧。 |
    | C. 旧代不可恢复，历史 Key 无法确认 | 受影响逻辑作用域的幂等写入口失败关闭（既有可见重复可回原记录，不得创建新代业务写）；无可用记录时不得以新代空表接受写，须待可信证据逐作用域证明适用保护期已过且无处理中/未确认，或凭回滚恢复原记录访问；“新代正常”不是恢复依据。 |
    | D. 新代已初始化但旧代入口或保护清单缺失或其校验不通过 | 先暂停受影响入口并查清域/接口；未列入清单不等于原作用域无 Key，某作用域校验成功不证明其余。无法限定缺口时扩大暂停；满足 B 的可查覆盖，或 C 的可信到期且无未决后才能恢复。 |

  - **跨代查找、暂停与恢复**：完整迁移并核对可唯一识别时查该一份，否则按受控顺序查所有仍生效的旧/新代，在跨代原子查重/Lock 后才允许新占位。搬运过程中的分区或权威索引可能滞留记录，也须包括在查找覆盖内。迁移保留处理中、未确认、未到期成功记录的原有状态；**切换代际不自动释放处理中/未确认，不提前结束原保护，也不为它延长规则**，先核对业务事实，不因新代有占用或空 Key 放行。旧代读能力由应用核对后才进入幂等解析。迁移或故障时暂停受影响的接口/主体写入口，无法限定影响时按逻辑域暂停，不阻止已确认查询或通知补偿。暂停不新增 API，写入前仍返回既有 **HTTP 500 / `50001`**。只有 A/B 的完整范围读取/迁移校验成立，或获得可信证据证明旧保护期已结束且无处理中/未确认才恢复；否则保守拒绝，不凭等待时长自动恢复。
  - **结果与真实边界**：完整迁移并校验后，能在保留的记录中核对确认同一逻辑作用域的指纹与状态，才按已处理 Key 回原结果或按规则对异 body 返回 `40902`；不能补出不存在的指纹/响应。未覆盖旧代先查重，旧代不能恢复或历史无法证明则持续拒未知写，直到确证旧窗口结束且无未决，或可信回滚恢复原检查条件。记录实际过期、覆盖已经完整时，正常查无方可首用。必需旧代不可查、权限/清理/隔离/连续性或迁移核验失败，均在写入前 **HTTP 500 / `50001`** 失败关闭（`data=null`、脱敏 message、`request_id`，不改 503/`50301` 边界）；已提交/结果未知不释放、不自动重放。单靠 generation、哨兵、迁移状态或业务日志不能找回任意旧 Key；业务唯一约束不等同全部幂等键索引。第 8.4 对跨存储非原子、同故障域整体丢失或不可控损坏的边界不变。

    **不能用新域或空新代掩盖旧保护**：不能通过给同业务作用域换逻辑 `domain` 或更名来规避旧 Key 保护，除非有可信证据证明无仍受保护的旧记录；等 24h 并不能证明无旧 Key，客户端仍可能在前次操作的保护窗口内重放旧键。如果取不到旧代，安全规则是拒绝该范围写入而非为健康新代放行；管理侧只能采用获准的停写、核实后恢复或可控窗口方案，不代表业务可无限期不可用。与旧记录同故障域的清空也可清掉哨兵和一切独立证据，系统**无法自动证明那些 Key 曾用过**，不能借改哨兵、新建 generation 或业务唯一约束断言可安全首用，不宣称绝对幂等或必然检测。跨代只读回查、完整性索引、可信到期的独立记录、停写和恢复流程所需的额外持久设施及权限**仍待确认**，不是现有能力。
  - **数据库唯一约束不是通用幂等键索引**：`U-VIS-04` 使用既有 `uq_visit_reservations_active_user_slot` 防同一用户/日期/时段的有效预约重复；`U-ACT-03` 使用既有 `uq_activity_registrations_user` 防同活动/用户重复报名；`A-BRW-07` 的 `uq_specimen_borrowing_lends_borrowing` 防同一申请重复实际借出；库存 `uq_inventory_logs_operation_balance(operation_no, balance_type)` 及完整流水组校验只能防同一库存操作流水重复/不完整。**`U-BRW-01` 等接口并无可唯一映射每个客户端 `Idempotency-Key` 的数据库约束**（例如不同借用申请不因同一 Key 唯一），`operation_no` 也不是客户端原始幂等键；已有约束仅在其业务范围内兜底，不声称覆盖全部九个幂等接口或能找回原响应。

### 8.5 对账与异常回滚

- 库存验算规则：每个写库存 Service 在事务提交前检查 `total = available + borrowed + abnormal_pending`、每项 ≥0、当前动作应有 `operation_no/balance_type` 组齐全且 `before/after/delta` 方向正确、同 `operation_no` 无重复 `(balance_type)`；任何不满足回滚并记录 50001，禁止把部分更新提交。
- 用户/测试可用库存详情 `invariant_ok`、流水组和 `A-INV-*` 数据核对；不建对账 Redis/新表。`DELETE` 等软删使用 `deleted_at`，不删其他表历史与审计；历史记录只增不改。

---

## 九、文件上传与私有文件访问

### 9.1 文件类别与边界

| 文件 | 上传入口 | 格式/大小 | 存储/元数据 | 访问 URL |
|---|---|---|---|---|
| 公共业务图片（分类图/文章封面/活动封面/轮播图） | `A-MEDIA-01`（`usage=specimen_category/article_cover/activity_cover/banner`）；返回 path 给各业务创建/修改字段 | 单文件 JPEG/PNG/WebP，≤10,485,760 字节（10 MB），以服务端真实 MIME+size 为准 | 公共图片位置；数据库只存 path，不存二进制；随机对象名 | 后端生成的受控公开 `image_url`，对应 API 返回 `image_url` |
| 标本图集（封面/排序/删除） | `A-SP-07` `images[]` 1～10 张/请求；`A-SP-08` 排序/封面；`A-SP-09` 删除 | JPEG/PNG/WebP，每张≤10MB，真实类型+大小校验 | `specimen_images` 元数据（标本 ID、image_path、original_name、mime_type、file_size_bytes、sort_order、is_cover 等）；公开存储 | 公共 `image_url`；每个标本 `is_cover` 最多一张，部分唯一索引兜底；删除真实对象在日志提交/存储协调后 |
| 借用证明附件（私有） | 仅小程序本人 `U-BRW-02` 上传（`POST .../borrowings/{id}/attachments`，一次一个文件）；`U-BRW-03` 删除；仅本人 `pending_review` 可写 | PDF/JPEG/PNG，≤10MB；DB CHECK 限制 10MB/MIME；真实 MIME/大小/状态校验 | 私有存储目录/私有读取策略，`specimen_borrowing_attachments` 元数据；无后台新增/编辑/替换/删除接口 | 不公开、无永久 URL；小程序/后台按权限通过 `U-BRW-05`/`A-BRW-03` 返回的短期签名 URL（建议10分钟即600s；`expires_in` 等正常响应约定）；原始 `file_path` 不暴露 |

**上传 API 约束**：A-MEDIA-01 与 A-SP-07 在上传时先校验 Laravel `UploadedFile` 有效、请求大小/数量、MIME（`finfo` 测试真实内容，不信任客户端 Content-Type、扩展名仅作为提示）；文件路径用后端生成随机名（`Str::uuid`/日期目录，不允许客户端原始路径、`../`、文件名当路径）；`U-BRW-02`（用户端）仅校验当前用户拥有该申请、状态 `pending_review`，不接受后台公用的 A-MEDIA-01；成功响应 `id/borrowing_id/original_name/mime_type/file_size_bytes/uploaded_at`。不额外增加 Cookie/下载/预签名上传新接口；后台 A-BRW-02 是借用申请详情，不是上传接口。

### 9.2 存储抽象与失败补偿

- `Filesystem` 抽象：把公共与私有存储空间分开（本地磁盘/对象存储适配器），`MediaStorage`/`PrivateAttachmentStorage` 对外仅提供 put/get/delete/signedUrl 等接口；具体对象存储供应商/桶/私有策略、签名算法 **待确认**。演示环境可用本地私有盘+公共盘和 Laravel `Storage`/签名 URL；不得把私有路径放 `public/`。
- 写文件与 DB 无分布式事务：先 `UploadedFile` 写入应用私有临时/受控存储，验证后移动/存对象；数据库写入元数据成功再确定响应；若写 DB 或后续业务提交失败，在 catch/提交失败后尽力删除已上传对象并记日志/补偿；若对象删除失败，记录待清理对象（运行日志/失败 job，**不新增业务表**）。事务内不执行内层文件 I/O；可在事务外先处理上传临时文件/验证、在 DB 事务中保存元数据、commit 后清理/转正，视存储实现明确补偿（推荐先写对象、DB 失败删除对象；DB 成功对象异常清理记录补偿）。
- 图片上传 `A-SP-07` 成功后执行/返回每图元数据，失败图片处理不伪装成功；删除 `A-SP-09`/审核前删除附件时先数据库事务删除对应记录再 commit 后删文件，删除失败/文件丢失记为清理警告，不恢复已删除 DB 记录或阻塞成功；封面排序 `A-SP-08` 有完整集合校验，避免部分唯一索引冲突。
- 私有附件文件存储需阻止直接公开路由/静态服务器访问；不把 path 永久 URL 写日志；操作审计只记录附件 id、业务主 id、管理员/用户主体，不写文件内容或签名 URL 明文（或按敏感字段脱敏）。

### 9.3 私有附件获取、授权与下载边界

- 小程序本人：`U-BRW-05` 校验 `user_id` 为该申请归属人后返回附件列表/访问地址；U-BRW-02/03 只本人 `pending_review`；不可按他人 borrowing id 取得。`U-BRW-05` 形态/响应遵从第四阶段；`U-BRW-03` 幂等删除且状态审核后拒绝（`40901`）。
- 后台管理员：`A-BRW-03` 需 `borrowing.view` 并校验附件属于指定 `borrowing`，只返回元数据+短期签名 URL（validity 10 min）；没有后台创建/删除/替换附件接口。若管理员角色无权限 `40301`，附件不存在/不属申请 `40401`。签名 URL 由 Laravel 使用配置的 private disk 生成并保持短时有效，签名 secret 不在环境外/代码中硬编码；签名 URL 不入持久化缓存/操作日志。
- 访问方式及错误边界：签名 URL 有效期内由浏览器下载/查看（不通过长期缓存）；按小程序归档/`A-BRW-03` 契约与 Web 架构，对于私有 URL 的**A-BRW-03 自身失败** `40301/40401/其他明确业务错误` 不重试；若是接口成功之后访问签名链接返回 HTTP 403/404/网络异常，不能直接认定为签名过期，只有明确确认签名过期时才允许重取 A-BRW-03 一次（后续再失败停止），URL 永久不写日志/本地存储；签名过期/撤销可重新请求新地址，不能绕过授权。
- 签名、本地私有域名、对象存储访问控制与服务端 guard 可并存；不新增附件 download API/后台附件上传编辑筛选接口；私有附件不转为公共图片。

---

## 十、缓存、队列与定时任务

### 10.1 缓存边界与键设计

**缓存原则**：展示数据、短期去重、验证码、可选权限缓存可由 DB 重建；幂等状态按第 8.4 节单独要求可靠保留，不用可清空的展示 store 或普通 TTL/淘汰策略处理，普通缓存清空不意味着幂等可以清空。库存四计数、名额、状态机、业务记录、权限表/审计由 DB 权威；展示/验证码失效失败可记录并靠短 TTL/下一次读恢复，不能使核心库存/状态事务失败或部分提交。普通 Cache 使用 `config/cache.php` 的展示 store，具体驱动（file/database/redis）仍待确认，**不在本项目确认 Redis 必需**；幂等若用 Laravel Cache 接口，由独立的幂等 store/专用连接配置承载，不得用普通 store 的 TTL/清理验证其连续性。

| 键前缀示例（建议统一 `campus:` 命名空间） | 内容/TTL | 失效条件 | 说明 |
|---|---|---|---|
| `campus:view:{type}:{id}:user:{user_id}` / `:guest:{visitor_id}`（`type` 仅 `specimen`/`article`） | 这两类内容详情的浏览去重占位 30 分钟；仅成功占位后原子 SQL 递增对应 `view_count` | TTL 自然过期；内容删除不依赖它 | 不建 view events 表；同一访客对同一标本/文章 30 min 只加一次；缓存故障不阻断详情；占位/递增失败记录日志，不补造已成功统计。**`U-ANN-02` 公告详情不进入此缓存，也不套用 30 分钟去重**：登录用户或游客每次成功访问均用数据库单行原子更新累计，不以浏览历史代替 |
| `campus:public:home:...` / `campus:public:specimens:...` / 文章/活动/公告/分类/设置 | 首页/列表建议 60s、分类/公共设置 5 分钟，按 API 约定 | 对应内容创建/发布/下架/修改/删除/分类或系统设置变化；分类启用禁用/轮播设定/预约规则变更 | 公共缓存不含登录用户收藏/注册状态；登录个性化字段实时查询；不存私有附件 URL；展示缓存类型依部分驱动条件确定 |
| `campus:view_slot:rules:{date?}` / `campus:reservation_rules` | 预约规则/可用日期/时段剩余展示（短TTL，60s/5min 按需求） | 系统设置更新、时段/容量/启停、闭馆日期变化；容量提交导致剩余可短 TTL 或后台即时失效（不拿缓存做校验） | 真实余量在 U-VIS-04 锁行后重算，缓存仅供展示，不反向信任 |
| `campus:sms:phone:{phone}` + `sms:attempts`/`sms:throttle` | 验证码哈希、TTL 5 min；发送间隔60s、窗口计数/失败次数 | 校验成功后清除（按正式 API）；重复频率返回42901 | 不落库/不日志验证码明文；开发演示允许配置固定测试验证码 |
| `campus:unread:{user_id}` / `campus:notice:overview:{user_id}` | U-NOT-05/个人中心概览短期30～60s可选 | 新建通知、单/全已读、账号清理、业务相关更新失效 | 未命中查 DB；用户隔离（key 带 user_id）；过期数据不能给用户 B |
| `campus:rbac:admin:{admin_id}:permissions`（可选） | 权限码集合，短TTL（5 min）或实时查 | 角色权限、管理员角色、管理员状态变化立即 forget；状态检查不受陈旧权限掩盖 | 若没有原子失效能力或不愿处理，则直接实时查询 `role_permission` 等（本科小表量可行）；不能存全站用一个 key 跨管理员 |
| `campus:idem:{logical_domain}:{generation}:{principal_type}:{principal_id}:{method}:{path_hash}:{key}`（专用幂等连接，非普通展示 Cache） | 指纹、处理中、提交结果和快照；成功记录按原成功时间至少保留 24h；代际切换不重置保护期或刷新计数 | 首个明确业务失败/明确回滚才释放；处理中标记不随执行租约到期而删；专用清理；代际切换/迁移不丢原作用域，不新增 31 张业务表或字段 | `generation` 只作版本/分区，不改变 `logical_domain+主体+方法+路径+key`；只有当前代、全部受保护旧代均可查、均无该键或已证实该作用域过期且无未决，才能首占。普通 `cache:clear`/展示失效不得影响；需旧查/迁移而未覆盖时暂停受影响写入口，HTTP 500 / `50001`，存储整体丢失无证据则拒绝未知写；详见 8.4 |
| 频率限制键 `campus:throttle:{scope}:{identifier}` | Laravel RateLimiter 计数窗口（管理员登录按账号/IP，发送短信 60s、请求过频） | TTL | 输出 429/42901（管理员登录统一 40103）；限流逻辑在 middleware/RateLimiter，不改认证状态判断 |

**失效实现**：展示数据在业务 Service 事务提交成功后（`DB::afterCommit` 或 commit 后代码）按键/标签 forget。标签驱动兼容性依 cache store 而不同；若未采用可用标签驱动，使用明确 key 清单/版本键前缀失效，不新增外部依赖。展示失效失败写日志且通过短TTL自愈；不可在事务中途清理缓存或异步失效失败导致事务回滚。所有缓存数据不包含密码/完整 token/openid 不必要信息/私有附件 URL。**普通展示、浏览量/验证码缓存、`cache:clear` 或通配/标签清理不得清理幂等键、代际哨兵或不可变丢弃标记**；幂等域在配置、权限、清理窗口中独立，清理仅采用专用维护入口，不随普通缓存失效或重建。幂等域与普通展示 Cache 的具体隔离方式见 8.4。

### 10.2 队列、通知异步与事务边界

1. **同步必须完成**：库存四计数+流水、预留时段占位、活动占用、借出/归还、审核/取消、RBAC 权限/角色、审计操作日志同事务（操作日志按 Service 契约）；任何超卖/超占/半完成风险由 DB 事务解决，不依赖队列最终一致。
2. **事务提交后**：通知生成（`NotificationService`）、失败通知重试、非关键缓存失效可选队列；可用 Laravel `DB::afterCommit` 或 controller/service 在事务闭合后投递 job（避免 `dispatch` 在 transaction 中导致 worker 提前读取未提交数据）。默认建议通知**同步尝试生成（事务提交后）**，演示环境可把通知生成/重试分派 Laravel Queue；具体 queue driver（sync/database/redis）和 worker/supervisor 部署待确认。进程在业务成功提交后、通知写入或队列派发前异常退出时，不能仅靠 `afterCommit`/内存回调/队列保证送达；必须由 Scheduler 的补发扫描（从已提交业务/审核/归还状态与 `operation_logs` 候选重建同 `dedup_key` 并幂等写入，覆盖 `reservation_upcoming`/`borrowing_due`/`borrowing_overdue_first`/`activity_upcoming` 等提醒）做有限重试；无新增表。队列/通知失败不回滚业务，也不把数据库+任务/缓存宣称为绝对可靠送达；补偿任务必须可重跑且不改核心状态。
3. **不把事务内写积分/库存/状态交给 job**；`GenerateNotificationJob` 只读取已提交业务事实并写通知，同业务类型/用户/目标唯一防重；job 重试不可回滚/篡改业务状态。队列 payload 只放最小 ID/类型/必要 context，不放 token、密码、私有附件 URL/内容。
4. **队列失败处置**：Laravel failed jobs 机制/失败任务记录（driver 是否 database/redis）可查询/重试，不能用删除失败记录掩盖。任务型通知与合格提醒生成不回滚业务；面向用户的成功响应不受通知失败影响。

### 10.3 定时任务、提醒与调度

| 调度任务（建议 Command/Scheduler） | 候选条件/处理 | 通知去重/频率 | 边界 |
|---|---|---|---|
| 预约临近提醒 `reservation_upcoming` | 预约状态 `pending_review/approved`（有效）且参观时间（visit_date+slot_start_time）落在现在+提前小时数内且尚未开始/未完成；由 Scheduler 扫描（含失败重试扫描），**普通详情 GET 不生成此提醒** | `dedup_key` 保证每个用户/预约/类型仅一次；不依赖每日重复状态；过期/已完成不发 | 读取部署配置 `reminder_advance_hours`；按 visit time 时区计算，只在有效时发 |
| 借用到期提醒 `borrowing_due` | 状态 `borrowed/partially_returned`、剩余未还>0、预计归还日/应还时间按规则落在提前窗口；同样 `dedup_key` | 同业务/类型仅一次；重试不增 | 不用该提醒任务改申请状态或扣库存 |
| 首次逾期 `borrowing_overdue_first` | 状态 `borrowed/partially_returned`、当前日期（Asia/Shanghai）晚于 `expected_return_date`、剩余未还>0；不依赖提醒提前量 `reminder_advance_hours` | `dedup_key` 唯一、`borrowing_overdue_first` 类型独立；每日/每次扫描不重复；逾期标签实时算 | 不改业务状态/库存；多次扫描/重试只写一次通知 |
| 活动开始提醒 `activity_upcoming` | 活动未删/已发布、报名状态为有效 `approved`（或按 API 规定 active 状态），距 `start_at` 到提前窗口时由 Scheduler 生成，普通详情 GET 不生成 | 同一用户/activity registration/类型一次；任务重跑不重复 | 不对已取消/拒绝/无效报名发；`attended/no_show` 已是历史不补发 |
| 失败通知重试/漏派发扫描 | failed jobs/日志待重试队列（可用同步/队列）；Scheduler 定期扫描已提交预约/借用/报名及审核/归还事件，补偿提交后未成功生成或派发的通知 | dedup_key 防重；有限次重试 | 失败不污染业务；记录 request/job/context ID，不刷屏不无限重试；进程在提交后通知写入前退出也可由该扫描补发，非绝对送达保证 |
| 可选维护（非业务必做） | 清理过期临时/公开媒体孤儿（与存储策略待确认）/已过期缓存；不改变 DB 业务数据，不新增对账业务表 | 任务日志+可观测 | 本项不改变需求范围，不强依赖 CloudBase/Redis 特性 |

**Laravel 13 执行方式**：使用 `routes/console.php` 或 `App\Console\Kernel`/Application bootstrap 中官方调度 API 注册调度（按 Laravel 13 实际默认骨架接入），由宿主 cron 执行 `php artisan schedule:run`（部署阶段确定执行者/间隔）。队列 worker 通过 `php artisan queue:work`（或 Laravel 13 官方支持方式）；worker 数量、进程托管、cron/调度方案属于部署阶段，待确认。时间统一按应用时区 `Asia/Shanghai`（`config/app.php`），HTTP 时间序列化按 API `+08:00`；配置均从 `config/` 读取，不在类中硬编码 24 相关值。

**提前量配置（与数据库运行期 50301 分开）**：`REMINDER_ADVANCE_HOURS` 是环境变量，经 `config/reminder.php` 统一成 `reminder_advance_hours` 的**正整数**，同一值读取用于预约临近、借用到期、活动开始三类提醒。项目部署配置模板提供 `REMINDER_ADVANCE_HOURS=24`，这是**部署默认值**；实际运行环境缺失/格式错（含非正整数）在应用启动或配置校验阶段失败并要求部署修复，**不在运行期静默回退 24，也不伪装成数据库运行期 `50301`**，不让业务请求继续以不确定默认配置运行。只有读取 `system_settings.id=1` 缺失/无法读取等**运行期业务配置**错误才按第四阶段 API 返回 HTTP 503 `50301`；DB 单行异常不回退假默认；A-CFG-01 返回只读有效值、无修改 API。配置校验失败不从 job 静默跳过。**`borrowing_overdue_first` 不使用提前量**，按逾期事实只生成一次。

---

## 十一、统一异常处理与响应规范

### 11.1 异常处理链

1. Laravel 全局异常处理器识别 `ApiException`、ValidationException、AuthenticationException、AuthorizationException、ModelNotFound/Route Binding、ThrottleRequests、QueryException/PDOException、文件/存储异常和系统配置异常，全部返回 JSON `{code,message,data,request_id}`；不将 Laravel 默认 HTML 错误暴露给小程序/Web。
2. 应用内使用 `ApiExceptionFactory`/`ErrorCode` 抛出带 HTTP/业务码/可公开 message/可选 `data` 的异常（例如 `ApiException::fromCode(ErrorCode::CONFLICT_CAPACITY…)`）；预期业务失败在 Service 明确抛出，不靠解析 DB 英文错误消息给用户。
3. 未捕获异常交框架处理并记录带 `request_id` 的运行日志（堆栈内部日志可含定位信息，对客户端只通用提示 `50001`）；生产环境关闭 debug/不返回 SQL/路径/堆栈；`APP_DEBUG=false` 由环境配置（部署待确认）。
4. Laravel 认证失败、授权拒绝、表单校验默认行为由自定义 renderer 转成项目业务码而不改 HTTP 语义：40101/40102/40103; 40301/40302/40303; 42201/42206/42207 等；参数类型/非法 JSON=40001。

### 11.2 响应 envelope 与 HTTP

- 成功：HTTP 200；`{code:200,message:"获取成功",data:<对象/数组/null>,request_id:"req_..."}`；创建/删除成功仍是200（不是201/204）；`data` 依 API 固定形状，集合为 `data.items` + 可选 `data.pagination{page,page_size,total,total_pages,has_more}`；非集合业务返回文档指定 `data`（如 `deleted:true` 等）。
- 失败：HTTP 按第四阶段（400/401/403/404/409/422/429/500/503），body 同 envelope；字段校验 error `data.errors` 对象（字段→消息数组），有些业务需结构化 data（如 `40910.max_occupied/new_capacity`、`40911.visit_date`）不得剥离；`data=null` 若接口契约说明。
- **`request_id`**：AssignRequestId middleware 在请求尽早生成（uuid/时间可读式 `req_YYYYMMDD_random`，保证不重复）；响应体和关键日志/异常用 `request_id` 关联；客户端错误按它定位，不依赖日志打印请求体。不使用第三方监控平台或复杂分布式追踪作为前提。

### 11.3 业务错误码与触发层（与第四阶段保持一致）

| 类别 | 典型 code | 触发/响应 |
|---|---|---|
| 参数/格式 | `40001/42201/42203/42204/42205/42206/42207/42208` | FormRequest/Service业务规则；422 `data.errors` 尽可能定位字段，文件 42203 |
| 手机验证码 | `42202` | 短信验证码校验过期/错误（按手机短信 API）；`42901` 发送频率限流，不擅增业务码 |
| 认证/登录/权限 | `40101/40102/40103/40301/40302/40303` | Guard/认证中间件/Policy/RBAC/superadmin 保护；前端只展示，服务端最终判定 |
| 资源/业务冲突 | `40401/40901/40902/40903/40904/40905/40906/40907/40908/40909/40910/40911` | 资源找不到/状态不能转换/幂等冲突/库存/名额/超还/异常状态/活动容量/超管最后一位/时段容量/闭馆有效预约，Service 校验及唯一约束冲突映射 |
| 限流/系统 | `42901/50001/50301` | 限流 middleware；`50001` 内部异常，包括数据库事务提交结果不确定/幂等状态核对不可用等已规定的失败关闭场景，统一 HTTP 500；**仅运行期 DB `system_settings.id=1` 缺失/不可读/读取异常**映射 HTTP 503/50301（业务配置初始化异常）；启动时 `REMINDER_ADVANCE_HOURS` 缺失/格式错导致配置校验失败、不等同于运行期 50301；不泄露内部错误，`request_id` |

### 11.4 日志与敏感信息脱敏

- 日志分级：应用异常/数据库失败/外部调用失败/队列失败用 `error/warning`，业务可预期 4xx 不逐条堆 stack（可 debug/info 记录不含敏感字段）；`request_id`、路由名/业务主体 id、错误码、耗时/结果供排查；不记录完整 Authorization、Bearer、密码/初始密码、验证码、微信 AppSecret/session_key、完整手机号/身份信息、私有附件 URL/内容。
- `detail` 字段存变更快照只能白名单字段（如数量前后/状态/审核意见），**不能存整份 request body**；日志中的 URL 参数、headers 脱敏。日志通道可单配脱敏 processor 或固定中间件；任何环境都不把凭据/密码写入日志。

---

## 十二、系统配置与环境配置

### 12.1 配置分层

| 层/类别 | 位置 | 例子/规则 |
|---|---|---|
| 环境配置 | `.env`（生产由受控环境变量/密钥管理提供，不提交版本库）+ `config/*.php` 读取 | `APP_ENV/APP_DEBUG/APP_KEY/APP_URL/APP_TIMEZONE`、DB host/db/username/password、CACHE_STORE、QUEUE_CONNECTION、`FILESYSTEM_DISK`/对象存储/私有签名配置、`SANCTUM_EXPIRATION`、微信 `WECHAT_APPID/APP_SECRET`、短信 `SMS_*`、`REMINDER_ADVANCE_HOURS`（部署模板默认 24；运行环境必须为正整数）等；Laravel 13 默认 env 名可按官方骨架调整，不把秘钥硬编码 |
| 应用/框架配置 | `config/auth.php`、`config/sanctum.php`、`config/database.php`、`config/cache.php`、`config/queue.php`、`config/filesystems.php`、`config/cors.php`、`config/logging.php` | 双 guard/provider（User、AdminUser）、Token expiration、filesystem disks（public 图片磁盘与 private 附件盘分离）、cors 允许 SPA 域名（部署环境确认） |
| 数据库业务配置 | `system_settings.id=1`（31 表之一） | 场馆展示/预约提前天数/单次人数上限等；初始化 seeder 必需写入一条默认配置（14 天/15 人等，按正式值）；运行期只能 update id=1，不能新增行/物理删；**运行期**单行缺失/不可读按 HTTP 503/业务码 `50301` 返回，不静默使用假默认或自动补插 |
| 部署只读提醒配置 | 环境变量 `REMINDER_ADVANCE_HOURS` / 配置 `reminder_advance_hours` | 默认值为项目部署配置模板的 24（实际部署必须提供）；三类提醒共用此正整数，首次逾期不使用该值；后台只读呈现在 A-CFG-01（不存 system_settings 字段）；**运行环境缺失/格式错在应用启动/配置校验阶段明确失败并要求部署修复**，不静默回退 24，不归为运行期 DB 50301；后台无修改 API |
| 固定角色/权限初始化 | Seeders（管理员账号创建仅超管 API 或部署受控种子；权限枚举/perm table 与代码 `ErrorCode/PermissionCode` 对齐） | 5 个固定角色与权限初始化，不可通过接口增删；不把管理员密码放 seeder/代码/日志；初始管理员通过受控环境种子/运维流程（待确认） |

### 12.2 配置检查与缓存

- 生产执行 Laravel 官方 `php artisan config:cache` 等部署优化是部署阶段选项；当前架构要求配置只能在 `config` 中读取，禁止运行期 `env()` 散落业务代码（即在 config 定义、从 config() 读取）。启用配置缓存后 `reminder_advance_hours`/凭据需更新对应 config/env 并重新缓存/重启（部署流程待确认）。
- **缺失分类**：
  1. 环境/部署必需项（DB、APP_KEY、微信 AppSecret、私有对象存储密钥、`REMINDER_ADVANCE_HOURS` 等）缺失或格式错：应用启动或配置校验阶段明确失败，须部署人员修复，不能启动后拿空字符串/错误格式试图运行，**不回退到部署模板值 24h**；`REMINDER_ADVANCE_HOURS` 正常值须为正整数。这些配置错误不归为运行期业务 API 的 `50301`。
  2. 数据库**运行期业务配置** `system_settings.id=1` 缺失、无法读取或有运行期业务配置异常：按第四阶段 API 返回 HTTP 503、业务码 `50301`，相关操作中止，不用硬编码默认补上、不自动插入行。`system_settings` 初始化需受控 Seeder/部署步骤；不予自动补行。

### 12.3 配置与时间/权限

- `APP_TIMEZONE=Asia/Shanghai`，业务日期与通知扫描按此时区；API 输出时间戳 ISO8601 `+08:00`；测试可冻结时钟以验证日期窗口/提醒。
- 角色/权限初始化表与 API 授权码代一致；权限新增不存在于本期（固定集合）但若未来正式变更须迁移/评审，不允许代码增加前端看不见的后台规则。

---

## 十三、安全设计

| 安全控制 | 本项目实施方案 | 不引入的复杂度 |
|---|---|---|
| 双重身份与 Token | `users`/`admin_users` 分模型/Guard；Sanctum Token 检查 tokenable_type+ability+过期/撤销；用户/管理员被禁用时撤销 Token 并拒绝访问返回 40102；管理员登录失败统一 `40103` | 不做 OAuth/SSO/JWT Refresh 轮换体系 |
| RBAC/资源归属 | 固定五角色、RBAC 权限中间件/Policy；资源查询必带当前 user_id，`policy` 返回 40302；`super_admin` 锁+最后有效管理员 `40909`、核心不删 40303；权限缓存即时失效 | 不新增学院/部门数据权限模型、角色创建/删除 |
| 输入/注入 | FormRequest 枚举/白名单/长度/日期、Service 业务校验；Eloquent 参数绑定；排序字段白名单映射、所有原始 SQL 参数化；用户模糊查询转义 ILIKE 元字符；路径穿越校验 | 不依赖字符串拼接 SQL/正则拦截 |
| XSS/内容安全 | API JSON 输出正确 Content-Type 并转义前后端；文章/公告 `content` 格式/白名单净化边界按待确认格式（纯文本/Markdown 安全渲染/净化 HTML）；标题/摘要/资料不接受未受控脚本；仅 HTTP 返回数据不做服务端模板 | 不自行设计浏览器富文本 SDK/第三方前端配置 |
| CSRF/CORS | 小程序/Web 使用 `Authorization: Bearer` 而非 Cookie 承载认证，天然不依赖 Cookie CSRF；CORS 仅白名单允许 SPA origin + 需要的 headers/methods；若以后改 Cookie 认证必须重新设计 CSRF（本期不定义） | 不引入 OAuth/OIDC、复杂浏览器安全网 |
| 文件安全 | 真实 MIME/大小/格式、禁止脚本/危险扩展、随机文件名、不得信任客户端路径/URL；私有存储不公开、公私分离；上传限制按 API 文档 10MB 和类型；服务端签名 URL 限制有效期；上传/删除失败补偿 | 不建文件病毒扫描集群，不允许公开目录存私有附件 |
| 凭据与日志 | 密码 hash（Laravel Hash）、Token 短时可控、验证码只存哈希、敏感密钥在环境/`config/services`，不硬编码/写日志；日志过滤 Authorization/OpenID/手机号完整值/私有URL；操作日志 `detail` 白名单 | 不把敏感信息放数据库配置/业务表/错误堆栈 |
| 限流/暴力防护 | Laravel RateLimiter：管理员登录按账号/IP，短信发送 60s/日或限制、管理员/写接口合理429；登录错误统一 40103 不枚举账号；Token 过期撤销；`ThrottleRequests` 统一 42901 | 不做复杂风控引擎/人机验证集群；阈值在配置（部署确认） |
| 数据一致与保护 | PostgreSQL 事务、Row Lock、唯一/CHECK/部分唯一索引；RBAC superadmin 保护锁；ID 参数化防越权；日志只追加；删除采用软删并保留历史 | 不把数据安全寄托于前端隐藏 |

**XSS 与 CSRF 适用边界**：API 返回 JSON，不在 Laravel 模板直接拼入页面；UI 改用 React 输出转义，但存储/返回 `content` 的格式与白名单净化仍须后端按最终确认的实现（纯文本/Markdown/清洗 HTML）校验，不能把原始不可信脚本当已清洗正文给其他端。认证通过 Bearer 头，风险不同于 Cookie 会话；不为了“安全”额外引入 CSRF token 或浏览器 Cookie 体系；CORS 白名单仅允许前端正式域名及所需 Header，不在爬虫/小程序场景一起放宽 `*`。

**频率限制建议**（具体阈值通过 env/config 确认，不改变 API 错误码）：管理员登录按账号/IP 限速且失败统一 `40103`；发送手机验证码 60 秒重复间隔、每日/小时发送上限与校验错误次数；业务写接口可有较宽保护，API 需返回 `429/42901` 并提供可理解提示；`ThrottleRequests` 异常由统一 renderer 转业务码。访问日志/应用日志 `Authorization`、密码、验证码、完整手机号和原始私有签名 URL 不入日志。

---

## 十四、测试与可维护性设计（仅策略，不执行测试/写用例）

### 14.1 测试分层与目录

| 测试层 | 覆盖重点 | 建议位置/组织 |
|---|---|---|
| Feature（HTTP/API） | 158 个 API 方法/URL/响应 envelope/分页/字段/错误码与权限；U-* 与 A-* 认证三态；管理员登录/退出/改密/超级管理员保护；后台操作日志追加 | `tests/Feature/User`、`tests/Feature/Admin`；每模块一个 Feature 类/分动作测试，命中实际 DB/Filesystem fake |
| Unit（纯服务规则） | 状态机转换表、库存流水组合与前后值、日期/时间窗口、预约/活动占用状态计算、金额不存在/数字范围、错误映射、幂等键规范化请求体、日志脱敏函数 | `tests/Unit/Services`、`Support`、`Policies`；无需真实 DB/HTTP 的纯函数优先 |
| 数据库集成/事务测试 | 约束和 Service transaction 回滚；库存四计数及流水一起回滚；部分唯一/唯一约束、超管锁与 `40909/40303`、通知提交后生成；非 mock 的 PostgreSQL 事务行为 | `tests/Databases`；测试库/事务回滚或受控独立测试库，迁移只在测试环境执行（开发阶段） |
| 并发/锁测试 | 并行提交预约/活动报名/借出/归还/库存调整、容量修改 vs 提交、时间段/闭馆日期变更、超级管理员并发修改；重复同幂等键并发；锁定后重新统计无超卖/超占/重复记录；不能只串行跑完几个请求就声称并发已测试 | `tests/Feature/Concurrency` 或独立 DB 并发组；使用受控并发启动（多个 PHP 进程/HTTP worker 或专用集成工具）在可支持隔离的 PostgreSQL 测试实例，按业务实际锁等待验证；CI 环境不强求无外网外部服务，测试需标注可重复路径 |
| 文件/附件访问测试 | 公图片真实 MIME/大小/随机名、下载 URL，非允许图片/附件 `42203`；U-BRW-02/03 仅本人 pending；A-BRW-03 需 `borrowing.view`、不存在/附件不属申请；签名 URL 有效期/权限、私有文件不可公共直读、日志无 URL/内容；A-BRW-03 自身 40301/40401 不重试；签名 URL 访问存储 HTTP 403/404 不映射业务码，只有明确过期可重取一次 | `tests/Feature/Media` + `tests/Unit`；使用 Storage fake/本地测试盘和 fake 存储响应（不依赖真实云账号） |
| 认证隔离/RBAC 测试 | 双 Guard/provider：admin token 访问用户接口被拒、mini_user token 访问 `/admin` 被拒、tokenable_type/ability 同时检查；管理员禁用返回 40102、登录错误统一 40103、退出撤销；五类角色路由权限、用户资源归属 40302/40401、super_admin 仅核心可改、最后超管 40909 | `tests/Feature/Admin/Auth*`、`User/Auth*`、`Admin/Rbac*`，包含 40301/40303/40909 断言 |
| 定时任务/通知测试 | 使用固定时钟：reservation/due/activity 提前配置窗口、`reminder_advance_hours` 读取、配置缺失/非法明确报错；首次逾期只一条、重复运行/重试不重复通知；`dedup_key`；通知失败不回滚业务/进入重试 | `tests/Feature/Notifications` / Console command 测试；不用真实短信或外部消息服务 |
| API 契约回归 | 对照第四阶段 158 个接口字段/方法/状态码/错误码；公开/可选登录三态（带无效 Token 返回 40101 不降级）；分页 `data.items/data.pagination`；PUT 全量/PATCH 部分；幂等接口键作用域/重放 | `tests/Feature/Contract` 或各模块套组；响应结构 snapshot/断言由正式接口约定产生，不把当前错误实现当基准 |

### 14.2 测试数据、隔离和关键覆盖

- 测试使用 `database/factories` 构造 `users`、`admin_users`、分类/标本、时段、内容、活动等基础/边界状态；**生产初始化数据**由 seeder/部署流程提供（五固定角色、权限项、system_settings id=1），不能把测试默认当生产。使用 `DatabaseTransactions`/`RefreshDatabase` 时避免把连接池或嵌套事务误当行锁并发测试；并发组需真实提交/连接，避免同一测试事务中锁吞掉另一连接。
- 建议固定时钟（Laravel `Carbon::setTestNow` 或等价可控时间）、固定访客 UUID/测试时区 Asia/Shanghai；特征测试断言真实状态、DB四计数、流水组、日志、通知数量；不靠 mock 返回来判断业务正确。
- 测试“失败注入”：在写入第2条流水/抛服务异常/外部通知生成失败时验证事务回滚/业务仍成功/补偿日志；队列可用 `Queue::fake()` 检验任务内容/派发边界，但至少一组用同步/真实测试队列确认处理幂等；外部适配器用 `Http::fake()`/Storage fake 并验证非法输入会被拒绝。
- 规则证据：库存 `total=available+borrowed+abnormal_pending`、每种动作两条对应 `balance_type` 同 `operation_no`、借出 1 条唯一/归还合计≤剩余/损坏丢失异常与流水同 tx；预约/活动占位/锁后汇总/拒绝取消容量/回滚不泄漏名额；通知失败不影响业务。
- 幂等/缓存边界测试（设计覆盖）：同一主体、方法、路径、Key 与相同 body 在 24 小时内回放成功快照，body 不同返回 `40902`，不同主体同 Key 不共享；执行锁租约到期不删除处理中标记；业务已提交但保存响应前崩溃后禁止再次写，不能确认返回未确认。**连续性用例**：存储已初始化且隔离时，仅独立检查通过才允许 Key 首次占位；普通 cache/展示域清理、普通键驱逐、错误 TTL/容量、未配置独立隔离、哨兵缺失/不可读、连接/权限故障、错误代际或回滚配置均写前失败；用独立持久丢弃标记录下已越代情形，测试哨兵与标记一同被删时检测能力失效且不能误判首次。**代际/历史作用域用例**：在原代第 1 小时执行某接口成功后，代际升级、同库新键空间上线或真实迁移，在前述不同时替换查询覆盖的情况下，用原用户/方法/路径/Key 加同 body 或异 body 复访旧记录，既不新建业务，也不把健康新代的无键当首次；查过期的旧代前新代零记录也不放行。存储整体迁移须验证旧代的成功、处理中、未确认和未到期记录都已复制且未重置 24h 保护时钟；故意制造旧代读故障、只复制成功快照、错指纹、迁移部分完成或新代读到旧键遗漏，应拒绝未知写/暂停，恢复读取后能按原记录处理；保留原代只读回查并入跨代去重，一直是安全的保留方案。旧代无法恢复时测试**停止 N 假 key 的写入口**、不影响已认记录查询/不重复执行，并在旧保护期结束的可信证据成立后才接受新键；无法证到期继续被拒而非只等时间。假造错误代际/空清单/正常哨兵不能解除暂停，同故障域清空旧代及独立证据的用例须表现“不能自动证实安全”，不声称被检测到。`U-BRW-01` 用同键重试而只看到另一业务申请无通用唯一约束，无法用业务表找回原 Key；历史键防重不能替代原指纹，不能重建未保存的响应；旧处理中或提交未知不因新代启用重新写。

### 14.3 可维护性

- 模块/Service 边界清晰、纯业务规则可 Unit；API 响应映射放 Resource/Presenter、输入校验在 FormRequest、数据库锁只在 Service 事务，审查时逐层定位。
- 代码规范：Laravel 13 官方目录/PHP 8.3 声明类型与类型推断，命名：Controller `XxxController`、FormRequest `XxxRequest`（动词语义清晰）、Service 动作用例方法、Enum `XxxStatus/Type`、Event 不新建表/按需、Job `GenerateXxxJob`、Command `SendXxxReminders`；路由 metadata 声明权限码与认证类型；避免静态全局状态/服务容器隐式依赖；日志不用散落拼字符串。Pint/ESLint？前端 Lint 不属于本次；PHP 格式工具可建议随开发确认，不在此定为必需。
- 可变更点保持“合同固定、内部替换”：文件存储/缓存/队列适配器、第三方微信/短信客户端封装在接口/Provider，业务 Service 不直接依赖供应商 SDK；表结构不可擅自增，需求变更需正式评审并同步 database/API/frontend 文档。

---

## 十五、开发实施建议与架构约束（仅后续建议，不开展第六阶段编码）

### 15.1 推荐实施顺序与依赖

1. **工程与基线**：创建 Laravel 13 工程、PHP 8.3+/Composer 约束（按正式依赖锁定，本次不执行）、配置 env/PostgreSQL/Sanctum 双 guard、`bootstrap/app.php` 中 `apiPrefix: 'api/v1'` 及只加载一次的 `routes/admin.php`、authentication middleware、统一 `request_id`/异常、基础 Resource（`items/pagination`）、测试数据库/fixtures；按第 31 表原样做 Migration/Seeder（只在开发实施阶段，不改表）。
2. **最小公共能力**：`ApiResponse`/异常 renderer、错误码/枚举、DB 事务/库存流水 helper、IdempotencyService、Laravel Cache 键与文件 storage interface/fake、操作日志服务、NotificationService 与去重入口、时钟/配置校验。完成安全双 Guard+能力隔离中间件/RBAC+Policy 后再开业务模块写接口。
3. **第一业务组基础主数据**：认证（小程序/管理员、手机验证码）、RBAC 管理员/角色/权限/超管保护、用户读取/启用、系统设置单行、标本分类/档案/图集（媒体上传）、公共内容与公开只读；逐项核对/实现 `U-AUTH-01/02`、`U-PUB-01`、`U-SP-01`、`A-AUTH-01`、`A-STAT-01`、`A-CFG-01` 等原定路由（权威编号以第四阶段文档为准），不增加新 API。
4. **核心有事务的库存和借还**：先 InventoryService 入库/调整/异常及库存流水；再做 Borrowing 审核/借出/归还联动（优先借出/归还幂等、锁、回滚）；再完成 Reservation 提交/审核/到馆/时段/闭馆（统一时段锁）；再 Activity 提交/审核/容量/到场；每步并行/并发与边界 Feature。
5. **内容/搜索/交互**：文章/活动/公告/轮播 CRUD+状态与缓存失效、浏览/收藏/最近历史（标本/文章详情浏览量 30 分钟去重，公告每次成功访问累计）、通知 read/未读、日志查询、统计仪表盘/维度；首页/公开 API 缓存与失效复核。
6. **调度和交付验收**：定时提醒/首次逾期/失败通知重试、配置启动校验、契约回归/权限矩阵/并发和私有文件安全测试；完成接口联调验证后才进部署架构设计；不将演示环境限制当生产技术定稿。

> API 开发时将 158 接口逐项映射到 Controller 方法/Service 用例与权限码（用第四阶段文档核对 26 个 **API 模块/Service 子模块**）；不要为缺少正式接口的早期原型功能另写隐藏 API。Test 应在每次模块代码合并前运行对应 Feature+Unit；并发用例可按本地可控 Postgres worker 运行并记录限制。

### 15.2 架构约束与禁止事项

- 不新增/删除/合并 31 张业务表，不改字段（统一 `31` 是表数量，不是抽象模型可任意拆分）；不改 158 API 的路径/方法/格式/错误；不回退前端架构。
- 不用单 `users` 表同时充当管理员；不存管理员密码明文或初始密码日志；不把用户身份与 admin 权限混用；不以“前端隐藏按钮”代替权限校验；不改五固定角色/超管保护。
- 不把库存四计数/流水、预约/活动容量、借用借出/归还的核心校验和写入拆给异步队列或缓存；库存变化必须服务层写入唯一索引组合，不伪造“默认值”配置，不静默降级配置异常。
- 要求幂等的写接口不得绕过幂等入口直写库存、预约、报名或借用；不能通过普通展示 Cache 空键或单一新代空键判断首次请求。`generation` 不构成新逻辑作用域，旧代未完整迁移/过期/核对前不得解除保护；迁移或故障期间受控暂停受影响幂等入口，历史不可查就拒绝未知写，不在新代自动重放。公共缓存失效不能删除幂等处理中/明确成功记录，租约到期不能解除尚有未确认业务提交的保护。不为已确认窗口追加“等 24 小时即可”的自动恢复，证据不足继续失败关闭 HTTP 500 / `50001`，不承诺绝对幂等。
- 不在 GET 中做预约/借用/活动/库存/审核/取消等业务状态变更，仅执行文档允许的浏览量/最近访问副作用；不把 30 分钟浏览量去重当总浏览历史表，也不把公告纳入这 30 分钟规则。
- 不改私有证明为公共图片/公开永久 URL；不新增后台附件上传、删除、下载转发 API；日志不输出密码/验证码/Token/私有 URL/文件内容/原始请求体。
- 不引入微服务、CQRS/事件溯源、通用 Repository/Action 工厂、通用配置表、额外状态机引擎或复杂审计平台；框架特性/队列/缓存不可用也不影响核心事务正确性，按演示环境确认最低驱动。

---

## 十六、待确认事项与风险（区分已确认与待确认）

### 16.1 已确认规则（不作为待确认重开）

Laravel RESTful API/PostgreSQL/Sanctum；React + shadcn/ui Web；微信原生小程序；31 张表/158 API 及详细契约；双账号模型+`mini_user`/`admin` Token；五固定角色/不增删角色/超管保护；库存恒等式与实际出借才扣库存；预约/报名占位拒绝取消释放；并发锁、幂等都列在 API 文档；浏览量30分钟去重仅标本/文章，公告每次累计，不建事件表；提醒按部署默认模板 24 小时配置，首次逾期一次；前端静态协议页；无群发/订阅消息/支付/AI/AR/3D/二维码；无新导出/预览/关联标本/角色定制扩展。

### 16.2 技术待确认项与开发期默认基线裁决

> **2026-12-19 开发前最终总审查收口裁决**：为确保第六阶段可立即启动本地开发与联调，同时保持生产/CloudBase 部署弹性，对下表核心工程项冻结**开发期默认基线**：
> - **数据库版本与仓库结构**：PostgreSQL **16+**（配合 PHP 8.3+ / Laravel 13）；项目采用 **单仓 Monorepo**（`backend/`、`web-admin/`、`miniprogram/`、`doc/`、`stitch_ui/`）。
> - **开发期默认驱动**：普通 Cache 使用 `database`（或本地 `redis`）；独立幂等存储使用独立前缀/专用 `database` cache 表（与普通缓存清理隔离，不新增业务表，生产可平滑切换独立 Redis）；Queue 开发期默认 `database`（单测/快速调试可用 `sync`）；文件存储开发期采用本地 `public` 盘（公共图片）+ 本地 `local` 私有盘（借用证明，走 Laravel 10 分钟临时签名路由 `URL::temporarySignedRoute`），生产可平滑切换 S3/OSS 适配器。
> - **正文 `content` 格式（`BE-Q10`）**：全栈统一为 **受限安全 HTML**——Web 后台使用基础排版编辑器，后端入库前执行严格白名单 HTML 清洗（防 XSS，剥离 `script/iframe/on*` 等危险标签与属性），小程序端使用 `<rich-text>` 安全渲染。
> - **初始超级管理员与测试短信**：通过受控 `InitialAdminSeeder` 读取 `.env`（`INIT_ADMIN_USERNAME` / `INIT_ADMIN_PASSWORD`，默认 `must_change_password=true`）初始化；仅 `APP_ENV=local` 允许短信日志/固定测试码模式，非本地环境严禁开启。

| 编号 | 待确认问题 | 推荐方案与理由 | 影响/不采用备选 |
|---|---|---|---|
| BE-Q01 | 普通 Cache 与幂等存储的驱动、连接及清理隔离 | 展示 Cache 演示可用 Laravel database 或 file；幂等状态独立配置且可持久保留，优先评估 **database cache 独立专用连接、专用 cache 表/schema 或独立库**，业务数据库需核实恢复范围；也可评估隔离命名空间/服务，必须验证无通配误删、可靠保留和权限。载体与清理隔离规则**待确认**，Redis 未定为已确认。迁移时若另有可独立保留的旧代/回查或带校验的索引、快照清单，须另确认为运维基础设施与保留、恢复政策，不能视为该 Cache 已天然提供 | 普通缓存清空、重建和连接故障不得殃及幂等域；多 worker/多部署需共享原子与连续保留，file/内存不自动具备这两个条件。独立 cache 表不是 31 张业务表，创建基础设施需另行批准，不用复盘业务 Cache 代替自定义键检测；旧代索引的丢失、恢复与部署窗口边界仍须确认 |
| BE-Q02 | Queue 驱动与异步边界：sync/database/redis？是否启用异步通知/重试 | 默认**同步提交后通知生成 + 扫描补发**，演示可用 `sync`/database queue；若启用工作进程，推荐 database 或 Redis 驱动并在部署时跑 worker；业务库存/名额永远同步事务，仅允许通知/非关键派生异步 | 决定任务失败重试、`failed_jobs` 可见性、响应时效；sync 在本机演示可能阻塞请求，仍不修改业务主事务 |
| BE-Q03 | 幂等键占位、连续性验证、跨代覆盖与整体丢失边界 | 独立存储原子占位+指纹+持久处理中/成功快照，执行锁独立，成功记录至少 24h 且按原成功时间计。按逻辑作用域跨所有相关旧/新代查询，换代不设新的幂等作用域；完整迁移只能核验后按迁移记录处理；继续保留旧代只读回查时跨代原子查重。不解决历史范围时暂停受影响接口的写，由可信原窗口结束/无未决或恢复完整回溯才解除；不能用新代空表或健康哨兵替代。**可独立保留的旧代/查询索引、迁移清单及回退验证设施、部署权限、恢复流程均待确认**；同故障域丢失无法自动检测时不能保证安全首用 | 不增 31 张业务表或字段；专用 cache 表/schema/服务或持久索引另须批准，不用业务唯一约束代取全部 Key。测试正常发布、完整迁移、只读旧代跨代查重、未迁旧键/错指纹/读失败/新代哨兵正常但清单失效、暂停的分区和接口范围、可信窗口结束且无未决、处理中与未确认不释放，及同故障域整体丢失的检测边界；不承诺权限或介质故障下必检、恢复所有指纹/响应或绝对幂等 |
| BE-Q04 | 文件存储/私有附件实现及签名 URL | 推荐先用本地私有盘（非public）+public disk 作演示，生产抽象为对象存储适配器；签名 URL 有效期 10min（依原 API 约定），私有权限由只授权 Laravel 访问控制；不固定供应商/桶/云平台 SDK | 需确认可用磁盘、签名 secret、访问拓扑、失败清理与后台/小程序支持；不改私有文件不走 public URL 的安全边界，不新增文件/API |
| BE-Q05 | 失败通知补偿存储/重试上限 | 优先使用 Laravel Queue `failed_jobs` 或日志记录重试入口（不新增表）；若采用 sync，建议日志+定时扫描重试 `NotificationService`；`dedup_key` 防重；重试次数建议有限（如3次/退避） | 队列失败记录载体依赖 Q02；不能把失败隐藏；是否建失败记录表需另评审，默认不增业务表 |
| BE-Q06 | 调度执行方式/频率 | Scheduler 注册每业务提醒 Command（建议每 5～15 分钟或业务确认的窗口）；由部署 cron/平台调度 `schedule:run`；提醒窗口按 `reminder_advance_hours`，首次逾期按日期扫描；不允许以扫描频率漏掉消息。 | 部署阶段决定 cron/worker；本阶段只约定幂等/dedup/配置校验；CloudBase 承载细节暂缓 |
| BE-Q07 | 管理员/角色/权限/application cache 失效具体驱动 | 如果 BE-Q01 支持 tags 且验证正确可用标签/版本键，否则明确 key 清单失效；小数据量可禁权限缓存（每请求查 DB） | 仅在启用 Rbac cache 时影响即时生效；不改变保护锁/DB 兜底 |
| BE-Q08 | 用户/管理员登录与短信频率阈值、Sanctum Token 过期具体值 | Token 过期默认建议演示 7 天、通过 config/environment 调整；可先采用中等合理限流，登录错误统一 40103；具体阈值由部署/安全确认 | 影响安全与可用性，不改认证/Token 字段和 401 码；`42901` 跨端一致 |
| BE-Q09 | `REMINDER_ADVANCE_HOURS` 部署配置加载/启动校验与配置缓存刷新流程 | `config/reminder.php` 读 `REMINDER_ADVANCE_HOURS`，部署配置模板默认 24、实际环境必须正整数；**缺失/格式错在启动配置校验明确失败，不在运行期静默回退 24**；`config:cache` 后按部署配置刷新 | 必须与数据库 `system_settings.id=1`（运行期缺失返回 `50301`）区分；三类提醒共用该提前量，首次逾期不使用；不提供后台改值 |
| BE-Q10 | 内容 `content` 格式与 XSS 清洗：纯文本/Markdown/洁净 HTML | 需项目负责人确认（前端已列相同问题）；推荐后端按确定格式存白名单/输出，避免原始 HTML 存储未清洗；如不会引入富文本编辑器，可用 Markdown/纯文本 | 影响文章/公告/活动介绍输入及渲染边界；后端不能默认用任意 HTML；不改接口字段名，未确认前不得假设第三方编辑器 |
| BE-Q11 | Laravel 13/PHP 8.3+ 骨架细则/版本锁定/测试和静态分析工具 | 本任务给定框架/语言基线；开发实施前按 Laravel 13 官方文档锁定精确依赖版本/别名、Pest/PHPUnit、静态分析/格式化工具；不在此文档新增工具必需 | 只影响创建开发工程/CI/部署；目录和分层原则按本文落实；任务给定 Laravel 13 不同于整体文档“版本未冻结”的旧注，属于本轮明确约束 |
| BE-Q12 | Laravel 路由/认证能力实现细节与小程序/Web 跨域、部署环境变量 | 双 guard 配置文件与认证中间件为推荐实现；正式 env `APP_URL/DB/CORS/SANCTUM_EXPIRATION`/微信/短信密匙和允许 origin 由部署配置，不写死；不提供 Refresh Token（API未定义） | 影响运行时接入和环境配置，不改 URL/认证语义；部署架构本次暂缓 |

### 16.3 风险与缓释

| 风险 | 后果 | 缓解 |
|---|---|---|
| 库存写入散落在多个 Service/Controller 或先改计数后流水缺记 | 四计数与流水不一致，超借/超还 | 统一 `InventoryService` 事务/锁/ledger 组合断言（第 7、8 章）；数据库 CHECK/流水唯一防重复但不代替组合校验；事务失败回滚、测试验证 |
| 并发同一时段/活动提交或容量改变不锁同一行 | 超占名额/剩余不足变负 | 预约配置动作统一 `system_settings.id=1` → `visit_time_slots`（多时段 id ASC）；活动提交/容量/审核取消/到场统一先 `activities` 再锁报名行；锁后聚合有效状态、唯一约束按已有范围兜底；并发测试 |
| 幂等处理中状态被驱逐，或专用存储连同证据整体丢失 | 重复库存、预约、活动报名、借出或归还写操作 | 普通缓存清理与幂等域隔离，持久代际、跨代覆盖和不可变清理窗口；锁租约过期不删标记；检查不能确认即写前拒绝，证据真丢失且无法识别则不处理未知状态。业务记录/唯一约束不能补出旧 Key，无新增业务表或字段 |
| 新代健康，但换代前使用的旧 Key 未迁移/仍留在旧代却只查新代 | 旧 Key 被当首次请求，库存/预约/借还重复处理 | 新代哨兵不是历史迁移证据；完整迁移或旧代回溯且覆盖检查过关才首用，分接口暂停缺记录的写入口，旧代保护期未过且无报备应继续保留或拒绝；不假定全部旧代都查得回、不自动设新逻辑域掩盖旧 Key |
| 普通 Cache 清空、连续性故障或换代时只查新代 | 旧 Key 被误放行，重复库存或预约/借还写 | 普通清理隔离；跨代覆盖核对、窗口保护及连续性检查，无法确认时 HTTP 500 / `50001`，暂停受影响入口且已提交/未知仍核对、不重放。不能判明历史 Key 时不声称识别，不靠业务唯一约束当通用索引 |
| 双 Guard 误共用/只查 Ability 不查 tokenable_type | admin 或 mini_user 越权 | 独立 provider/provider model；认证中间件检查 token 所属模型+ability+账号状态；40101/40102 严格；角色与源模型测试 |
| `super_admin` 矩阵/最后有效管理员被误操作 | 失去系统管理能力/权限失控 | 固定角色不可删；先锁 `super_admin` 行，统一锁顺序且同 tx 至少一名 active super_admin；40303/40909 测试；权限变更失效缓存 |
| 通知/队列失败破坏业务或重复通知 | 影响业务成功/重复站内通知 | 业务事务提交后再生成；通知失败不回滚已提交业务，任务重试以 `dedup_key` 唯一；Scheduler 重跑补发扫描覆盖进程在提交后意外中断；不新增消息表 |
| 浏览量计数锁/缓存异常阻塞详情或重复加 | 用户详情失败/错误统计 | 占位缓存+Laravel SQL 原子 increment，独立补偿，不将浏览历史当 `view_count`，无事件表；缓存失败记录不中断核心读取 |
| 私有附件泄漏或签名 URL 落在日志/缓存 | 隐私/越权访问 | 私有 disk、权限/归属双检查、短期签名、URL 不持久化/不日志、上传/失败清理、测试覆盖 |
| Laravel 返回默认错误/SQL/HTML 破坏 API 约定 | 前端无法统一处理、信息泄露 | 统一异常 renderer、400/422/50001/50301 映射、隐藏 SQL/stack、request_id 不记录敏感 |
| 文件 DB/对象非同一事务导致孤儿文件或元数据不一致 | 存储空间/引用异常 | 先验证+随机名、失败删除对象/补偿日志、删除 DB 提交后清理、不在事务内 HTTP |
| 用非确认缓存/队列驱动或配置漏项上线 | 演示失败或锁定错误 | 第 16 章待确认；启动校验、部署配置管理；在功能测试前用目标驱动验证 |

---

## 十七、架构总结与完成状态

### 17.1 关键架构结论

1. **后端范围**：Laravel 13 / PHP 8.3+ 单体后端是唯一的 REST API、认证授权、业务状态机、数据事务、文件元数据、审计和通知编排入口；不改 31 张表或 158 个 API。
2. **目录与职责**：`Http` Controller/Requests/Resources 保持薄 HTTP 边界；`Services` 承担用例、状态机、事务/锁编排；`Models` 是 Eloquent 关系和持久化映射；全量 Repository、通用 Action/Domain 层不默认引入。
3. **双身份**：`User` + `mini_user`、`AdminUser` + `admin` 通过独立 Guard/provider、Sanctum Token 的 tokenable_type+ability 及状态严格隔离；三态未认证/无效 Token/禁用行为按第四阶段 API。
4. **RBAC 与资源**：固定五角色、数据库 permissions/role_permission/admin_user_roles；中间件、Policy/Service 双重校验；`super_admin` 保护锁与最后有效管理员不变量；普通用户仅凭当前认证 userId 读写本人资源。
5. **关键并发**：预约配置类统一先锁 `system_settings.id=1` 再锁相关 `visit_time_slots`（多时段 id 升序），活动统一先锁 `activities` 再锁报名行，借出/归还统一先锁申请再锁标本；锁后重聚合/重检，联合数据库部分唯一/CHECK/关系约束和事务回滚。
6. **库存与异常**：所有库存写入经 InventoryService，在同事务更新四计数并写齐 `operation_no/balance_type` 流水组；混合归还按好/损/失分别完整流水组，损坏修复/报废与丢失登记按正式状态规则执行。
7. **文件与缓存任务**：公共图片与借用证明私有存储隔离，私有仅授权短期 URL、不入日志/持久化；可重建展示 Cache 与独立持续保留的幂等状态分开，量浏览 SQL 增量；幂等先核对隔离与持久连续性，检查正常且 Key 不在才首次，异常/未知失败关闭。**换代不是新逻辑幂等域**：核验过的完整迁移可从迁移记录查已处理键，否则全部受保护旧代与新代一起查重；在旧代保留/回查至到期，或可信证据表明原窗口结束且无未决后才能首用；旧查或迁移覆盖不成立则暂停受影响幂等写入口并拒绝，不把健康新代、新 generation 或业务表当作历史证据。无法观测的同故障域丢失不声称识别旧 Key；30 分钟去重仅标本/文章，`U-ANN-02` 每次累计；通知生成提交后失败不回滚，`dedup_key` 防重；提醒按部署 `reminder_advance_hours` 和首次逾期规则。
8. **接口、异常与配置**：统一 envelope/code/message/data/request_id、分页 `items/pagination` 和第四阶段错误码；运行期 DB 配置异常 `50001/50301`，不泄露堆栈/SQL；`REMINDER_ADVANCE_HOURS` 模板值为默认 24h，运行环境缺失/非正整数在启动配置校验失败，不回退，不等于运行期 50301；env/config 与 DB 单行设置分离。

### 17.2 本次交付与自查声明

- 已交付主文档：`doc/architecture/第五阶段-Laravel后端架构设计文档.md`；配套修订记录：`doc/architecture/第五阶段-Laravel后端架构设计修订记录.md`。
- 本次只产出架构设计和修订记录；**未创建 Laravel 工程、Composer 依赖、Migration、Seeder、业务或测试代码**；未开展下阶段实现或其他平台部署。
- 后端架构文档已正式定稿（项目负责人于 2026-12-19 确认）；具体 Laravel 13 官方目录/骨架名、依赖小版本与已列出的待确认技术选型仍留在实施前确认，不改动已定稿的业务规则或 API 契约。
