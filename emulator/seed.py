#!/usr/bin/env python3
"""Seed the local Firebase emulators with old-format data (general/work only).

Run after `npm run emulators` is up:  python3 emulator/seed.py
Prints the expected all-time numbers so the UI can be checked against them.
"""
import json
import urllib.request
from datetime import date, timedelta

PROJECT = "demo-mywork"
AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1"
FIRESTORE = f"http://127.0.0.1:8080/v1/projects/{PROJECT}/databases/(default)/documents"
PASSWORD = "test1234"
HISTORY_DAYS = 150


def request(method, url, body=None, headers=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    for key, value in (headers or {}).items():
        req.add_header(key, value)
    with urllib.request.urlopen(req) as res:
        return json.loads(res.read() or b"{}")


def sign_up(email):
    res = request("POST", f"{AUTH}/accounts:signUp?key=fake-api-key",
                  {"email": email, "password": PASSWORD, "returnSecureToken": True})
    return res["localId"]


def put_doc(path, fields):
    request("PATCH", f"{FIRESTORE}/{path}", {"fields": fields},
            {"Authorization": "Bearer owner"})


def put_user(uid, name, the_uid=""):
    put_doc(f"users/{uid}", {
        "name": {"stringValue": name},
        "uid": {"stringValue": uid},
        "theUid": {"stringValue": the_uid},
    })


def put_declare(uid, day, general, work):
    iso = day.isoformat()
    put_doc(f"DailyDeclaries/{uid}_{iso}", {
        "uid": {"stringValue": uid},
        "date": {"timestampValue": f"{iso}T00:00:00Z"},
        "general": {"doubleValue": general},
        "work": {"doubleValue": work},
    })


def main():
    tom = sign_up("tom@test.dev")
    alias = sign_up("alias@test.dev")
    other = sign_up("other@test.dev")
    put_user(tom, "Tom Test")
    put_user(alias, "Alias Of Tom", the_uid=tom)
    put_user(other, "Other User")

    today = date.today()
    total = 0.0
    declared = 0
    first = None
    for i in range(HISTORY_DAYS, 0, -1):
        if i % 5 == 3:
            continue  # never declared
        day = today - timedelta(days=i)
        general = round(((i * 7) % 30) / 10, 1)
        work = round(((i * 13) % 80) / 10, 1)
        put_declare(tom, day, general, work)
        total += general + work
        declared += 1
        first = first or day

    for i in range(1, 15):
        put_declare(other, today - timedelta(days=i), 9.0, 9.0)

    calendar_days = (today - first).days
    print(json.dumps({
        "users": {"tom@test.dev": tom, "alias@test.dev (theUid->tom)": alias,
                  "other@test.dev": other, "password": PASSWORD},
        "tom_old_format_docs": declared,
        "tom_first_date": first.isoformat(),
        "tom_all_time_total": round(total, 2),
        "tom_avg_per_declared_day": round(total / declared, 2),
        "tom_avg_per_calendar_day_approx": round(total / calendar_days, 2),
    }, indent=2))


if __name__ == "__main__":
    main()
