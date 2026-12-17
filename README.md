<div align="center">

<img src="public/logo.png" width="96" height="96" alt="xFetch Logo" />

# xFetch

### 极简、开箱即用的跨平台桌面视频下载工具

[![Build Windows](https://github.com/xLuckww/xFetch/actions/workflows/build-windows.yml/badge.svg)](https://github.com/xLuckww/xFetch/actions/workflows/build-windows.yml)
[![Release](https://img.shields.io/github/v/release/xLuckww/xFetch)](https://github.com/xLuckww/xFetch/releases)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-blue.svg)](LICENSE)

[下载安装](#下载安装) · [核心特性](#核心特性) · [使用说明](#使用说明) · [技术架构](#技术架构) · [从源码构建](#从源码构建)

</div>

---

## 简介

**xFetch**（原名 `xVideo`）是一款基于 [Tauri 2](https://tauri.app/) 与 [yt-dlp](https://github.com/yt-dlp/yt-dlp) 打造的桌面端视频下载应用，支持 YouTube、Bilibili、抖音、Twitter / X 等 **1000+ 网站**。

**真正开箱即用**：安装包自带下载引擎（`yt-dlp`）、音视频处理工具（`ffmpeg` / `ffprobe`）与 JavaScript 运行时（`deno`），无需配置 Python、Node.js 或任何系统环境变量。

- **粘贴即用**：直接粘贴视频链接，甚至整段抖音/App 分享文案，自动提取链接解析
- **画质与封装自由选择**：支持按分辨率挑选画质或自动选择最佳音画合并，提供 **MP4 / MKV** 封装容器选项
- **音频一键提取**：支持转换为 MP3 / M4A / AAC / OPUS / FLAC / WAV，或直接保留原编码音轨
- **批量下载与播放列表展开**：支持多行粘贴或导入 `.txt` 链接列表、并发控制、自动跳过历史已下载视频
- **专业字幕管理**：精准区分官方字幕与自动生成字幕，支持单独下载、格式转换（SRT / VTT / ASS / LRC）及嵌入视频
- **内置引擎在线更新**：应用内一键从 yt-dlp 官方 Release 更新引擎，全程 SHA256 校验，随时可恢复内置版本
- **友好中文报错与隐私保护**：常见错误全部翻译为中文并附处理建议；启用 CSP 安全策略、日志/报错代理凭据自动脱敏、浏览器 Cookie 副本隔离于应用私有目录

---

## 下载安装

前往 [Releases](https://github.com/xLuckww/xFetch/releases) 下载对应平台安装包：

| 平台 | 安装包 | 系统要求 |
|------|--------|----------|
| macOS（Apple Silicon） | `xFetch_<版本>_aarch64.dmg` | macOS 11 及以上 |
| Windows x64 | `xFetch_<版本>_x64-setup.exe` 或 `xFetch_<版本>_x64_en-US.msi` | Windows 10 及以上 |

> **macOS 首次打开提示**：由于目前未经 Apple 开发者公证，若系统提示「无法验证开发者」，请在 Finder 中右键点击 `xFetch.app` →「打开」，或在「系统设置 → 隐私与安全性」中点击「仍要打开」。

---

## 核心特性

### 单个下载
- 自动解析标题、封面、作者、时长与播放量
- 视频格式按画质/帧率排序，支持 **MP4 / MKV** 封装切换
- 仅音频模式支持 MP3 / M4A / AAC / OPUS / FLAC / WAV / 保留原格式
- 实时显示下载百分比、速率与剩余时间，支持随时取消并清理子进程树

### 批量下载
- 支持批量粘贴或导入 `.txt` 文本文件，播放列表链接自动展开为单条任务
- 可配置统一画质预设、并发下载数、跳过已下载、出错时继续

### 后处理与字幕
- 支持嵌入字幕、封面、元数据、章节信息，以及 YouTube SponsorBlock 广告片段去除
- 独立「字幕管理」页可预览全部官方/自动字幕并单独下载

### 网络、Cookie 与引擎管理
- 支持直接读取 Chrome / Firefox / Safari / Edge / Brave / Chromium 浏览器 Cookie（包含运行态 `-wal` 同步复制）或手动导入 `cookies.txt`
- 支持 HTTP / HTTPS / SOCKS5 代理、下载限速、重试次数、并发分片数与自定义文件名模板
- 应用内查看内置组件状态并在线更新 yt-dlp 引擎

---

## 使用说明

1. 复制任意视频页面链接（或整段分享文案）
2. 粘贴到「下载」页输入框，点击「解析」
3. 选择目标画质 / 封装格式（或切换「仅音频」「字幕」标签），点击下载即可

**遇到需要登录或人机验证的网站（如 YouTube / 抖音）？**
- 在「下载」页打开「启用 Cookie」，选择已登录该网站的浏览器或导入 `cookies.txt`。
- macOS 首次读取浏览器 Cookie 需要在「系统设置 → 隐私与安全性 → 完全磁盘访问权限」中勾选 `xFetch` 后重启应用。
- 更多排查方法见 [产品文档](docs/产品文档.md#4-常见问题)。

---

## 技术架构

| 组件 | 说明 |
|------|------|
| [Tauri 2](https://tauri.app/) + Rust | 跨平台桌面外壳、进程组管理、Cookie 隔离、引擎在线更新与安全校验 |
| React 19 + TypeScript + Zustand + Tailwind CSS 4 | 轻量响应式界面与状态管理 |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | 从源码以 PyInstaller onedir 构建的独立下载引擎 |
| [FFmpeg](https://ffmpeg.org/) / ffprobe | 音视频合并、格式封装（MP4/MKV）、音频转码与字幕/封面嵌入 |
| [Deno](https://deno.com/) | YouTube 页面校验所需的内置 JavaScript 运行时 |

应用包内组件分布：

| 组件 | macOS 包内位置 |
|------|----------------|
| 下载引擎 | `Contents/Resources/engine/yt-dlp_macos/` |
| ffmpeg / ffprobe / deno | `Contents/MacOS/` |
| yt-dlp 插件（抖音修补等） | `Contents/Resources/yt-dlp-plugins/` |

---

## 从源码构建

### macOS（Apple Silicon）

前置依赖：Node.js、Rust、[uv](https://github.com/astral-sh/uv)，以及位于同级目录的 `yt-dlp` 源码（`../yt-dlp`，可通过 `YTDLP_SRC` 环境变量指定）。

```bash
npm install
npm run engine          # 构建 yt-dlp 引擎并下载 ffmpeg / deno（首次或升级时运行）
npm run tauri dev       # 开发模式运行
npx tauri build         # 构建安装包（可设置 APPLE_SIGNING_IDENTITY 签名）
```

> `npm run engine -- engine` 仅重建引擎，`npm run engine -- tools` 仅下载外部工具。产物位于 `src-tauri/engine/` 与 `src-tauri/binaries/`（已加入 `.gitignore`）。

### Windows

通过 GitHub Actions 工作流 [.github/workflows/build-windows.yml](.github/workflows/build-windows.yml) 构建：在 Actions 页面手动触发 `Build Windows`，可自定义 `ytdlp_ref` 提交与目标 `release_tag`。

### 排查日志位置

- **macOS**：`~/Library/Logs/com.xluck.xfetch/`
- **Windows**：`%LOCALAPPDATA%\com.xluck.xfetch\logs\`

日志中的代理账号密码已自动脱敏。

---

## 开源许可与致谢

本项目基于 [GNU General Public License v3.0](LICENSE) 开源。

感谢以下优秀的开源项目：
- [yt-dlp](https://github.com/yt-dlp/yt-dlp)（Unlicense）
- [FFmpeg](https://ffmpeg.org/)（随应用分发的构建为 GPL 许可）
- [Deno](https://deno.com/)（MIT）
- [Tauri](https://tauri.app/)（MIT / Apache-2.0）
