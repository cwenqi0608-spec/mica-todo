<div align="center">

# Mica

一张浮在 Mac 桌面上的待办清单。时间可以只选「明天下午」，忙时轻点一下，清单就收成一颗网球。

**[快速开始](#快速开始)　·　[交给编程助手](#交给编程助手)　·　[自动收件](#自动收件)　·　[English](README.en.md)**

<img src="docs/mica.gif" alt="Mica 在虚构的项目页右侧调节透明度，收成网球后轻弹贴边，再展开清单。" width="720">

[观看 30 秒演示](docs/mica.mp4)　·　[静态预览](docs/mica.png)　·　[发布封面](docs/cover.png)　·　macOS 26　·　Swift + WebKit　·　[MIT](LICENSE)

</div>

Mica 把时间放在每条任务上方。你可以在同一张清单里放下一个月的目标、明天下午的约会和一场精确到分钟的面试。双击文字划掉任务，再双击就能恢复。

这个仓库把整套产品做成了一个 **Agent Skill**。安装后，编程助手可以从可运行的源码开始，按你的习惯改外观、调整交互，或接入已有的任务来源。你也可以跳过助手，直接在 Mac 上构建。

## 快速开始

下载仓库 ZIP 并解压，或使用已有的本地副本。从包含本页的仓库根目录运行命令。

**先试一条虚拟任务**　只需 Python 3.9 或以上版本。下面的命令检查格式，不会添加任务、连接邮箱或写入桌面清单。

```sh
python3 skills/mica-todo/scripts/mica.py send skills/mica-todo/assets/interview.json
```

看到 `Valid task. Dry run, nothing written.` 就说明校验成功。

**在 Mac 上打开清单**　需要 macOS 26 及相应的 Xcode Command Line Tools。以下步骤会在新目录生成一份独立项目。若 `MyMica` 已存在，请换个新名字。

```sh
python3 skills/mica-todo/scripts/mica.py init MyMica
cd MyMica
zsh Scripts/build.sh
open outputs/Mica.app
```

首次打开会显示四条示例。按 **⌘N** 写下第一条待办，保存后示例自动退场。界面为简体中文，日期按香港时间显示。构建产物使用本机临时签名，仓库只分发源码。

## 交给编程助手

把 [skills/mica-todo](skills/mica-todo) 整个文件夹装进支持 `SKILL.md` 的工具。以 Codex 为例，在仓库根目录运行下方命令。已有同名目录时会停止，保护原有修改。

```sh
python3 install.py
```

打开新的 Codex 会话，用 `$mica-todo` 调用。可以直接试下面任意一条。

> 用 $mica-todo 在新目录 StudyList 里做一张论文待办清单。保留悬浮网球，把示例换成读文献、写提纲、交初稿。只用本地数据。

> 用 $mica-todo 检查我现有的 Mica 项目。让「明天下午」在重启后仍显示下午，验证从时段切回分钟时可以取消。

> 用 $mica-todo 把一条面试邀请整理成待办，先给我看 JSON。不要访问邮箱，也不要实际写入。

## 日常操作

<img src="docs/period.png" alt="选择明天下午，保留独立的时段。" width="720">

**时间可以留白**

点任务上方的小字，选择月、日、时段或分钟。选「时段」时，上午、下午、晚上会出现在时钟原来的位置。没定日期就选「清除时间」。

**只标记重要的字**

划选一段文字，在上方的小轮盘试色，松手应用。四种颜色可以和粗体叠加。双击完成，划线跟着文字换行。

**腾出屏幕**

点右上角的减号或按 ⌘M。拖动网球，松手后会轻弹贴边。滚轮或双指滑动可以原地转球。点一下就回到原来的位置。

从右下角拖动调整窗口大小，双击恢复自动尺寸。「···」里可以调整透明度、置顶或隐藏已完成项。清单用于展示与排序，没有闹钟功能。

## 自动收件

Mica 只读取 Mac 本地文件。你可以先单独使用桌面清单，再把支持本机写入的脚本或助手接进来。仓库不包含账号、个人任务或预设的邮箱监控。

```text
助手或脚本 → Inbox 中的一条 JSON → Mica 去重并保存 → Processed 回执
```

从仓库根目录运行以下命令，向**刚才构建并打开的示例应用**发送一个测试文件。它只会更新上次测试时间。命令会等六秒，再查询这条测试的回执。

```sh
INBOX="$HOME/Library/Application Support/MicaStarter/Inbox"
CLI="skills/mica-todo/scripts/mica.py"
receipt=$(python3 "$CLI" probe --inbox "$INBOX" --write)
sleep 6
python3 "$CLI" status "$receipt" --inbox "$INBOX"
```

`processed` 表示已接收。若是 `pending`，先结束正在进行的编辑，再查同一个文件名。外部助手需要从它实际运行的环境再做一次投递验证。云端同名目录无法到达这台 Mac。

同一行动改期时复用原编号。手动修改过的文字和时间分别受到保护。具体字段、回执和离线限制见[收件协议](skills/mica-todo/references/inbox.md)。

## 继续开发

| 想做什么 | 从哪里开始 |
| --- | --- |
| 了解助手如何选择步骤 | [SKILL.md](skills/mica-todo/SKILL.md) |
| 调整玻璃、手势、网球手感 | [交互设计](skills/mica-todo/references/interaction.md) |
| 定位源码与测试 | [工程地图](skills/mica-todo/references/engineering.md) |
| 运行离线测试或贡献改动 | [贡献指南](CONTRIBUTING.md) |

英文演示使用绘制的 Mac 桌面、虚构项目页和示例任务。实装应用使用简体中文，窗口透出你自己的桌面。项目采用 [MIT 许可证](LICENSE)。
