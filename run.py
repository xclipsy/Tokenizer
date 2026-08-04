import sys
import os
import webbrowser
from threading import Timer

def open_browser():
    webbrowser.open_new("http://127.0.0.1:5000/")

if __name__ == "__main__":
    print("=" * 60)
    print("  TokenizerLab - AI Multilingual Token Optimization Suite")
    print("  Server running at: http://127.0.0.1:5000")
    print("=" * 60)
    
    # Automatically open browser after 1.5 seconds
    Timer(1.5, open_browser).daemon = True
    Timer(1.5, open_browser).start()

    from app import app
    try:
        app.run(host="127.0.0.1", port=5000, debug=False)
    except KeyboardInterrupt:
        print("\n\n  Server stopped successfully.")
        sys.exit(0)
