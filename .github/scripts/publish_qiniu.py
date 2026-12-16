"""清空博客镜像并刷新 CDN，默认只读。"""

import argparse
import os
import sys
from pathlib import Path

from qiniu import BucketManager, CdnManager, build_batch_delete

BUCKET = "pingmalu-github-io"
ROOTS = ["http://git.malu.me/", "https://git.malu.me/"]


def list_keys(manager):
    keys = []
    marker = None
    while True:
        page, _, info = manager.list(BUCKET, marker=marker, limit=1000)
        if info.status_code != 200 or not isinstance(page, dict):
            raise SystemExit(f"列举失败 HTTP {info.status_code}")
        keys.extend(item["key"] for item in page.get("items", []))
        marker = page.get("marker")
        if not marker:
            return keys


def publish(manager, cdn, apply):
    keys = list_keys(manager)
    print(f"{BUCKET} 共 {len(keys)} 个对象，CDN 目标 {ROOTS}")
    if not apply:
        print("只读预演")
        return

    deleted = 0
    for start in range(0, len(keys), 1000):
        batch = keys[start:start + 1000]
        result, info = manager.batch(build_batch_delete(BUCKET, batch))
        if info.status_code not in (200, 298) or not isinstance(result, list):
            raise SystemExit(f"删除失败 HTTP {info.status_code}")
        codes = [item.get("code") for item in result]
        deleted += codes.count(200)
        print(f"累计删除 {deleted} 个对象")
        if len(codes) != len(batch) or set(codes) - {200, 612}:
            raise SystemExit(f"删除响应异常，状态码 {set(codes)}")

    remaining = len(list_keys(manager))
    print(f"已删除 {deleted} 个对象，复查剩余 {remaining} 个")
    if remaining:
        raise SystemExit("空间未清空，未刷新 CDN")
    result, info = cdn.refresh_dirs(ROOTS)
    if (info.status_code != 200 or not isinstance(result, dict)
            or result.get("code") != 200 or result.get("invalidDirs")
            or not result.get("requestId")):
        raise SystemExit(f"CDN 刷新未确认 HTTP {info.status_code}，响应 {result}")
    print(f"CDN 刷新已受理，任务 ID {result['requestId']}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="执行清空和刷新")
    args = parser.parse_args()
    os.environ["NO_PROXY"] = "*"
    scripts = Path(__file__).resolve().parents[3] / "m2" / "scripts"
    if not (scripts / "qiniu_common.py").is_file():
        sys.exit("找不到 ../m2/scripts/qiniu_common.py")
    sys.path.insert(0, str(scripts))
    from qiniu_common import auth

    client = auth()
    publish(BucketManager(client), CdnManager(client), args.apply)
