"""
interview.py - Interview analyzer API routes with language variant support.
"""
import json
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import db, SessionRecord
from ai_service import generate_interview_questions, analyze_response
from speech_service import transcribe_audio

interview_bp = Blueprint("interview", __name__, url_prefix="/api/interview")

VALID_LANGUAGE_VARIANTS = ["american", "british", "indian", "australian", "canadian"]


@interview_bp.route("/generate-questions", methods=["POST"])
@jwt_required()
def generate_questions():
    """Generate interview questions based on job role, description, experience, and language variant."""
    data = request.get_json() or {}

    role = data.get("job_role", "").strip()
    description = data.get("job_description", "").strip()
    experience = data.get("experience_level", "").strip()
    language = data.get("language_variant", "american").strip().lower()

    if not role:
        return jsonify({"error": "Job role is required."}), 400
    if not experience:
        return jsonify({"error": "Experience level is required."}), 400
    if language not in VALID_LANGUAGE_VARIANTS:
        language = "american"

    questions = generate_interview_questions(role, description, experience, language)
    return jsonify({"questions": questions}), 200


@interview_bp.route("/transcribe", methods=["POST"])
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


@interview_bp.route("/analyze", methods=["POST"])
@jwt_required()
def analyze():
    """
    Analyze interview performance with STRICT scoring.
    Expects JSON with transcript, analysis_data, and session metadata.
    """
    user_id = get_jwt_identity()
    data = request.get_json() or {}

    transcript = data.get("transcript", "")
    transcript_data = data.get("transcript_data", [])
    analysis_data = data.get("analysis_data", {})
    job_role = data.get("job_role", "")
    job_description = data.get("job_description", "")
    experience_level = data.get("experience_level", "")
    duration = data.get("duration_seconds", 0)
    language = data.get("language_variant", "american")

    # Get AI analysis with strict scoring
    result = analyze_response(transcript, transcript_data, analysis_data, "interview", language)

    # Save session to database
    session_record = SessionRecord(
        user_id=int(user_id),
        session_type="interview",
        job_role=job_role,
        job_description=job_description,
        experience_level=experience_level,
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


@interview_bp.route("/sessions", methods=["GET"])
@jwt_required()
def get_sessions():
    """Return all interview sessions for the current user."""
    user_id = get_jwt_identity()
    sessions = (
        SessionRecord.query
        .filter_by(user_id=int(user_id), session_type="interview")
        .order_by(SessionRecord.created_at.desc())
        .all()
    )
    return jsonify({"sessions": [s.to_dict() for s in sessions]}), 200
