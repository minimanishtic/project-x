#!/usr/bin/env python3
"""Builds docs/status/index.html (the road-to-launch page) from journey.json and page.template.html.

    python3 docs/status/build.py

journey.json is the only place the stages and tasks live. Update it at the end of each working session, when a task
starts, finishes or is added, then run this. A task is "done", "doing" or "todo"; its size is 1 (small), 2 (medium)
or 3 (large). The page works out the bar and the counts in the browser; this script prints the same headline.
"""
import json
import pathlib

here = pathlib.Path(__file__).parent
j = json.loads((here / "journey.json").read_text())

tasks = [t for s in j["stages"] for t in s["tasks"]]
for s in j["stages"]:
    assert s["name"].strip() and s["summary"].strip() and s["tasks"], f"stage {s.get('name')!r} needs a name, a summary and tasks"
for t in tasks:
    assert t["status"] in ("done", "doing", "todo"), f"{t['name']}: status"
    assert t["size"] in (1, 2, 3), f"{t['name']}: size"
    assert t["who"].strip(), f"{t['name']}: who"
    assert t["status"] != "done" or t["when"].strip(), f"{t['name']}: a finished task needs its date"
for n in j["needs"]:
    assert n["ask"].strip() and n["detail"].strip()

template = (here / "page.template.html").read_text()
assert template.count("/*JOURNEY_JSON*/") == 1
# "</" is escaped so no text in the data can close the script tag.
(here / "index.html").write_text(template.replace("/*JOURNEY_JSON*/", json.dumps(j, ensure_ascii=False).replace("</", "<\\/")))

total = sum(t["size"] for t in tasks)
done = sum(t["size"] for t in tasks if t["status"] == "done")
count = lambda s: sum(1 for t in tasks if t["status"] == s)
print(f"wrote {here / 'index.html'}: {round(done / total * 100)}% finished by size; "
      f"{count('done')} of {len(tasks)} tasks finished, {count('doing')} in progress, {count('todo')} to do")
