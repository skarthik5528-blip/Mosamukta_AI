"""
Mosamukta AI (LoanShield 2.0) — Single-File Launcher
Click the Run button on this file (or run `python app.py`) to start
both the backend API server and the Vite web app, then open the browser.
"""

import os
import shutil
import subprocess
import sys
import threading
import time
import webbrowser

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_URL = "http://localhost:5173/"


def find_npm() -> str:
    npm_cmd = shutil.which("npm.cmd") or shutil.which("npm")
    if not npm_cmd:
        print("Error: npm was not found in PATH. Please install Node.js.")
        sys.exit(1)
    return npm_cmd


def open_browser_when_ready() -> None:
    time.sleep(2.5)
    print(f"Opening {FRONTEND_URL} in your browser...")
    webbrowser.open(FRONTEND_URL)


def main() -> None:
    npm_cmd = find_npm()
    print("Starting Mosamukta AI (LoanShield 2.0)...")

    # Start optional Groq backend API server (port 8787)
    backend_proc = subprocess.Popen(
        [npm_cmd, "run", "server"],
        cwd=ROOT_DIR,
    )

    # Start Vite frontend dev server (port 5173)
    frontend_proc = subprocess.Popen(
        [npm_cmd, "run", "dev", "--", "--host", "localhost", "--port", "5173"],
        cwd=ROOT_DIR,
    )

    threading.Thread(target=open_browser_when_ready, daemon=True).start()

    try:
        frontend_proc.wait()
    except KeyboardInterrupt:
        print("\nShutting down Mosamukta AI...")
    finally:
        for proc in (frontend_proc, backend_proc):
            if proc.poll() is None:
                proc.terminate()


if __name__ == "__main__":
    main()
