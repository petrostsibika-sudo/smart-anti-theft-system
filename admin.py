from fastapi import APIRouter, HTTPException, UploadFile, File, Form
import sqlite3
import os
import shutil

router = APIRouter()
KNOWN_FACES_DIR = "known_faces"

class AdminAuth(BaseModel):
    username: str
    password: str

from pydantic import BaseModel

class AdminAuthModel(BaseModel):
    username: str
    password: str

def register_admin(username: str, password: str) -> bool:
    try:
        conn = sqlite3.connect("system_logs.db")
        cursor = conn.cursor()
        cursor.execute("INSERT INTO admins (username, password) VALUES (?, ?)", (username, password))
        conn.commit()
        conn.close()
        return True
    except sqlite3.IntegrityError:
        return False

def verify_admin(username: str, password: str) -> bool:
    conn = sqlite3.connect("system_logs.db")
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM admins WHERE username = ? AND password = ?", (username, password))
    admin = cursor.fetchone()
    conn.close()
    return admin is not None

def add_registered_person(name: str) -> bool:
    try:
        conn = sqlite3.connect("system_logs.db")
        cursor = conn.cursor()
        cursor.execute("INSERT INTO registered_persons (name) VALUES (?)", (name,))
        conn.commit()
        conn.close()
        return True
    except sqlite3.IntegrityError:
        return False

@router.post("/signup")
def signup(admin: AdminAuthModel):
    success = register_admin(admin.username, admin.password)
    if not success:
        raise HTTPException(status_code=400, detail="ይህ የዩዘር ስም አስቀድሞ ተይዟል!")
    return {"message": "አካውንትዎ በተሳካ ሁኔታ ተመዝግቧል!"}

@router.post("/login")
def login(admin: AdminAuthModel):
    is_valid = verify_admin(admin.username, admin.password)
    if not is_valid:
        raise HTTPException(status_code=401, detail="የተሳሳተ ዩዘር ስም ወይም የሚስጥር ቁጥር!")
    return {"message": "እንኳን ደህና መጡ አድሚን!", "status": "success"}

@router.post("/register-person")
async def register_person(
    name: str = Form(...),
    file: UploadFile = File(...)
):
    success = add_registered_person(name)
    if not success:
        raise HTTPException(status_code=400, detail="ይህ ስም አስቀድሞ ተመዝግቧል!")

    try:
        file_extension = os.path.splitext(file.filename)[1] or ".jpg"
        file_path = os.path.join(KNOWN_FACES_DIR, f"{name}{file_extension}")

        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        return {"message": f"አዲሱ አባል {name} ከፎቶው ጋር በትክክል ተመዝግቧል!"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"ፎቶውን ማስቀመጥ አልተቻለም: {str(e)}")