---
title: 访问分析与近实时视图
description: 启用访问分析、查看图表和日志、了解近实时视图、排除机器人并导出 CSV。
---

# 访问分析与近实时视图

访问分析是**可选**功能。不配置时，短链、登录和链接管理仍可用 — 图表、日志和近实时视图会是空的。

## 如何启用

1. **Analytics Engine 绑定**，名称必须是 `ANALYTICS`
   - **Workers：** 通常由部署配置生成（数据集默认 `sink`）
   - **Pages：** **Settings → Bindings → Add → Analytics Engine**
   - 变量名：`ANALYTICS`
   - 数据集：默认 `sink`。若设置了 `NUXT_DATASET`，这里必须相同

2. **Workers** — `ANALYTICS_SQL` (Analytics SQL, Wrangler ≥ 4.145.0)

### Pages

1. **账户 ID** — 把 `NUXT_CF_ACCOUNT_ID` 设为承载本应用的 Cloudflare 账户 ID（仪表盘侧边栏账户名，或登录后 URL 里可见）

2. **API 令牌** — 把 `NUXT_CF_API_TOKEN` 设为加密密钥：
   - Cloudflare 仪表盘 → 右上角头像 → **My Profile** → **API Tokens** → **Create Token** → **Custom Token**
   - 权限仅需：**Account → Account Analytics → Read**
   - 建议限制到同一账户

## 能看到什么

成功的访问会进入计数器、图表、热力图、最近事件和位置。可按链接、时间、国家/地区、浏览器、系统、设备、来源筛选。

数字可能是**近似值**（Cloudflare 会对大流量采样）。低流量时也可能看起来不均匀。

要从统计和[点击 Webhook](/zh-CN/configuration/webhooks) 排除机器人，设置 `NUXT_DISABLE_BOT_ACCESS_LOG=true`。

## UTM 归因

可通过 `/event?utm_source=wechat&utm_campaign=spring` 与 `/event?utm_source=xhs&utm_campaign=spring` 对比同一短链在不同渠道或海报上的效果。即使关闭了查询参数透传，Sink 仍会从访问短链的请求中读取这两个参数；目标 URL 上附带的 UTM 参数不会计入，点击 Webhook 负载也保持不变。

在 **UTM 来源** 或 **UTM 活动** 面板中点击任意项即可按该值筛选看板。支持同时组合两个筛选条件、复制分享带筛选参数的看板 URL，或分别清除单个筛选。**(无)** 包含未带标签的访问以及启用 UTM 统计前的历史记录。

Sink 取每个参数的首次出现值，移除控制字符、去除首尾空白，并最多保留 128 个 UTF-16 码元。筛选区分大小写，并将逗号视为标签内容的一部分。

## 近实时页面

::: tip 不是真正的实时流
这个页面**不用** WebSocket。大约每 10 秒刷新一次，并以大约每秒 1 个事件回放。暂停或标签页隐藏会停止回放。请当作“看起来像实时”的概览，而不是完整事件流。
:::

## 导出

可在仪表盘或统计导出 API 下载筛选后的 CSV（短链码、URL、访客、访问量、来源等）。

链接 JSON 导出是另一项功能 — 见[导入/导出](./import-export)。
