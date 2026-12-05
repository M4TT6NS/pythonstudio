# PythonStudio

A GitHub-ready browser Python IDE with username/password accounts, private saved projects, a Python editor, console output, package installation, and a lightweight Python-to-browser UI builder.

## Features
- Register and log in with a username and password.
- Passwords are stored as Werkzeug password hashes, never plaintext.
- Save, reopen, and delete projects per account (project deletion endpoint included; UI currently focuses on save/open).
- Run Python in the browser with Pyodide; code runs in the user's browser, not on the Flask server.
- Install compatible Python packages from the editor using `micropip`.
- Build simple browser UI previews from Python using the provided `ui` helper:
  ```python
  ui.title("My app")
  ui.text("Hello from Python")
  ui.input("Your name", "Type here")
  ui.button("Click me")
  ui.divider()
  ui.show()
  ```
- Download the current file as `.py`.

## Important library limitation
"All Python libraries" cannot literally be made available in a browser. Pyodide includes many packages and can install many pure-Python/WASM-compatible packages with `micropip`. Packages that require native operating-system extensions, arbitrary system access, or unsupported binaries will not work. For a full CPython environment with unrestricted package compatibility, you would need a separately hosted execution service and strong per-user sandboxing.

## Run locally
Requires Python 3.10+.

```bash
python -m venv .venv
# Windows:
.venv\\Scripts\\activate
# macOS/Linux:
source .venv/bin/activate
pip install -r requirements.txt
```

Set a strong secret key before running:
```bash
# macOS/Linux
export SECRET_KEY="use-a-long-random-secret"
# Windows PowerShell
$env:SECRET_KEY="use-a-long-random-secret"
```

Initialize the database and start:
```bash
python app.py
```
Open http://127.0.0.1:5000.

For production, run with a WSGI server:
```bash
pip install gunicorn
gunicorn app:app
```

## Host with GitHub

1. Create a new repository on GitHub.
2. Upload/push the contents of this folder to the repository.
3. GitHub stores your source code, but **GitHub Pages cannot run this Flask backend**. User accounts and saved projects need a server and persistent database.
4. Deploy this repository to a Python-capable host (for example, a platform that supports Flask and persistent storage). Configure the start command as `gunicorn app:app`.
5. Set `SECRET_KEY` to a long random value in the host's environment variables. Set `DATABASE_PATH` to a persistent disk path if the host provides one.
6. Ensure the host provides persistent storage and HTTPS. Without persistent storage, SQLite project data may be lost when the instance restarts or redeploys.

Do not commit `.env`, database files, passwords, or secret keys.

## Security and production notes
- This is a starter project, not a hardened multi-tenant production service.
- Use HTTPS in production and set a strong `SECRET_KEY`.
- Configure secure cookie settings and CSRF protection before exposing account forms publicly.
- Add rate limiting and email-based account recovery before real public launch.
- Browser Python execution is isolated from the server's filesystem, but code should still be treated as untrusted. The preview iframe uses a sandbox.
- The UI builder is intentionally small; it creates basic HTML elements, not a complete desktop GUI toolkit such as Tkinter.
