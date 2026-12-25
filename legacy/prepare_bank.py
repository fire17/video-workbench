"""Import the synthetic phrase bank without touching the original or unrelated files."""
from argparse import ArgumentParser
from pathlib import Path
import hashlib
import json
import re


def prepare(source, dest):
    manifest = (source / "bank.json").read_bytes()
    info = json.loads(manifest)
    voices = info["voices"]
    if (not isinstance(voices, dict) or len(voices) != 15
            or not all(re.fullmatch("[a-z]+", v) for v in voices)
            or len(info["lines"]) != 7 or info["levels"] != [6, 50, 97]):
        raise ValueError("Expected 15 voices, seven phrases and levels 6/50/97")
    files = {Path("bank.json"): manifest}
    digests = set()
    for voice in voices:
        for line in range(7):
            for level in range(3):
                rel = Path("bank") / f"{voice}-{line}-{level}.mp3"
                data = (source / rel).read_bytes()
                digest = hashlib.sha256(data).digest()
                if len(data) < 2000 or digest in digests:
                    raise ValueError(f"Short or duplicate sample {rel}")
                digests.add(digest)
                files[rel] = data

    # Check the whole set before writing. Never replace local recordings.
    if (dest / "bank").is_symlink():
        raise ValueError("Refusing to follow a bank directory symlink")
    for rel, data in files.items():
        out = dest / rel
        if out.is_symlink() or (out.exists() and out.read_bytes() != data):
            raise FileExistsError(f"Set aside the existing file first: {out}")
    (dest / "bank").mkdir(exist_ok=True)
    for rel, data in files.items():
        out = dest / rel
        if not out.exists():
            with out.open("xb") as stream:
                stream.write(data)
    print(f"Verified and staged {len(digests)} distinct synthetic samples")


if __name__ == "__main__":
    here = Path(__file__).resolve().parent
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?", default=here.parent / "web" / "public",
                        help="Folder containing bank.json and bank/*.mp3")
    args = parser.parse_args()
    prepare(args.source, here / "live")
