import os
import cv2
import numpy as np
import face_recognition
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from datetime import datetime
from dotenv import load_dotenv

load_dotenv()

KNOWN_DIR = "known_faces"
os.makedirs(KNOWN_DIR, exist_ok=True)

# --- Email config ---
GMAIL_USER     = os.getenv("GMAIL_USER")
GMAIL_PASSWORD = os.getenv("GMAIL_PASSWORD")
ADMIN_EMAIL    = os.getenv("ADMIN_EMAIL", GMAIL_USER)

# --- In-memory caches ---
known_encodings = []
known_names     = []

# --- Logs ---
attendance_log = []
alerts_log     = []

# --- Debounce for emails (30 seconds per person/status) ---
_last_alert_time = {}
ALERT_COOLDOWN_SECONDS = 30


def load_known_faces():
    global known_encodings, known_names
    known_encodings, known_names = [], []

    if not os.path.isdir(KNOWN_DIR):
        return

    for fname in os.listdir(KNOWN_DIR):
        path = os.path.join(KNOWN_DIR, fname)
        if not os.path.isfile(path):
            continue
        try:
            img  = face_recognition.load_image_file(path)
            encs = face_recognition.face_encodings(img)
            if encs:
                known_encodings.append(encs[0])
                known_names.append(os.path.splitext(fname)[0])
        except Exception as e:
            print(f"⚠️ Could not load {fname}: {e}")


def identify_face(encoding, tolerance=0.50): 
    if not known_encodings:
        return None, 1.0
    distances = face_recognition.face_distance(known_encodings, encoding)
    best_idx  = int(np.argmin(distances))
    best_dist = float(distances[best_idx])
    if best_dist < tolerance:
        return known_names[best_idx], best_dist
    return None, best_dist


def register_face(name: str, image_bytes: bytes):
    if not name or not name.strip():
        return {"ok": False, "status": "ERROR", "message": "Name is required."}

    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return {"ok": False, "status": "ERROR", "message": "Invalid image."}

    rgb  = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    encs = face_recognition.face_encodings(rgb)
    if not encs:
        return {"ok": False, "status": "NO_FACE", "message": "No face detected."}

    safe_name = "".join(c for c in name if c.isalnum() or c in ("-", "_")).strip()
    if not safe_name:
        return {"ok": False, "status": "ERROR", "message": "Invalid characters in name."}

    path = os.path.join(KNOWN_DIR, f"{safe_name}.jpg")
    cv2.imwrite(path, img)
    load_known_faces()
    return {"ok": True, "status": "REGISTERED", "message": f"✅ '{safe_name}' registered.", "name": safe_name}


def add_attendance(name: str):
    entry = {"name": name, "time": datetime.now().strftime("%Y-%m-%d %H:%M:%S")}
    attendance_log.append(entry)
    if len(attendance_log) > 500: attendance_log.pop(0)


def add_alert(status: str, message: str):
    entry = {"status": status, "message": message, "time": datetime.now().strftime("%Y-%m-%d %H:%M:%S")}
    alerts_log.append(entry)
    if len(alerts_log) > 500: alerts_log.pop(0)


# ============================================================
#  GMAIL SENDER (UPDATED WITH PORT 465 SSL)
# ============================================================
def send_gmail_alert(subject: str, body: str):
    if not GMAIL_USER or not GMAIL_PASSWORD:
        print("⚠️ Gmail not configured. Check .env file.")
        return False
    
    try:
        msg = MIMEMultipart()
        msg["From"]    = GMAIL_USER
        msg["To"]      = ADMIN_EMAIL
        msg["Subject"] = subject
        msg.attach(MIMEText(body, "plain"))

        # ✅ CHANGED: Use SMTP_SSL and Port 465 instead of 587
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=10) as server:
            server.login(GMAIL_USER, GMAIL_PASSWORD)
            server.send_message(msg)
        
        print(f"📧 Email sent successfully → {ADMIN_EMAIL}")
        return True
    except Exception as e:
        print(f"❌ Gmail send failed: {e}")
        return False


def _can_send_alert(identifier: str, status: str) -> bool:
    now = datetime.now().timestamp()
    key = f"{identifier}_{status}"
    last = _last_alert_time.get(key, 0)
    
    if now - last < ALERT_COOLDOWN_SECONDS:
        return False
    _last_alert_time[key] = now
    return True


