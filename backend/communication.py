"""
communication.py - Communication analyzer API routes with language variant support.
"""
import json
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import db, SessionRecord
from ai_service import generate_communication_questions, analyze_response
from speech_service import transcribe_audio

communication_bp = Blueprint("communication", __name__, url_prefix="/api/communication")

VALID_LANGUAGE_VARIANTS = ["american", "british", "indian", "australian", "canadian"]


@communication_bp.route("/generate-questions", methods=["POST"])
@jwt_required()
def generate_questions():
    """Generate communication assessment questions in the selected language variant."""
    data = request.get_json() or {}
    language = data.get("language_variant", "american").strip().lower()

    if language not in VALID_LANGUAGE_VARIANTS:
        language = "american"

    questions = generate_communication_questions(language)
    return jsonify({"questions": questions}), 200


@communication_bp.route("/transcribe", methods=["POST"])
@jwt_required()
def transcribe():
    """Transcribe uploaded audio using Deepgram."""
    if "audio" not in request.files:
        return jsonify({"error": "No audio file provided."}), 400

    audio_file = request.files["audio"]
    audio_bytes = audio_file.read()

    if len(audio_bytes) == 0:
        return jsonify({"error": "Audio file is empty.", "transcript": "", "words": []}), 200

    result = transcribe_audio(audio_bytes, mimetype=audio_file.content_type or "audio/webm")
    return jsonify(result), 200


@communication_bp.route("/analyze", methods=["POST"])
@jwt_required()
def analyze():
    """
    Analyze communication performance with STRICT scoring.
    Expects JSON with transcript and analysis_data.
    """
    user_id = get_jwt_identity()
    data = request.get_json() or {}

    transcript = data.get("transcript", "")
    transcript_data = data.get("transcript_data", [])
    analysis_data = data.get("analysis_data", {})
    duration = data.get("duration_seconds", 0)
    language = data.get("language_variant", "american")

    # Get AI analysis with strict scoring
    result = analyze_response(transcript, transcript_data, analysis_data, "communication", language)

    # Save session to database
    session_record = SessionRecord(
        user_id=int(user_id),
        session_type="communication",
        overall_score=result.get("overall_score", 0),
        confidence_score=result.get("confidence_score", 0),
        communication_score=result.get("communication_score", 0),
        body_language_score=result.get("body_language_score", 0),
        eye_contact_score=result.get("eye_contact_score", 0),
        strengths=json.dumps(result.get("strengths", [])),
        weaknesses=json.dumps(result.get("weaknesses", [])),
        tips=json.dumps(result.get("tips", [])),
        transcript=transcript,
        detailed_feedback=json.dumps(result.get("question_evaluations", [])),
        duration_seconds=duration,
    )
    db.session.add(session_record)
    db.session.commit()

    result["session_id"] = session_record.id
    return jsonify(result), 200


@communication_bp.route("/sessions", methods=["GET"])
@jwt_required()
def get_sessions():
    """Return all communication sessions for the current user."""
    user_id = get_jwt_identity()
    sessions = (
        SessionRecord.query
        .filter_by(user_id=int(user_id), session_type="communication")
        .order_by(SessionRecord.created_at.desc())
        .all()
    )
    return jsonify({"sessions": [s.to_dict() for s in sessions]}), 200
