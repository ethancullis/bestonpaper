"""Split data/v2_update.sql into migrate/NN.sql files that D1's exec() can run (one statement per line)."""
import json, os, re
here = os.path.dirname(__file__)
src = open(os.path.join(here, "..", "data", "v2_update.sql")).read()
stmts = [re.sub(r",\n\(", ",(", s.strip()) + ";" for s in src.split(";\n") if s.strip()]
out = os.path.join(here, "..", "migrate"); os.makedirs(out, exist_ok=True)
for f in os.listdir(out): os.remove(os.path.join(out, f))
files, cur, size = [], [], 0
def flush():
    global cur, size
    if cur:
        name = f"{len(files):02d}.sql"; open(os.path.join(out, name), "w").write("\n".join(cur) + "\n"); files.append(name)
    cur, size = [], 0
alter = [s for s in stmts if s.startswith("ALTER")]; rest = [s for s in stmts if not s.startswith("ALTER")]
cur = alter; flush()  # file 00: the new columns (a retry skips it if they exist)
for s in rest:
    assert "\n" not in s and len(s) < 95000, len(s)
    if size + len(s) > 150000: flush()
    cur.append(s); size += len(s)
flush()
json.dump(files, open(os.path.join(out, "index.json"), "w"))
print(len(files), "files")
