"""
models.py - SQLAlchemy database models for Users and Session records.
"""
from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


class User(db.Model):
    """Registered user account."""
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    # Relationship to sessions
    sessions = db.relationship("SessionRecord", backref="user", lazy=True,
                               cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "username": self.username,
            "email": self.email,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class SessionRecord(db.Model):
    """A single interview or communication analysis session."""
    __tablename__ = "sessions"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)

    # Session metadata
    session_type = db.Column(db.String(20), nullable=False)        # "interview" or "communication"
    job_role = db.Column(db.String(200), default="")
    job_description = db.Column(db.Text, default="")
    experience_level = db.Column(db.String(50), default="")

    # Scores (0-100)
    overall_score = db.Column(db.Float, default=0)
    confidence_score = db.Column(db.Float, default=0)
    communication_score = db.Column(db.Float, default=0)
    body_language_score = db.Column(db.Float, default=0)
    eye_contact_score = db.Column(db.Float, default=0)

    # AI feedback (JSON-like text)
    strengths = db.Column(db.Text, default="")
    weaknesses = db.Column(db.Text, default="")
    tips = db.Column(db.Text, default="")
    transcript = db.Column(db.Text, default="")
    detailed_feedback = db.Column(db.Text, default="[]")

    # Timestamps
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    duration_seconds = db.Column(db.Integer, default=0)

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "session_type": self.session_type,
            "job_role": self.job_role,
            "job_description": self.job_description,
            "experience_level": self.experience_level,
            "overall_score": self.overall_score,
            "confidence_score": self.confidence_score,
            "communication_score": self.communication_score,
            "body_language_score": self.body_language_score,
            "eye_contact_score": self.eye_contact_score,
            "strengths": self.strengths,
            "weaknesses": self.weaknesses,
            "tips": self.tips,
            "transcript": self.transcript,
            "detailed_feedback": self.detailed_feedback,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "duration_seconds": self.duration_seconds,
        }
