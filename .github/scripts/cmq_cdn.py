"""Probe real artifacts, not just HEAD responses. Only publish verified routes."""
import argparse
import concurrent.futures
import hashlib
import io
import json
import re
import http.client
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REPO = "pingmalu/pingmalu.github.io"
FILES = {"windows-x64": "cmq.exe", "linux-x64": "cmq"}
MIRRORS = json.loads((ROOT / "_data/cdn_mirrors.json").read_text(encoding="utf8"))


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def probe(item):
    url, expected = item
    try:
        with urllib.request.build_opener(NoRedirect).open(url, timeout=12) as response:
            if response.status != 200 or response.headers.get_content_type() == "text/html":
                return "not a download"
            content = response.read(expected[0] + 1)
            if (len(content), hashlib.sha256(content).hexdigest()) != expected:
                return "length/hash mismatch"
            return "OK"
    except urllib.error.HTTPError as error:
        return f"HTTP {error.code}"
    except (OSError, http.client.HTTPException, ValueError) as error:
        return str(error)


def measure(paths):
    with concurrent.futures.ThreadPoolExecutor(max_workers=7) as pool:
        for (url, _), result in zip(paths, pool.map(probe, paths)):
            print(result, url, flush=True)
            if result == "OK":
                yield url.split("/")[2]


def verify_package(blob, platform, info):
    meta = info["files"][platform]
    transport = meta["zip"]
    expected = (len(blob), hashlib.sha256(blob).hexdigest())
    if not 0 < len(blob) <= 20_000_000 or expected != (transport["size"], transport["sha256"]):
        raise ValueError("invalid CMQ ZIP size or digest")
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        if archive.namelist() != [FILES[platform]] or archive.comment:
            raise ValueError("unexpected ZIP entries")
        entry = archive.infolist()[0]
        if (entry.compress_type != zipfile.ZIP_DEFLATED or entry.flag_bits or entry.extra or
                entry.comment or not 0 < entry.file_size == transport["unpacked"] <= 20_000_000):
            raise ValueError("invalid ZIP member")
        payload = archive.read(entry)
    size = meta["size"]
    if (not 1024 < size < len(payload) < size + 4096 or payload[size:size+6] != b"\nCMQ1:" or
            hashlib.sha256(payload[:size]).hexdigest() != meta["sha256"]):
        raise ValueError("invalid CMQ file")
    inner = json.loads(payload[size+6:])
    original = dict(info, files={p: {k: v for k, v in asset.items() if k != "zip"}
                                 for p, asset in info["files"].items()})
    if len(inner["sig"]) != 128 or json.loads(inner["data"]) != original:
        raise ValueError("CMQ manifest mismatch")
    return expected


def check(tag, publish, folder):
    if not re.fullmatch(r"[0-9]{8}(-[0-9]+)?", tag):
        raise ValueError("invalid tag")
    raw = (folder / "release.json").read_bytes()
    envelope = json.loads(raw)
    manifest = json.loads(envelope["data"])
    if manifest["product"] != "cmq" or not {"windows-x64"} <= set(manifest["files"]) <= FILES.keys():
        raise ValueError("incomplete CMQ release")
    routes = {key: [] for key in FILES}
    latest = dict(envelope, tag=tag, routes=routes)
    for platform in FILES:
        name = platform + "/cmq.zip"
        path = folder / name
        if platform not in manifest["files"] and not path.exists():
            continue
        blob = path.read_bytes()
        # A Windows-only release keeps the last independently signed Linux image.
        record = envelope if platform in manifest["files"] else json.loads((path.parent / "release.json").read_bytes())
        info = json.loads(record["data"])
        if info.get("product") != "cmq" or len(record["sig"]) != 128:
            raise ValueError("missing CMQ signature")
        if record is not envelope:
            latest["linux"] = dict(record, tag=tag, routes=routes)
        expected = verify_package(blob, platform, info)
        if publish and (ROOT / "_site/static/cmq" / name).read_bytes() != blob:
            raise ValueError("Jekyll changed " + name)
        paths = [(f"https://{host}/gh/{REPO}@{tag}/static/cmq/{name}", expected)
                 for host in MIRRORS if host in info["mirrors"]]
        routes[platform] = list(measure(paths))
        if not paths:
            print("No package mirrors configured for " + platform + ", using Pages")
        elif not routes[platform]:
            print("::warning::No matching mirror for " + platform + ", using Pages")
        if not publish:
            direct = [(f"https://pingmalu.github.io/static/cmq/{name}", expected),
                      (f"https://raw.githubusercontent.com/{REPO}/{tag}/static/cmq/{name}", expected),
                      (f"https://git.malu.me/static/cmq/{name}", expected)]
            if not list(measure(direct)) and not routes[platform]:
                raise SystemExit("no verified download for " + name)
    if publish:
        # The routing hints are deliberately outside the publisher's signed data.
        target = ROOT / "_site/static/cmq/latest.json"
        target.write_text(json.dumps(latest), encoding="utf8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("tag", nargs="?")
    parser.add_argument("--publish", action="store_true")
    parser.add_argument("--folder", type=Path, default=ROOT / "static/cmq")
    parser.add_argument("--control", action="store_true", help="known public ZIP format sample")
    args = parser.parse_args()
    if args.control:
        expected = (1170, "e36d2ee9fbc41f7fe0b2717dc4b1fdc1978c9396dd28f3398b1f3a1a29dc146c")
        base = "golang/go@go1.23.0/src/archive/zip/testdata/test.zip"
        urls = ["https://raw.githubusercontent.com/" + base.replace("@", "/")]
        urls += [f"https://{host}/gh/{base}" for host in MIRRORS]
        list(measure([(url, expected) for url in urls]))
    elif args.tag:
        check(args.tag, args.publish, args.folder)
    else:
        parser.error("tag or --control required")
