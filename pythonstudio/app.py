import os, re, sqlite3
from functools import wraps
from flask import Flask, render_template, request, redirect, url_for, session, flash, jsonify
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "change-this-before-deploying")
DB_PATH = os.environ.get("DATABASE_PATH", "pythonstudio.db")

def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    with db() as con:
        con.execute("""CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE COLLATE NOCASE,
            password_hash TEXT NOT NULL
        )""")
        con.execute("""CREATE TABLE IF NOT EXISTS projects (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            code TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, name),
            FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        )""")

def login_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        if "user_id" not in session:
            if request.path.startswith("/api/"):
                return jsonify(error="Please log in."), 401
            return redirect(url_for("login"))
        return fn(*args, **kwargs)
    return wrapped

@app.route("/")
def home():
    return redirect(url_for("studio") if "user_id" in session else url_for("login"))

@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        password = request.form.get("password", "")
        if not re.fullmatch(r"[A-Za-z0-9_]{3,24}", username):
            flash("Username must be 3–24 characters: letters, numbers, or underscores.")
        elif len(password) < 8:
            flash("Password must be at least 8 characters.")
        else:
            try:
                with db() as con:
                    cur = con.execute("INSERT INTO users(username,password_hash) VALUES(?,?)",
                                      (username, generate_password_hash(password)))
                    session.clear()
                    session["user_id"] = cur.lastrowid
                    session["username"] = username
                return redirect(url_for("studio"))
            except sqlite3.IntegrityError:
                flash("That username is already taken.")
    return render_template("auth.html", mode="register")

@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        password = request.form.get("password", "")
        with db() as con:
            user = con.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
        if user and check_password_hash(user["password_hash"], password):
            session.clear()
            session["user_id"] = user["id"]
            session["username"] = user["username"]
            return redirect(url_for("studio"))
        flash("Incorrect username or password.")
    return render_template("auth.html", mode="login")

@app.post("/logout")
@login_required
def logout():
    session.clear()
    return redirect(url_for("login"))

@app.route("/studio")
@login_required
def studio():
    return render_template("studio.html", username=session["username"])

@app.get("/api/projects")
@login_required
def list_projects():
    with db() as con:
        rows = con.execute("SELECT id,name,updated_at FROM projects WHERE user_id=? ORDER BY updated_at DESC",
                           (session["user_id"],)).fetchall()
    return jsonify([dict(r) for r in rows])

@app.post("/api/projects")
@login_required
def save_project():
    data = request.get_json(silent=True) or {}
    name, code = str(data.get("name", "")).strip(), str(data.get("code", ""))
    if not name or len(name) > 60:
        return jsonify(error="Project name must be 1–60 characters."), 400
    if len(code) > 500_000:
        return jsonify(error="Project is too large (500 KB maximum)."), 413
    try:
        with db() as con:
            con.execute("""INSERT INTO projects(user_id,name,code,updated_at)
                VALUES(?,?,?,CURRENT_TIMESTAMP)
                ON CONFLICT(user_id,name) DO UPDATE SET code=excluded.code, updated_at=CURRENT_TIMESTAMP""",
                (session["user_id"], name, code))
            row = con.execute("SELECT id,name,updated_at FROM projects WHERE user_id=? AND name=?",
                              (session["user_id"], name)).fetchone()
        return jsonify(dict(row))
    except sqlite3.Error:
        return jsonify(error="Could not save project."), 500

@app.get("/api/projects/<int:project_id>")
@login_required
def get_project(project_id):
    with db() as con:
        row = con.execute("SELECT id,name,code,updated_at FROM projects WHERE id=? AND user_id=?",
                          (project_id, session["user_id"])).fetchone()
    if not row:
        return jsonify(error="Project not found."), 404
    return jsonify(dict(row))

@app.delete("/api/projects/<int:project_id>")
@login_required
def delete_project(project_id):
    with db() as con:
        cur = con.execute("DELETE FROM projects WHERE id=? AND user_id=?",
                          (project_id, session["user_id"]))
    return ("", 204) if cur.rowcount else (jsonify(error="Project not found."), 404)

if __name__ == "__main__":
    init_db()
    app.run(debug=os.environ.get("FLASK_DEBUG") == "1")