# ============================================================
#  DETECT LOGIC (Properly Separated)
# ============================================================
def process_frame(image_bytes: bytes):
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)

    if img is None:
        return {"success": False, "message": "❌ Invalid image.", "faces": [], "counts": {"known": 0, "unknown": 0, "thief": 0}}

    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    face_locations = face_recognition.face_locations(rgb)
    face_encodings_list = face_recognition.face_encodings(rgb, face_locations)

    if not face_locations:
        return {"success": True, "message": "ℹ️ No face detected.", "faces": [], "counts": {"known": 0, "unknown": 0, "thief": 0}}

    results = []
    counts  = {"known": 0, "unknown": 0, "thief": 0}
    now     = datetime.now()

    for (top, right, bottom, left), enc in zip(face_locations, face_encodings_list):
        
        name, distance = identify_face(enc)
        
        box_h = bottom - top
        frame_h = img.shape[0]
        
        # 2. THE THIEF LOGIC (Hand or Cloth covering face)
        is_covered = distance > 0.55
        
        if is_covered:
            counts["thief"] += 1
            display_name = name if name else "Unknown"
            
            results.append({
                "name":     display_name,
                "status":   "THIEF",
                "message":  f"🚨 THIEF ALERT: Face covered by hand/cloth!",
                "box":      [int(top), int(right), int(bottom), int(left)],
                "confidence": round(1.0 - distance, 2),
            })
            add_alert("THIEF", f"🚨 {display_name} was caught covering their face!")
            
            if _can_send_alert(display_name, "THIEF"):
                send_gmail_alert(
                    subject="🚨 URGENT THIEF ALERT — Face Covered!",
                    body=(
                        f"⚠️ WARNING: The live camera detected a person hiding their face!\n\n"
                        f"Person Identified: {display_name}\n"
                        f"Action: Covering face with hand/cloth\n"
                        f"Time: {now.strftime('%Y-%m-%d %H:%M:%S')}\n"
                    ),
                )
            continue

        # 3. THE UNKNOWN LOGIC (Clear face, not in database)
        if name is None:
            counts["unknown"] += 1
            results.append({
                "name":     "unknown",
                "status":   "UNKNOWN",
                "message":  "❓ Unknown person detected.",
                "box":      [int(top), int(right), int(bottom), int(left)],
                "confidence": round(1.0 - distance, 2),
            })
            add_alert("UNKNOWN", "Unknown person detected.")
            
            if _can_send_alert("unknown_person", "UNKNOWN"):
                send_gmail_alert(
                    subject="❓ UNKNOWN PERSON DETECTED",
                    body=(
                        f"An unrecognized person is at the camera.\n\n"
                        f"Time: {now.strftime('%Y-%m-%d %H:%M:%S')}\n"
                    ),
                )
            continue

        # 4. THE KNOWN LOGIC (Clear face, in database)
        counts["known"] += 1
        results.append({
            "name":     name,
            "status":   "KNOWN",
            "message":  f"✅ {name} — attendance recorded.",
            "box":      [int(top), int(right), int(bottom), int(left)],
            "confidence": round(1.0 - distance, 2),
        })
        add_attendance(name)
        
        if _can_send_alert(name, "KNOWN"):
            send_gmail_alert(
                subject=f"✅ ATTENDANCE: {name}",
                body=(
                    f"Attendance successfully recorded.\n\n"
                    f"Person: {name}\n"
                    f"Time: {now.strftime('%Y-%m-%d %H:%M:%S')}\n"
                ),
            )

    # --- Summary ---
    if counts["thief"] > 0:
        summary = f"🚨 {counts['thief']} THIEF detected (Face covered)!"
    elif counts["unknown"] > 0:
        summary = f"❓ {counts['unknown']} unknown person detected."
    else:
        summary = f"✅ {counts['known']} known face(s) recognized."

    return {
        "success": True,
        "message": summary,
        "faces":   results,
        "counts":  counts,
        "timestamp": now.strftime("%Y-%m-%d %H:%M:%S"),
    }


# ============================================================
#  TEST BLOCK
# ============================================================
if __name__ == "__main__":
    print("Testing Gmail connection...")
    send_gmail_alert("Test Alert", "This is a test message.")