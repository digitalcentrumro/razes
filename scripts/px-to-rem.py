"""One-off: convert Tailwind arbitrary px values to rem (base 14px) so the whole UI scales with the root font size.
Skips print documents (fixed A4 layout), breakpoint variants (min-[…]: / max-[…]:) and hairlines (< 2px)."""
import io, re, sys
from pathlib import Path

ROOT = Path("src")
SKIP = ("app/print", "components/print", "i18n")
BRACKET = re.compile(r"(?<=[-\w])\[([^\]\s\"'`]*?\d*\.?\d+px[^\]\s\"'`]*?)\](?!:)")
PX = re.compile(r"(?<![A-Za-z0-9.])(\d*\.?\d+)px")

def rem(m):
    n = float(m.group(1))
    if n < 2:
        return m.group(0)
    v = f"{n / 14:.4f}".rstrip("0").rstrip(".")
    return f"{v}rem"

changed = 0
for p in list(ROOT.rglob("*.tsx")) + list(ROOT.rglob("*.ts")):
    rel = p.as_posix()
    if any(s in rel for s in SKIP):
        continue
    s = io.open(p, encoding="utf8").read()
    out = BRACKET.sub(lambda m: "[" + PX.sub(rem, m.group(1)) + "]", s)
    if out != s:
        io.open(p, "w", encoding="utf8", newline="").write(out)
        changed += 1
        print("converted", rel)
print(changed, "files")
