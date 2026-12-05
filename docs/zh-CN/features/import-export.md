---
title: 导入/导出
description: 用 JSON 分页在 Sink 实例之间迁移链接，可保留过期记录和受保护的密码。
---

# 导入/导出

使用已登录的 JSON 导入/导出 API，在兼容的 Sink 实例之间迁移链接。这与[存储迁移](/zh-CN/storage/kv-to-d1)和 [R2 备份](./backups)不同。

## 导出

导出会分页下载数据库中的链接（每次响应是一页；用返回的游标继续请求，直到 `list_complete` 为 true）。每页大小由 `NUXT_PUBLIC_KV_BATCH_LIMIT` 控制。

每条记录包括短链码、URL、时间、路由、标签、社交预览字段、标志，以及**受保护**的密码形式 — 不含明文密码。

## 导入

每个请求最多接受导出分页大小的一半。Sink 先检查整份请求格式，再逐条报告成功 / 跳过 / 失败。

- 允许已过期记录
- 活动短链码冲突会跳过（不覆盖）
- 短链码遵循目标站点的大小写设置
- 从 Sink 导出的受保护密码可在不知道明文时导入
- 仪表盘里遮盖后的密码占位符**不是**有效密码

### 极简 JSON 格式（从其他短链平台迁移）

Sink 既支持完整导出格式（`{ "links": [...] }`，其中 `version` 可省略），也支持直接导入**顶层 JSON 数组**。每条记录只需要 **`url`** 和 **`slug`** 两个必填字段，`id`、`createdAt`、`updatedAt` 等均可选并会自动补全：

```json
[
  { "url": "https://example.com/docs", "slug": "docs" },
  {
    "url": "https://example.com/launch",
    "slug": "launch",
    "comment": "产品发布活动",
    "tags": ["marketing", "2026"]
  }
]
```

常用可选字段：`comment`、`tags`（字符串数组，最多 10 个）、`title`、`description`、`expiration`（Unix 秒）、`createdAt`（Unix 秒）、`updatedAt`（Unix 秒）、`cloaking`、`redirectWithQuery`、`unsafe`、`apple`、`google`、`geo`。

从 Shlink、Bitly、YOURLS 等平台迁移时，可直接把导出的 CSV/JSON 交给任意 AI，用下面的提示词生成 Sink 导入文件：

> 将这份导出数据转换为 Sink 导入用的 JSON 数组。只输出合法 JSON：顶层为对象数组，每项必须包含 `url`（完整 http/https 链接）和 `slug`（仅含小写字母、数字和单个连字符，满足 `^[a-z0-9]+(?:-[a-z0-9]+)*$`）。如有备注或标题可映射到 `comment` / `title`，标签拆分为小写字符串数组 `tags`（最多 10 个），时间转为 Unix 秒放入 `createdAt` / `expiration`，空字段直接省略。

::: tip 不是完整恢复
导入不会重建整个数据库。不会重建删除标记、迁移历史或存储就绪标记。
:::
