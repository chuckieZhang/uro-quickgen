# URO 快速生成 · R9

给已有 URO 工作区的使用者和开发者。插件在对话框中提供 OneSyn S1 / S2 图片和视频模型选择、参考素材、生成历史和 Seedance 队列。它需要 URO 宿主，不能作为独立网站启动。仓库不包含账号、密钥或生成额度。

## 快速使用

环境：Node.js 24、已装好依赖且可以正常启动的 URO 工作区。验证版本为 DSH 0.2.2-rc.5；工作区需包含 `profiles/urown-studio`、`packages/uro-studio` 和 `packages/uro-studio-engine` 的 node_modules。安装 FFmpeg 并将 ffprobe 加入 PATH，用于参考素材检查。以下示例使用 Windows PowerShell。

1. 解压 Release 附件 **uro-quickgen-r9.zip**，进入包含 quickgen.mjs 的目录。GitHub 自动生成的 Source code 或 git clone 只有源码，需要下方的构建步骤。
2. 运行下面的命令，参数换成本机 URO 根目录。setup 在解压目录内关联相应依赖，在用户目录创建专用配置，不会替换原 URO 的 profile。

```powershell
node quickgen.mjs setup "D:\URO"
```

3. 用编辑器打开命令显示的 `.uro-quickgen/onesyn.json`，填写自己获授权的 S1、S2 密钥，未启用的站点保留空字符串。以 UTF-8 保存。使用视频参考素材时，另需由上传网关管理员提供 `video-upload.key`，放在同一目录。视频参考将上传至 `https://studio.onesyn.ai/uro-quickref` 换取临时签名链接。普通文生视频不需要这份上传凭据。
4. 使用 Release 预编译 ZIP 时直接运行：

```powershell
node quickgen.mjs start
```

打开终端显示的本机登录链接，选择快速生成或切换图片、视频模型。默认端口为 3169；退出用 Ctrl+C。启动链接仅供本人使用。模型列表由 OneSyn 账号的权限和实时能力决定，提交生成会使用该账号的额度。

## 从源码构建

克隆仓库后先执行上述 setup，再运行：

```powershell
node quickgen.mjs build
node quickgen.mjs test
node quickgen.mjs start
```

构建复用已有 URO 工作区的工具链和锁定的依赖。无需在插件目录单独执行 npm install。测试使用模拟接口和本地媒体，不会发起实际生成。预编译包也带源码，可以重新构建。

## 配置与排查

- `URO_QUICKGEN_HOME` 可指定新的专用数据目录，需在 setup 和 start 使用相同值。默认是用户主目录的 `.uro-quickgen`，含本机密钥、插件配置与会话。请勿把它放入仓库或分享给他人。不要与已有 URO 实例共用此目录。
- `URO_QUICKGEN_PORT` 可更改端口。移动解压目录后请重跑 setup。停止实例后，可删除插件目录中的依赖链接；目标依赖属于原 URO 工作区。
- Seedance 的已受理任务如连续至少 5 次状态未知或查询返回 404，并持续满 10 分钟，将让后续任务继续。原任务保留任务号，后台跟踪最多 24 小时，之后仍能打开会话刷新。未确认的请求不会自动重新生成。
- Seedream 使用 S1 专用查询路径。上游欠费、服务方无素材、未返回任务号有不同提示；先查看错误详情再决定是否重试。浏览器读取视频元数据后同时显示请求规格和实际尺寸。

## 代码导览

| 文件 | 作用 |
| --- | --- |
| [quickgen.mjs](quickgen.mjs) | 安装、构建、测试和独立启动 |
| [composer.tsx](packages/uro-studio/src/client/composer.tsx) | 输入框、模型和参考素材 |
| [thread.tsx](packages/uro-studio/src/client/thread.tsx) | 队列、回执、视频尺寸 |
| [hub.ts](packages/uro-studio/src/host/hub.ts) | 读取本地凭据、发布临时参考链接 |
| [onesyn.ts](packages/uro-studio-engine/src/host/onesyn.ts) | 模型能力、请求体和响应解析 |
| [service.ts](packages/uro-studio-engine/src/host/service.ts) | 任务持久化、按序提交、恢复与查询 |
| [onesyn.test.mjs](packages/uro-studio/tests/onesyn.test.mjs) | 含模拟时间、异常、重启和参考素材的回归案例 |

插件保留 Studio 构建所需的共用模块，默认使用 OneSyn 直连配置。第三方依赖声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
