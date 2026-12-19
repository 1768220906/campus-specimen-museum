<?php

namespace App\Enums;

enum ErrorCode: int
{
    case SUCCESS = 200;

    // 400
    case BAD_REQUEST = 40001;

    // 401
    case UNAUTHENTICATED = 40101;
    case ACCOUNT_DISABLED = 40102;
    case ADMIN_LOGIN_FAILED = 40103;

    // 403
    case FORBIDDEN = 40301;
    case RESOURCE_NOT_OWNED = 40302;
    case SUPER_ADMIN_ONLY = 40303;

    // 404
    case NOT_FOUND = 40401;

    // 409
    case CONFLICT_STATE_OR_UNIQUE = 40901;
    case IDEMPOTENCY_CONFLICT = 40902;
    case INSUFFICIENT_INVENTORY = 40903;
    case INSUFFICIENT_QUOTA = 40904;
    case DUPLICATE_ACTIVE_BOOKING = 40905;
    case EXCEED_REMAINING_RETURN = 40906;
    case ANOMALY_STATE_FORBIDDEN = 40907;
    case ACTIVITY_CAPACITY_BELOW_OCCUPIED = 40908;
    case SUPER_ADMIN_PROTECTION = 40909;
    case SLOT_CAPACITY_BELOW_OCCUPIED = 40910;
    case CLOSED_DATE_HAS_ACTIVE_RESERVATIONS = 40911;

    // 422
    case VALIDATION_FAILED = 42201;
    case SMS_CODE_INVALID = 42202;
    case INVALID_FILE = 42203;
    case INVALID_TIME_WINDOW = 42204;
    case INVALID_LEND_QUANTITY = 42205;
    case INVALID_ARRIVAL_COUNT = 42206;
    case INVALID_RETURN_OR_ANOMALY = 42207;
    case TARGET_TYPE_MISMATCH = 42208;

    // 429
    case TOO_MANY_REQUESTS = 42901;

    // 500 & 503
    case INTERNAL_ERROR = 50001;
    case SYSTEM_SETTING_UNAVAILABLE = 50301;

    public function httpStatus(): int
    {
        return match ($this) {
            self::SUCCESS => 200,
            self::BAD_REQUEST => 400,
            self::UNAUTHENTICATED,
            self::ACCOUNT_DISABLED,
            self::ADMIN_LOGIN_FAILED => 401,
            self::FORBIDDEN,
            self::RESOURCE_NOT_OWNED,
            self::SUPER_ADMIN_ONLY => 403,
            self::NOT_FOUND => 404,
            self::CONFLICT_STATE_OR_UNIQUE,
            self::IDEMPOTENCY_CONFLICT,
            self::INSUFFICIENT_INVENTORY,
            self::INSUFFICIENT_QUOTA,
            self::DUPLICATE_ACTIVE_BOOKING,
            self::EXCEED_REMAINING_RETURN,
            self::ANOMALY_STATE_FORBIDDEN,
            self::ACTIVITY_CAPACITY_BELOW_OCCUPIED,
            self::SUPER_ADMIN_PROTECTION,
            self::SLOT_CAPACITY_BELOW_OCCUPIED,
            self::CLOSED_DATE_HAS_ACTIVE_RESERVATIONS => 409,
            self::VALIDATION_FAILED,
            self::SMS_CODE_INVALID,
            self::INVALID_FILE,
            self::INVALID_TIME_WINDOW,
            self::INVALID_LEND_QUANTITY,
            self::INVALID_ARRIVAL_COUNT,
            self::INVALID_RETURN_OR_ANOMALY,
            self::TARGET_TYPE_MISMATCH => 422,
            self::TOO_MANY_REQUESTS => 429,
            self::INTERNAL_ERROR => 500,
            self::SYSTEM_SETTING_UNAVAILABLE => 503,
        };
    }

    public function defaultMessage(): string
    {
        return match ($this) {
            self::SUCCESS => '获取成功',
            self::BAD_REQUEST => '请求格式错误或 JSON 无法解析',
            self::UNAUTHENTICATED => '登录状态无效，请重新登录',
            self::ACCOUNT_DISABLED => '当前账号已被禁用',
            self::ADMIN_LOGIN_FAILED => '账号或密码错误',
            self::FORBIDDEN => '无权执行该操作',
            self::RESOURCE_NOT_OWNED => '无权访问他人资源',
            self::SUPER_ADMIN_ONLY => '当前角色无权操作超级管理员核心配置',
            self::NOT_FOUND => '资源不存在或已不可见',
            self::CONFLICT_STATE_OR_UNIQUE => '当前业务状态不允许或唯一性冲突',
            self::IDEMPOTENCY_CONFLICT => '请勿重复提交或幂等键冲突',
            self::INSUFFICIENT_INVENTORY => '库存不足或超过可借数量',
            self::INSUFFICIENT_QUOTA => '名额不足',
            self::DUPLICATE_ACTIVE_BOOKING => '已存在有效预约或重复报名',
            self::EXCEED_REMAINING_RETURN => '归还数量超过剩余未还数量',
            self::ANOMALY_STATE_FORBIDDEN => '异常记录状态不允许处理',
            self::ACTIVITY_CAPACITY_BELOW_OCCUPIED => '活动容量低于已占用名额',
            self::SUPER_ADMIN_PROTECTION => '系统至少需要保留一名启用状态的超级管理员',
            self::SLOT_CAPACITY_BELOW_OCCUPIED => '预约时段容量不能低于受影响未来日期已有有效预约人数',
            self::CLOSED_DATE_HAS_ACTIVE_RESERVATIONS => '目标日期存在有效预约，不能新增或解除闭馆日期',
            self::VALIDATION_FAILED => '参数校验失败',
            self::SMS_CODE_INVALID => '手机验证码错误或已过期',
            self::INVALID_FILE => '文件类型、大小或数量不符合要求',
            self::INVALID_TIME_WINDOW => '日期或时间窗口不允许',
            self::INVALID_LEND_QUANTITY => '实际借出数量未通过申请或库存上限校验',
            self::INVALID_ARRIVAL_COUNT => '实际到馆人数不符合预约人数规则',
            self::INVALID_RETURN_OR_ANOMALY => '借用归还数量或异常说明不符合规则',
            self::TARGET_TYPE_MISMATCH => '业务字段与目标类型不一致',
            self::TOO_MANY_REQUESTS => '请求过于频繁，请稍后再试',
            self::INTERNAL_ERROR => '服务器内部错误',
            self::SYSTEM_SETTING_UNAVAILABLE => '系统配置未初始化或暂不可用',
        };
    }
}
