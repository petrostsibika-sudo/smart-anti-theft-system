import smtplib
from email.mime.text import MIMEText

# ኢሜይል መላኪያ መረጃዎች (የራስዎን Gmail እና App Password ያስገቡ)
SENDER_EMAIL = "your_email@gmail.com"
SENDER_PASSWORD = "your_app_password"  # Gmail App Password
RECEIVER_EMAIL = "admin_email@gmail.com"

def send_email_alert(subject: str, body: str):
    try:
        msg = MIMEText(body)
        msg['Subject'] = subject
        msg['From'] = SENDER_EMAIL
        msg['To'] = RECEIVER_EMAIL

        with smtplib.SMTP_SSL('smtp.gmail.com', 465) as server:
            server.login(SENDER_EMAIL, SENDER_PASSWORD)
            server.sendmail(SENDER_EMAIL, RECEIVER_EMAIL, msg.as_string())
        print(f"[SUCCESS] Email alert sent: {subject}")
    except Exception as e:
        print(f"[ERROR] Failed to send email: {e}")

def send_sms_alert(message: str):
    # እንደ Twilio ወይም AfroMessage ያሉ የ ኤስኤምኤስ APIዎችን እዚህ ማገናኘት ይቻላል
    print(f"[SMS ALERT SENT]: {message}")