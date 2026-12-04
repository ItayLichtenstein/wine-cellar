# TEMPORARY diagnostic (not merged): prints facts only, never secrets.
import os, smtplib
pw = "".join(os.environ["GMAIL_APP_PASSWORD"].split())
s = os.environ["ALERT_FROM"].strip()
print("pw len", len(pw), "ascii letters only", pw.isascii() and pw.isalpha(), "lower", pw.islower())
print("from is gmail", s.lower().endswith("@gmail.com"), "from ascii", s.isascii(), "has <", "<" in s)
for mech in ("LOGIN", "PLAIN"):
    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=30) as smtp:
            smtp.ehlo()
            print("server auth", smtp.esmtp_features.get("auth"))
            smtp.user, smtp.password = s, pw
            smtp.auth(mech, getattr(smtp, "auth_" + mech.lower()))
            print(mech, "ok")
    except Exception as e:
        print(mech, "failed", type(e).__name__, getattr(e, "smtp_code", ""), str(getattr(e, "smtp_error", b""))[:120])
