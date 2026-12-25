"""Offline matched-pair listening checks. Python 3.10+, no dependencies."""
import argparse, csv, random, statistics, wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIMS = "pronunciation naturalness prosody cleanliness consistency".split()


def read(path):
    with Path(path).open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f, delimiter="\t"))


def write(path, rows):
    with path.open("x", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), delimiter="\t")
        w.writeheader()
        w.writerows(rows)


def require(test, msg):
    if not test:
        raise ValueError(msg)


def load():
    rows = read(ROOT / "pairs.tsv")
    require([r["id"] for r in rows] == [f"{i:02d}" for i in range(1,31)], "IDs")
    for r in rows:
        require(None not in r and all(x and x.strip() for x in r.values()), r["id"])
        require(r["split"] == ("dev" if int(r["id"]) <= 18 else "reserve"), "Split")
        for lang in ["he", "en"]:
            require(not any(c.isdigit() for c in r[lang+"_spoken"]), r["id"])
        require(any("א" <= c <= "ת" for c in r["he_input"]), r["id"])
    return rows


def blind(rows, args):
    rng = random.Random(args.seed)
    cases = [(r, lang) for r in rows if r['split']==args.split
             for lang in args.lang]
    rng.shuffle(cases)
    out = args.out
    source = {"baseline":args.baseline, "candidate":args.candidate}
    require(args.baseline.resolve()!=args.candidate.resolve(), "Use two different folders")
    specs = set()
    for r,lang in cases:
        for folder in source.values():
            p = folder / f"{lang}-{r['id']}.wav"
            with wave.open(str(p)) as w:
                require(w.getnframes()>0 and w.getcomptype()=="NONE", str(p))
                specs.add((w.getnchannels(),w.getsampwidth(),w.getframerate()))
    require(len(specs)==1, "Match PCM format, channels and sample rate before blinding")
    out.mkdir(parents=True, exist_ok=False)
    panel = out / "panel"
    panel.mkdir()
    key, ballot = [], []
    for i,(r,lang) in enumerate(cases,1):
        order = list(source)
        rng.shuffle(order)
        for letter,system in zip("AB",order):
            fname=f"{i:03d}-{letter}.wav"
            p=source[system] / f"{lang}-{r['id']}.wav"
            with wave.open(str(p)) as w, wave.open(str(panel / fname),"wb") as dst:
                dst.setparams(w.getparams())
                frames=w.readframes(w.getnframes())
                require(len(frames)==w.getnframes()*w.getnchannels()*w.getsampwidth(), "Truncated WAV")
                dst.writeframes(frames)
            key.append(dict(file=fname,lang=lang,id=r["id"],system=system))
            ballot.append(dict(file=fname,prompt=r[lang+"_input"],cue=r[lang+"_cue"],
                               **dict.fromkeys(DIMS+["critical","notes"],"")))
    write(out / "private-key.tsv",key)
    write(panel / "ratings.tsv",ballot)
    print(f"{len(cases)} matched pairs. Share only {panel} with listeners.")


def score(args):
    key=read(args.key)
    require(len({r["file"] for r in key})==len(key)>0,"Invalid key")
    data={}
    for path in args.ballots:
        rows=read(path)
        results={r["file"]:r for r in rows}
        require(len(results)==len(rows) and set(results)=={r["file"] for r in key}, str(path))
        for k in key:
            row=results[k["file"]]
            values=[int(row[d]) for d in DIMS+["critical"]]
            require(all(1<=v<=5 for v in values[:-1]) and values[-1] in (0,1), k["file"])
            data.setdefault((k["lang"],k["id"],k["system"]),[]).append(values)
    print("Listeners",len(args.ballots))
    for lang in sorted({r["lang"] for r in key}):
        ids=sorted({r["id"] for r in key if r["lang"]==lang})
        print(lang, len(ids),"prompts. Paired candidate minus baseline, by prompt.")
        for j,d in enumerate(DIMS+["critical"]):
            def values(system):
                return [statistics.mean(v[j] for v in data[lang,i,system]) for i in ids]
            a,b=values("baseline"),values("candidate")
            diff=[y-x for x,y in zip(a,b)]
            print(f"{d:15s} {statistics.mean(a):.3f} -> {statistics.mean(b):.3f}  delta {statistics.mean(diff):+.3f}")
        for i in ids:
            if any(v[-1] for v in data[lang,i,'candidate']):
                print('Check critical error',lang,i)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    commands=p.add_subparsers(dest="mode",required=True)
    commands.add_parser("check")
    b=commands.add_parser("blind")
    for name in ["baseline","candidate","out"]:
        b.add_argument(name,type=Path)
    b.add_argument("--seed",type=int,required=True)
    b.add_argument("--split",choices=["dev","reserve"],default="dev")
    b.add_argument("--lang",nargs="+",choices=["he","en"],default=["he","en"])
    s=commands.add_parser("score")
    s.add_argument("key",type=Path)
    s.add_argument("ballots",nargs="+",type=Path)
    rows=load()
    args=p.parse_args()
    if args.mode=="check":
        print("PASS 30 aligned text pairs, 18 development and 12 reserved. No audio tested.")
    elif args.mode=="blind":
        blind(rows,args)
    else:
        score(args)
