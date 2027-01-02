"""Placify Full-Stack Real-Time EdTech Platform — Main Flask Application."""
from pathlib import Path

from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS

from config import Config
from db import close_request_conn, init_db
from routes.admin_routes import admin_bp
from routes.auth_routes import auth_bp
from routes.chat_routes import chat_bp
from routes.extras_routes import extras_bp
from routes.hr_routes import hr_bp
from routes.public_routes import public_bp
from routes.student_routes import student_bp
from routes.trainer_routes import trainer_bp
from seed import seed_if_empty


def create_app() -> Flask:
    static_dir = Path(__file__).resolve().parent / "static"
    app = Flask(__name__, static_folder=str(static_dir), static_url_path="")
    app.config["MAX_CONTENT_LENGTH"] = Config.MAX_CONTENT_LENGTH
    app.config["SECRET_KEY"] = Config.SECRET_KEY

    origins = Config.CORS_ORIGINS if Config.CORS_ORIGINS == "*" else [o.strip() for o in Config.CORS_ORIGINS.split(",")]
    CORS(app, resources={r"/api/*": {"origins": origins}})

    Path(Config.UPLOAD_FOLDER).mkdir(parents=True, exist_ok=True)
    init_db()
    seed_if_empty()

    app.register_blueprint(public_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(chat_bp)
    app.register_blueprint(extras_bp)
    app.register_blueprint(student_bp)
    app.register_blueprint(trainer_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(hr_bp)

    app.teardown_appcontext(close_request_conn)

    @app.after_request
    def security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response

    @app.errorhandler(413)
    def file_too_large(_e):
        return jsonify({"error": "File is too large. Maximum allowed upload size is 25 MB."}), 413

    @app.errorhandler(404)
    def not_found(err):
        from flask import request
        if request.path.startswith("/api/"):
            return jsonify({"error": "API endpoint not found."}), 404
        return send_from_directory(str(static_dir), "index.html")

    @app.errorhandler(500)
    def server_error(_e):
        return jsonify({"error": "Unexpected server error. Please try again."}), 500

    @app.get("/")
    def index():
        return send_from_directory(str(static_dir), "index.html")

    return app


app = create_app()

if __name__ == "__main__":
    print(f"Placify Institute running at http://127.0.0.1:{Config.PORT}  (DB: {Config.DB_BACKEND})")
    app.run(host=Config.HOST, port=Config.PORT, debug=Config.DEBUG, threaded=True)
