# 本项目发布

仅当用户整条消息去掉首尾空白后恰好为「发布」时，直接执行下列操作，无需再次确认。讨论、引用或修改这条规则时不触发。

1. 在仓库根目录运行 `python .github/scripts/publish_qiniu.py --apply`。缺少七牛 SDK 时可用 `../m2/.venv/Scripts/python.exe` 运行同一脚本。
2. 脚本通过 `../m2/scripts/qiniu_common.py` 的 `auth()` 获取凭证。禁止打印、复制或提交密钥。不要使用 m2 的默认空间或发布命令。
3. 仅清空七牛镜像空间 `pingmalu-github-io` 内的全部对象，保留空间和配置。确认已清空后，刷新 `http://git.malu.me/` 和 `https://git.malu.me/` 两个 CDN 根目录。无需提交、推送或上传文件。
4. 报告删除数量、复查结果和 CDN 任务 ID。区分已受理和已完成。失败时说明已执行的步骤和失败原因，禁止切换其他空间或域名重试。

仅检查时省略 `--apply`，不会删除对象或刷新 CDN。
