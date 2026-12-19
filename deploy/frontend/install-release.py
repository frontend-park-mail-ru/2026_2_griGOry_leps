#!/usr/bin/python3
import fcntl
import filecmp
import os
import re
import shutil
import signal
import sys
import tarfile
import tempfile
from pathlib import Path, PurePosixPath
from urllib.request import urlopen


ROOT = Path("/opt/goget/frontend")
ORIGIN = "http://127.0.0.1:8001"
CHECKS = {
    "/": "index.html",
    "/profile/messages": "index.html",
    "/admin/": "admin/index.html",
    "/serv_work.js": "serv_work.js",
}
MAX_RELEASE_SIZE = 150 * 1024 * 1024
MAX_RELEASE_ENTRIES = 5000


def entrypoints(release):
    assets = release / "assets"
    bundles = []
    for name in ("shop", "onlineconf"):
        matches = list(assets.glob(f"{name}-*.js"))
        if len(matches) != 1 or not matches[0].is_file() or not matches[0].stat().st_size:
            raise ValueError(f"Expected one non-empty {name} entry point")
        bundles.append(matches[0].relative_to(release))
    return bundles


def unpack_release(source, directory):
    size = 0
    with tarfile.open(fileobj=source, mode="r|gz") as archive:
        for index, member in enumerate(archive):
            name = PurePosixPath(member.name)
            size += member.size
            if index >= MAX_RELEASE_ENTRIES or not 0 <= size <= MAX_RELEASE_SIZE:
                raise ValueError("Frontend archive is too large")
            if name.is_absolute() or ".." in name.parts or "\\" in member.name:
                raise ValueError(f"Unexpected archive path: {member.name}")

            destination = directory.joinpath(*name.parts)
            if member.isdir():
                destination.mkdir(parents=True, exist_ok=True)
            elif member.isfile() and name.parts:
                destination.parent.mkdir(parents=True, exist_ok=True)
                with archive.extractfile(member) as content, destination.open("xb") as target:
                    shutil.copyfileobj(content, target)
            else:
                raise ValueError(f"Unexpected archive entry: {member.name}")

    for name in {*CHECKS.values(), "offline.html"}:
        if not (directory / name).is_file() or not (directory / name).stat().st_size:
            raise ValueError(f"Release is missing {name}")
    return entrypoints(directory)


def same_release(candidate, target):
    def files(directory):
        return {file.relative_to(directory) for file in directory.rglob("*") if file.is_file()}

    candidate_files = files(candidate)
    return candidate_files == files(target) and all(
        filecmp.cmp(candidate / file, target / file, shallow=False) for file in candidate_files
    )


def check_release(release, bundles):
    bundle_routes = {f"/{bundle.as_posix()}": bundle for bundle in bundles}
    for route, name in {**CHECKS, **bundle_routes}.items():
        expected = (release / name).read_bytes()
        with urlopen(ORIGIN + route, timeout=8) as response:
            if response.read(len(expected) + 1) != expected:
                raise RuntimeError(f"Unexpected frontend response at {route}")


def install_release(root, sha, archive):
    releases = root / "releases"
    current = root / "current"
    with (root / ".deploy.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        previous = current.readlink()
        with tempfile.TemporaryDirectory(dir=releases, prefix=".incoming-") as work:
            staging = Path(work)
            candidate = staging / "site"
            candidate.mkdir()
            bundles = unpack_release(archive, candidate)

            target = releases / sha
            if target.is_symlink() or (target.exists() and not target.is_dir()):
                raise ValueError("Unexpected release directory")
            if target.exists():
                if not same_release(candidate, target):
                    raise ValueError(f"Existing release {sha} differs from the submitted build")
            else:
                candidate.rename(target)

            def switch_to(release):
                link = staging / "current"
                link.symlink_to(release, target_is_directory=True)
                link.replace(current)

            try:
                switch_to(target)
                check_release(target, bundles)
            except BaseException:
                switch_to(previous)
                print(f"Restored frontend release {previous}", file=sys.stderr)
                raise
            print(f"Frontend release {sha} is active")


def handle_signal(number, _frame):
    raise SystemExit(128 + number)


if __name__ == "__main__":
    if os.geteuid() != 0 or len(sys.argv) != 2 or not re.fullmatch(r"[a-f0-9]{40}", sys.argv[1]):
        sys.exit(f"Usage: sudo {sys.argv[0]} COMMIT_SHA < frontend.tar.gz")

    for number in (signal.SIGHUP, signal.SIGINT, signal.SIGTERM):
        signal.signal(number, handle_signal)

    try:
        # Files and directories must be readable by the web server after activation.
        os.umask(0o022)
        install_release(ROOT, sys.argv[1], sys.stdin.buffer)
    except (OSError, ValueError, RuntimeError, tarfile.TarError) as error:
        sys.exit(str(error))
