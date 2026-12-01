import sqlite3
import os

db_path = os.path.join("backend", "app.db")
if os.path.exists(db_path):
    conn = sqlite3.connect(db_path)
    try:
        conn.execute("ALTER TABLE sessions ADD COLUMN detailed_feedback TEXT DEFAULT '[]'")
        conn.commit()
        print("Migration successful.")
    except Exception as e:
        print("Migration ignored/failed:", e)
    finally:
        conn.close()
else:
    print("Database does not exist, no migration needed.")
