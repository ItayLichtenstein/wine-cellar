"""Alert job, mail step (.github/workflows/alerts.yml).

Sends each due alert from the app's Gmail account (SMTP with an app
password) to the owner's addresses, and writes the keys that were sent, so
the next step can remember them. Addresses and password come only from
secrets. The repo is public: the log shows counts and error types only.

    python3 scripts/send-alerts.py due.json sent.json
"""
import json
import os
import smtplib
import sys
from email.message import EmailMessage

due_file, sent_file = sys.argv[1], sys.argv[2]
due = json.load(open(due_file, encoding="utf-8"))
sender = os.environ["ALERT_FROM"].strip()
# Google shows an app password in groups of four ("abcd efgh ..."); a copy
# often keeps the spaces or a trailing newline. Gmail wants the 16 letters.
password = "".join(os.environ["GMAIL_APP_PASSWORD"].split())
to = [a.strip() for a in os.environ["ALERT_EMAILS"].split(",") if a.strip()]
sent = []
if due:
    with smtplib.SMTP("smtp.gmail.com", 587, timeout=30) as smtp:
        smtp.starttls()
        try:
            smtp.login(sender, password)
        except (smtplib.SMTPAuthenticationError, smtplib.SMTPServerDisconnected) as e:
            # smtplib tries the next method after a refusal, and Gmail then
            # hangs up, so a wrong password can surface as a disconnect.
            print(f"Gmail refused the login ({type(e).__name__}): make a new app "
                  "password for the ALERT_FROM account and update GMAIL_APP_PASSWORD")
            sys.exit(1)
        for alert in due:
            msg = EmailMessage()
            msg["From"] = sender
            msg["To"] = ", ".join(to)
            msg["Subject"] = alert["subject"]
            msg.set_content(alert["body"])
            try:
                smtp.send_message(msg)
                sent.append(alert["key"])
            except smtplib.SMTPException as e:
                print(f"one alert failed: {type(e).__name__}")
json.dump(sent, open(sent_file, "w", encoding="utf-8"))
print(f"{len(sent)} of {len(due)} alert(s) sent")
if len(sent) < len(due):
    sys.exit(1)
