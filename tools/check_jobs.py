#!/usr/bin/env python3
"""Check HandHop's jobs.json before it is published.

Usage (from the repo root):  python3 tools/check_jobs.py [path/to/jobs.json]

Exits 0 and prints "OK" when every entry passes. Otherwise prints each problem
and exits 1. Publish only after this prints OK.

Rules: a list of jobs; each job has only the allowed fields; title, category,
town, when and posted are required; category and town come from the site's
lists; posted is a YYYY-MM-DD date; budget is whole dollars or null; example is
true or false; ids are unique. No text may look like an email address, a phone
number, a street address, a ZIP code, a web link or a person's title and name.
Only the town goes on the board.
"""
import datetime
import json
import re
import sys

TOWNS = ["Charlestown", "Sellersburg", "Jeffersonville", "Clarksville", "New Albany"]
CATEGORIES = ["Cleaning", "Gutters", "Yard work", "Handyman", "Hauling & Junk Removal", "Local Moving & Delivery", "Mechanics / Mobile Mechanics", "Roofing", "Concrete", "Fence Building", "Property maintenance", "Other"]
REQUIRED = ["id", "title", "category", "town", "when", "budget", "posted", "example"]
OPTIONAL = ["detail"]
MAX_LEN = {"id": 80, "title": 90, "category": 40, "town": 40, "when": 60, "detail": 400}
ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

STREET_WORDS = (
    r"street|st|avenue|ave|road|rd|drive|dr|lane|ln|court|ct|boulevard|blvd|way|place|pl|"
    r"circle|cir|parkway|pkwy|highway|hwy|terrace|ter|trail|trl|pike|square|sq|alley|"
    r"crossing|xing|plaza|ridge"
)
PRIVATE = [
    ("an email address", re.compile(r"[A-Z0-9._%+-]+\s*(?:@|\(at\)|\[at\])\s*[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}", re.I)),
    ("a phone number", re.compile(r"(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b")),
    ("a phone number", re.compile(r"\b\d{3}[\s.-]\d{4}\b")),
    ("a phone number", re.compile(r"(?:\d[\s().-]*){10,}")),
    ("a street address", re.compile(r"\b\d{1,6}[A-Z]?\s+(?:[NSEW]\.?\s+)?(?:[A-Z0-9.'-]+\s+){0,4}(?:" + STREET_WORDS + r")\b\.?", re.I)),
    ("a street address", re.compile(r"\b(?:p\.?\s*o\.?\s*box|apt\.?|apartment|suite|ste\.?|unit|lot)\s*#?\s*\d+", re.I)),
    ("a street address", re.compile(r"#\s*\d+")),
    ("a ZIP code", re.compile(r"\b\d{5}(?:-\d{4})?\b")),
    ("a web link", re.compile(r"https?://|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|co|us|info|biz)\b", re.I)),
    ("a person's name", re.compile(r"\b(?:mr|mrs|ms|miss|dr)\.?\s+[A-Z][a-z]+", re.I)),
    ("contact details", re.compile(r"\b(?:call|text|email|e-mail|contact|reach)\s+(?:me|us|her|him|them)\b", re.I)),
]


def check(data):
    problems = []
    if not isinstance(data, list):
        return ["jobs.json must be a list [ ... ] of jobs."]
    if not data:
        problems.append("jobs.json has no jobs (the site would show an empty board).")
    seen = set()
    today = datetime.date.today()
    for i, job in enumerate(data, 1):
        where = f"Job {i}"
        if not isinstance(job, dict):
            problems.append(f"{where}: must be an object {{ ... }}.")
            continue
        if isinstance(job.get("id"), str):
            where = f"Job {i} ({job['id']})"
        for key in job:
            if key not in REQUIRED and key not in OPTIONAL:
                problems.append(f"{where}: field \"{key}\" is not allowed. Allowed: {', '.join(REQUIRED + OPTIONAL)}.")
        for key in REQUIRED:
            if key not in job:
                problems.append(f"{where}: missing \"{key}\".")
        for key, limit in MAX_LEN.items():
            if key not in job:
                continue
            value = job[key]
            if not isinstance(value, str) or not value.strip():
                problems.append(f"{where}: \"{key}\" must be non-empty text.")
            elif len(value) > limit:
                problems.append(f"{where}: \"{key}\" is longer than {limit} characters.")
        jid = job.get("id")
        if isinstance(jid, str):
            if not ID_RE.match(jid):
                problems.append(f"{where}: \"id\" must be lowercase words joined by dashes, like cleaning-clarksville-20261130.")
            if jid in seen:
                problems.append(f"{where}: \"id\" is used more than once.")
            seen.add(jid)
        if "category" in job and job["category"] not in CATEGORIES:
            problems.append(f"{where}: \"category\" must be one of: {', '.join(CATEGORIES)}.")
        if "town" in job and job["town"] not in TOWNS:
            problems.append(f"{where}: \"town\" must be one of: {', '.join(TOWNS)} (town only, never an address).")
        if "budget" in job:
            b = job["budget"]
            if b is not None and (isinstance(b, bool) or not isinstance(b, int) or b <= 0 or b > 100000):
                problems.append(f"{where}: \"budget\" must be whole dollars (like 120) or null for \"Quote needed\".")
        if "example" in job and not isinstance(job["example"], bool):
            problems.append(f"{where}: \"example\" must be true or false.")
        posted = job.get("posted")
        if "posted" in job:
            if not isinstance(posted, str) or not DATE_RE.match(posted):
                problems.append(f"{where}: \"posted\" must be a date like 2026-11-30.")
            else:
                try:
                    d = datetime.date.fromisoformat(posted)
                    if d > today + datetime.timedelta(days=1):
                        problems.append(f"{where}: \"posted\" is in the future.")
                except ValueError:
                    problems.append(f"{where}: \"posted\" is not a real date.")
        for key in ("title", "when", "detail"):
            value = job.get(key)
            if not isinstance(value, str):
                continue
            for label, pattern in PRIVATE:
                m = pattern.search(value)
                if m:
                    problems.append(f"{where}: \"{key}\" looks like it contains {label} (\"{m.group(0).strip()}\"). Only the town may identify the job.")
                    break
    return problems


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else "jobs.json"
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except FileNotFoundError:
        print(f"FAIL: {path} not found.")
        return 1
    except json.JSONDecodeError as e:
        print(f"FAIL: {path} is not valid JSON (line {e.lineno}, column {e.colno}: {e.msg}). Check for a missing comma or quote.")
        return 1
    problems = check(data)
    if problems:
        print(f"FAIL: {len(problems)} problem(s) in {path}:")
        for p in problems:
            print(" - " + p)
        return 1
    real = sum(1 for j in data if not j.get("example"))
    print(f"OK: {len(data)} job(s), {real} real, {len(data) - real} example(s). Safe to publish.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
