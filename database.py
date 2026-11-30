import sqlite3

def init_db():
    conn = sqlite3.connect("system_logs.db")
    cursor = conn.cursor()
    
    # 1. Attendance Table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT,
            time TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # 2. Alerts Table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS alerts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            status TEXT,
            message TEXT,
            time TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # 3. Admins Table (ለ Login እና Sign Up)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS admins (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT
        )
    ''')

    # 4. Registered Persons Table (ለተመዘገቡ አባላት)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS registered_persons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE
        )
    ''')
    
    # ነባር ናሙና ስሞችን መጫን
    default_faces = ["Abebe", "Kebede", "Tigist"]
    for name in default_faces:
        try:
            cursor.execute("INSERT INTO registered_persons (name) VALUES (?)", (name,))
        except sqlite3.IntegrityError:
            pass

    conn.commit()
    conn.close()

# ----------------- ADMIN AUTH FUNCTIONS (የጠፋው ክፍል) -----------------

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

# ----------------- LOGGING & DASHBOARD FUNCTIONS -----------------

def log_attendance(name: str):
    conn = sqlite3.connect("system_logs.db")
    cursor = conn.cursor()
    cursor.execute("INSERT INTO attendance (name) VALUES (?)", (name,))
    conn.commit()
    conn.close()

def log_alert(status: str, message: str):
    conn = sqlite3.connect("system_logs.db")
    cursor = conn.cursor()
    cursor.execute("INSERT INTO alerts (status, message) VALUES (?, ?)", (status, message))
    conn.commit()
    conn.close()

def get_dashboard_data():
    conn = sqlite3.connect("system_logs.db")
    cursor = conn.cursor()
    
    cursor.execute("SELECT name, time FROM attendance ORDER BY id DESC LIMIT 10")
    attendance = [{"name": row[0], "time": row[1]} for row in cursor.fetchall()]
    
    cursor.execute("SELECT status, message, time FROM alerts ORDER BY id DESC LIMIT 10")
    alerts = [{"status": row[0], "message": row[1], "time": row[2]} for row in cursor.fetchall()]
    
    conn.close()
    return {"attendance": attendance, "alerts": alerts}

# ----------------- REGISTERED PERSONS FUNCTIONS -----------------

def get_registered_faces() -> list:
    conn = sqlite3.connect("system_logs.db")
    cursor = conn.cursor()
    cursor.execute("SELECT name FROM registered_persons")
    faces = [row[0] for row in cursor.fetchall()]
    conn.close()
    return faces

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