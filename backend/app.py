"""
app.py - Main Flask application entry point.
Initializes app, database, JWT, CORS, and registers all blueprints.
Serves the frontend as static files.
"""
import os
from flask import Flask, send_from_directory, jsonify
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from config import Config
from models import db

# ── JWT token blocklist (in-memory for simplicity) ──────────────
jwt_blocklist = set()


def create_app():
    """Create and configure the Flask application."""
    app = Flask(__name__, static_folder=None)  # We serve static files manually
    app.config.from_object(Config)

    # ── Initialize extensions ───────────────────────────────────
    db.init_app(app)
    CORS(app, resources={r"/api/*": {"origins": "*"}})
    jwt = JWTManager(app)

    # ── JWT blocklist check (for logout) ────────────────────────
    @jwt.token_in_blocklist_loader
    def check_if_token_revoked(jwt_header, jwt_payload):
        jti = jwt_payload["jti"]
        return jti in jwt_blocklist

    @jwt.revoked_token_loader
    def revoked_token_callback(jwt_header, jwt_payload):
        return jsonify({"error": "Token has been revoked. Please log in again."}), 401

    @jwt.expired_token_loader
    def expired_token_callback(jwt_header, jwt_payload):
        return jsonify({"error": "Token has expired. Please log in again."}), 401

    @jwt.invalid_token_loader
    def invalid_token_callback(error):
        return jsonify({"error": "Invalid token."}), 401

    @jwt.unauthorized_loader
    def missing_token_callback(error):
        return jsonify({"error": "Authorization required."}), 401

    # ── Register blueprints ─────────────────────────────────────
    from auth import auth_bp
    from interview import interview_bp
    from communication import communication_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(interview_bp)
    app.register_blueprint(communication_bp)

    # ── Serve frontend static files ─────────────────────────────
    frontend_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "frontend")
    frontend_dir = os.path.abspath(frontend_dir)

    @app.route("/")
    def serve_index():
        return send_from_directory(frontend_dir, "index.html")

    @app.route("/<path:filename>")
    def serve_static(filename):
        """Serve any frontend file (HTML, CSS, JS, assets)."""
        file_path = os.path.join(frontend_dir, filename)
        if os.path.isfile(file_path):
            return send_from_directory(frontend_dir, filename)
        # Fallback to index.html for SPA-like routing
        return send_from_directory(frontend_dir, "index.html")

    # ── API health check ────────────────────────────────────────
    @app.route("/api/health")
    def health():
        return jsonify({
            "status": "ok",
            "openai_configured": bool(Config.OPENAI_API_KEY),
            "deepgram_configured": bool(Config.DEEPGRAM_API_KEY),
        })

    # ── History endpoint (all sessions) ─────────────────────────
    from flask_jwt_extended import jwt_required, get_jwt_identity
    from models import SessionRecord

    @app.route("/api/history", methods=["GET"])
    @jwt_required()
    def get_history():
        user_id = get_jwt_identity()
        sessions = (
            SessionRecord.query
            .filter_by(user_id=int(user_id))
            .order_by(SessionRecord.created_at.desc())
            .all()
        )
        return jsonify({"sessions": [s.to_dict() for s in sessions]})

    @app.route("/api/history/<int:session_id>", methods=["GET"])
    @jwt_required()
    def get_session_detail(session_id):
        user_id = get_jwt_identity()
        session = SessionRecord.query.filter_by(
            id=session_id, user_id=int(user_id)
        ).first()
        if not session:
            return jsonify({"error": "Session not found."}), 404
        return jsonify({"session": session.to_dict()})

    # ── Create database tables ──────────────────────────────────
    with app.app_context():
        db.create_all()
        print("[App] Database tables created successfully.")

    return app


# ── Run the app ─────────────────────────────────────────────────
if __name__ == "__main__":
    app = create_app()
    print("\n" + "=" * 60)
    print("  Smart Powered Interview & Communication Analyzer")
    print("  Server running at: http://localhost:5000")
    print("=" * 60 + "\n")
    app.run(host="0.0.0.0", port=5000, debug=True)
