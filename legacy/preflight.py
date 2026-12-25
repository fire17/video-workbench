"""Generate and retrieve known media, inspect the streams and decode every frame."""
import argparse
import functools
import http.server
import json
from pathlib import Path
import subprocess as sp
import tempfile
import threading

CONFIG = Path(__file__).with_name("yt-dlp.conf").resolve()
FLOWER = "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4"


def run(*args):
    return sp.check_output(args, text=True, timeout=60).strip()


def check(source, destination):
    log = sp.run(["yt-dlp", "--ignore-config", "--config-locations", CONFIG, "-v",
                  "--max-filesize", "2M", "--retries", "1", "--socket-timeout", "12",
                  "-o", destination, "--", source],
                 capture_output=True, text=True, timeout=60)
    if log.returncode:
        errors = [line for line in log.stderr.splitlines() if line.startswith("ERROR:")]
        raise RuntimeError(errors[-1] if errors else "Download failed")
    runtime = next((s for s in log.stderr.splitlines() if "JS runtimes:" in s), "")
    if "node-" not in runtime:
        raise RuntimeError("yt-dlp did not detect Node")
    probe = json.loads(run("ffprobe", "-v", "error", "-count_frames", "-show_entries",
                           "stream=codec_name,nb_read_frames:format=duration,size",
                           "-of", "json", destination))
    codecs = {s["codec_name"]: int(s["nb_read_frames"]) for s in probe["streams"]}
    if codecs.get("h264", 0) < 1 or codecs.get("aac", 0) < 1:
        raise ValueError("Missing video or audio")
    run("ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", destination,
        "-map", "0:v", "-map", "0:a", "-f", "null", "-")
    print(runtime, destination.name, probe["format"], codecs)
    return codecs


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--online", action="store_true")
    args = parser.parse_args()
    print("yt-dlp", run("yt-dlp", "--ignore-config", "--version"))
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        media = root / "media"
        media.mkdir()
        sample, copy = media / "sample.mp4", root / "copy.mp4"
        run("ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i",
            "testsrc2=size=160x90:rate=12:duration=1", "-f", "lavfi", "-i",
            "sine=frequency=540:duration=1", "-c:v", "libx264", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "48k", "-movflags", "faststart", sample)
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=media)
        with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                counts = check(f"http://127.0.0.1:{server.server_port}/sample.mp4", copy)
            finally:
                server.shutdown()
                thread.join()
        if counts["h264"] != 12 or copy.read_bytes() != sample.read_bytes():
            raise ValueError("Sample mismatch")
        print("Loopback download, exact byte comparison and full decode passed")
        if args.online:
            check(FLOWER, root / "flower.mp4")
            print("HTTPS download and full decode passed")


if __name__ == "__main__":
    main()
