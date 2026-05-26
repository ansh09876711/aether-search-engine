import sqlite3
import hashlib
import os

DB_PATH = "users.db"

def init_db():
    """Initialize SQLite database and create users table if not exists."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.commit()
    conn.close()

def hash_password(password, username):
    """Hash password with a per-user salt."""
    salt = f"antigravity_rag_salt_{username.lower()}"
    return hashlib.sha256((password + salt).encode('utf-8')).hexdigest()

def register(username, password, firebase_url=None):
    """Register a new user. Returns (success: bool, message: str)."""
    if not username or not password:
        return False, "Username and password cannot be empty."

    if len(username) < 3:
        return False, "Username must be at least 3 characters."

    if len(password) < 6:
        return False, "Password must be at least 6 characters."

    hashed = hash_password(password, username)

    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()

        # Check if username already exists
        cursor.execute("SELECT id FROM users WHERE username = ?", (username.strip(),))
        if cursor.fetchone():
            conn.close()
            return False, "Username already exists. Please choose another."

        cursor.execute(
            "INSERT INTO users (username, password) VALUES (?, ?)",
            (username.strip(), hashed)
        )
        conn.commit()
        conn.close()
        return True, "Account created successfully!"
    except Exception as e:
        return False, f"Registration failed: {str(e)}"

def login(username, password, firebase_url=None):
    """Authenticate user. Returns user dict on success, None on failure."""
    if not username or not password:
        return None

    hashed = hash_password(password, username)

    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, username FROM users WHERE username = ? AND password = ?",
            (username.strip(), hashed)
        )
        row = cursor.fetchone()
        conn.close()

        if row:
            return {"id": row[0], "username": row[1]}
    except Exception:
        pass

    return None
