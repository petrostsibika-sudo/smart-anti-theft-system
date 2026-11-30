import sys
import os

# ---------------------------------------------------------
# FIX: Tell Python to look in the current folder for local files
# ---------------------------------------------------------
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Import your local file (Make sure the file is named exactly face_engine.py)
# Error: Import "utils" could not be resolved
import ai_engine
# Initialize the FastAPI instance (we name it 'app' here)
app = FastAPI(title="Smart Anti-Theft & Attendance API")

# Allow React frontend to communicate with FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allows all origins (good for local dev)
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Default admin credentials
_users = {"admin": "admin123"}


@app.on_event("startup")
def _startup():
    # Load faces from the known_faces folder on startup
    ai_engine.load_known_faces()


# ============================================================
#  AUTH ENDPOINTS
# ============================================================
class AuthPayload(BaseModel):
    username: str
    password: str


@app.post("/api/login")
def login(p: AuthPayload):
    if not p.username or not p.password:
        return {"success": False, "status": "ERROR", "message": "Username and password required."}
    
    if _users.get(p.username) == p.password:
        return {
            "success": True,
            "status": "AUTHENTICATED",
            "message": f"✅ Welcome back, {p.username}!",
            "username": p.username,
        }
    return {"success": False, "status": "INVALID_CREDENTIALS", "message": "❌ Invalid username or password."}


@app.post("/api/signup")
def signup(p: AuthPayload):
    if not p.username or not p.password:
        return {"success": False, "status": "ERROR", "message": "Username and password required."}
    
    if p.username in _users:
        return {"success": False, "status": "USER_EXISTS", "message": "❌ Username already exists."}
    
    _users[p.username] = p.password
    return {"success": True, "status": "CREATED", "message": f"✅ Account created for '{p.username}'."}


# ============================================================
#  DASHBOARD ENDPOINT
# ============================================================
@app.get("/api/dashboard")
def dashboard():
    return {
        "success": True,
        "message": "Dashboard data loaded.",
        "attendance": ai_engine.attendance_log[-50:],
        "alerts": ai_engine.alerts_log[-50:],
        "total_registered": len(ai_engine.known_names),
    }


# ============================================================
#  LIVE CAMERA DETECT ENDPOINT
# ============================================================
@app.post("/api/detect")
async def detect(file: UploadFile = File(...)):
    if file is None:
        return {"success": False, "status": "ERROR", "message": "No image provided.", "faces": [], "counts": {}}

    try:
        content = await file.read()
    except Exception as e:
        return {"success": False, "status": "ERROR", "message": f"File read error: {e}", "faces": [], "counts": {}}

    if not content:
        return {"success": False, "status": "ERROR", "message": "Empty file uploaded.", "faces": [], "counts": {}}

    # Send to AI Engine
    result = ai_engine.process_frame(content)
    return result


# ============================================================
#  REGISTER NEW FACE ENDPOINT
# ============================================================
@app.post("/api/register")
async def register(name: str = Form(...), file: UploadFile = File(...)):
    if not name or not name.strip():
        return {"success": False, "status": "ERROR", "message": "Name is required."}

    try:
        content = await file.read()
    except Exception as e:
        return {"success": False, "status": "ERROR", "message": f"Image read error: {e}"}

    if not content:
        return {"success": False, "status": "ERROR", "message": "Empty file uploaded."}

    result = ai_engine.register_face(name, content)

    return {
        "success": result.get("ok", False),
        "status": result.get("status", "UNKNOWN"),
        "message": result.get("message", ""),
        "name": result.get("name", name),
    }


# ============================================================
#  ADMIN MANUAL SCAN ENDPOINT
# ============================================================
@app.post("/api/scan")
async def scan(file: UploadFile = File(...)):
    try:
        content = await file.read()
    except Exception as e:
        return {"success": False, "status": "ERROR", "message": f"File read error: {e}"}

    result = ai_engine.process_frame(content)
    faces = result.get("faces", [])

    if not faces:
        return {"success": True, "status": "NO_FACE", "message": "ℹ️ No face detected.", "counts": result.get("counts", {})}

    top = faces[0]
    return {
        "success": True,
        "status": top["status"],
        "message": top["message"],
        "faces": faces,
        "counts": result.get("counts", {}),
    }