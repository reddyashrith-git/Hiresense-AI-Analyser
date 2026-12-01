"""
ai_service.py - OpenAI integration for question generation and STRICT response analysis.
Enforces English-only communication and accurate scoring that penalizes non-answers.
"""
import json
from openai import OpenAI
from config import Config

# Initialize OpenAI client
client = OpenAI(api_key=Config.OPENAI_API_KEY) if Config.OPENAI_API_KEY else None

# ── Language variant descriptions for prompt engineering ─────────
LANGUAGE_VARIANTS = {
    "american": "American English (US spelling, US idioms, US pronunciation guidance)",
    "british": "British English (UK spelling, UK idioms, UK pronunciation guidance)",
    "indian": "Indian English (Indian idioms and phrasing style, formal tone)",
    "australian": "Australian English (Australian idioms and phrasing style)",
    "canadian": "Canadian English (Canadian spelling conventions and phrasing)",
}


def generate_interview_questions(role: str, description: str, experience: str,
                                  language_variant: str = "american") -> list:
    """
    Generate tailored interview questions using OpenAI based on job role,
    description, and experience level. All questions in the selected English variant.
    """
    if not client:
        return _demo_interview_questions(role)

    variant_desc = LANGUAGE_VARIANTS.get(language_variant, LANGUAGE_VARIANTS["american"])

    prompt = f"""You are an expert technical interviewer. Generate exactly 6 interview questions 
for the following position. You MUST write all questions in {variant_desc}.

STRICT LANGUAGE RULE: You must ONLY use English. NEVER use any other language under any circumstances.

Job Role: {role}
Job Description: {description}
Experience Level: {experience}

Requirements:
1. Start with an easy warm-up question
2. Gradually increase difficulty
3. Include a mix of technical, behavioral, and situational questions
4. Make questions specific to the role and experience level
5. Keep each question concise (1-2 sentences)
6. ALL questions MUST be in {variant_desc} — no exceptions

Return ONLY a JSON array of strings, no other text. Example format:
["Question 1?", "Question 2?", "Question 3?"]"""

    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.7,
            max_tokens=1000,
        )
        content = response.choices[0].message.content.strip()
        if content.startswith("```"):
            content = content.split("```")[1]
            if content.startswith("json"):
                content = content[4:]
        questions = json.loads(content)
        return questions if isinstance(questions, list) else _demo_interview_questions(role)
    except Exception as e:
        print(f"[AI Service] Error generating interview questions: {e}")
        return _demo_interview_questions(role)


def generate_communication_questions(language_variant: str = "american") -> list:
    """
    Generate communication assessment questions using OpenAI.
    All questions in the selected English variant.
    """
    if not client:
        return _demo_communication_questions()

    variant_desc = LANGUAGE_VARIANTS.get(language_variant, LANGUAGE_VARIANTS["american"])

    prompt = f"""You are a communication skills assessor. Generate exactly 5 questions to evaluate 
someone's communication skills. You MUST write everything in {variant_desc}.

STRICT LANGUAGE RULE: You must ONLY use English. NEVER use any other language under any circumstances.

Include questions that test:
1. Self-introduction and articulation
2. Storytelling ability
3. Persuasion / opinion expression
4. Handling disagreements
5. Explaining complex topics simply

Return ONLY a JSON array of strings, no other text."""

    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.7,
            max_tokens=800,
        )
        content = response.choices[0].message.content.strip()
        if content.startswith("```"):
            content = content.split("```")[1]
            if content.startswith("json"):
                content = content[4:]
        questions = json.loads(content)
        return questions if isinstance(questions, list) else _demo_communication_questions()
    except Exception as e:
        print(f"[AI Service] Error generating communication questions: {e}")
        return _demo_communication_questions()


def analyze_response(transcript: str, transcript_data: list, analysis_data: dict, session_type: str,
                     language_variant: str = "american") -> dict:
    """
    Analyze a user's interview/communication response using OpenAI with STRICT scoring.
    """
    # ── PRE-VALIDATION: Check for empty/silence responses ────────
    total_words = analysis_data.get("total_words", 0)
    duration = analysis_data.get("duration_seconds", 60)
    silence_pct = analysis_data.get("silence_percentage", 0)
    filler_count = analysis_data.get("filler_count", 0)
    speaking_speed = analysis_data.get("speaking_speed_wpm", 0)
    eye_contact = analysis_data.get("eye_contact_pct", 0)
    head_stability = analysis_data.get("head_stability", 0)
    expressions = analysis_data.get("expressions", {})
    no_answer_questions = analysis_data.get("no_answer_questions", 0)
    total_questions = analysis_data.get("total_questions", 1)

    # ── STRICT: If no speech was detected at all, return zero scores ──
    if total_words < 5 or (not transcript) or transcript.strip() == "":
        return _zero_score_result("No speech was detected during the session. "
                                  "Please ensure your microphone is working and speak clearly.")

    # ── STRICT: If mostly silence (>80%), very low scores ──
    if silence_pct > 80:
        return _zero_score_result("The session was mostly silence. "
                                  "Please answer the questions audibly for an accurate assessment.")

    # ── STRICT: If very few words spoken relative to duration ──
    words_per_minute = (total_words / max(duration, 1)) * 60
    if words_per_minute < 10 and duration > 30:
        return _minimal_score_result(analysis_data,
                                     "Very little speech was detected. Your answers were too brief "
                                     "for a meaningful evaluation.")

    if not client:
        return _strict_demo_analysis(transcript, analysis_data)

    variant_desc = LANGUAGE_VARIANTS.get(language_variant, LANGUAGE_VARIANTS["american"])

    # Prepare JSON transcript data
    formatted_transcript_data = json.dumps(transcript_data, indent=2)

    prompt = f"""You are an advanced AI Interview and Communication Analyzer.

STRICT INSTRUCTIONS:

1. AUDIO PROCESSING RULES:
- Focus ONLY on the primary human voice (candidate).
- Ignore ALL background sounds such as: traffic noise, fan noise, typing sounds, other people talking in background, echoes or distortions.
- If multiple voices are detected, prioritize the LOUDEST and CLOSEST voice (candidate).

2. SPEECH DETECTION:
- Do NOT assume silence as wrong answer.
- If audio is unclear, note it in feedback.
- Do NOT assign score for empty or noise-only input.

3. LANGUAGE RULE:
- Conduct the interview STRICTLY in {variant_desc} only.
- Do NOT switch languages under any circumstances.

4. ANSWER ANALYSIS:
- Evaluate based on: relevance to question, clarity of explanation, confidence, communication skills.
- Ignore pronunciation issues caused by noise.

5. SCORING LOGIC (VERY IMPORTANT):
- If NO VALID ANSWER → Score = 0
- If PARTIAL ANSWER → Score between 30-60
- If GOOD ANSWER → Score between 60-85
- If EXCELLENT ANSWER → Score between 85-100
- NEVER give high scores (above 80) for: silence, irrelevant answers, noise-only input.

7. EDGE CASE HANDLING:
- If background noise dominates → ask user to retry
- If speech is partially cut → evaluate only valid part
- If no speech detected → DO NOT hallucinate answer

8. ANTI-CHEAT:
- Detect if answer is being read or copied
- Lower confidence score if unnatural pauses or robotic tone

PENALTIES TO APPLY TO OVERALL SCORES:
- Filler words ({filler_count} detected): Reduce overall communication score by 2 points per filler word.
- Poor eye contact ({eye_contact:.0f}%): If below 40%, reduce eye contact score.
- Speaking too fast (>{speaking_speed:.0f} WPM) or too slow: Penalize communication score.

**Question and Answer Transcripts:**
{formatted_transcript_data}

Provide your analysis STRICTLY as a JSON object with exactly these keys:
{{
    "overall_score": <number 0-100>,
    "confidence_score": <number 0-100>,
    "communication_score": <number 0-100>,
    "body_language_score": <number 0-100>,
    "eye_contact_score": <number 0-100>,
    "strengths": ["...", "..."],
    "weaknesses": ["...", "..."],
    "tips": ["...", "..."],
    "question_evaluations": [
        {{
            "question": "text of the question",
            "transcribed_text": "text of the answer",
            "score": <number 0-100>,
            "confidence_level": "Low | Medium | High",
            "feedback": "detailed feedback on this specific answer",
            "improvement_suggestion": "how to improve this specific answer"
        }}
    ]
}}
"""

    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.3,
            max_tokens=2500,
            response_format={ "type": "json_object" }
        )
        content = response.choices[0].message.content.strip()
        result = json.loads(content)

        # ── POST-VALIDATION: Enforce score caps based on real metrics ──
        result = _enforce_score_caps(result, analysis_data, transcript)

        return result
    except Exception as e:
        print(f"[AI Service] Error analyzing response: {e}")
        return _strict_demo_analysis(transcript, analysis_data)


def _enforce_score_caps(result: dict, analysis_data: dict, transcript: str) -> dict:
    """
    Post-process AI scores to enforce hard caps based on measurable data.
    This prevents the AI from giving inflated scores.
    """
    total_words = analysis_data.get("total_words", 0)
    filler_count = analysis_data.get("filler_count", 0)
    eye_contact = analysis_data.get("eye_contact_pct", 0)
    silence_pct = analysis_data.get("silence_percentage", 0)
    no_answer_qs = analysis_data.get("no_answer_questions", 0)
    total_qs = analysis_data.get("total_questions", 1)
    duration = analysis_data.get("duration_seconds", 60)

    # ── Cap 1: If very few words, cap all scores ──
    if total_words < 20:
        max_score = 25
        for key in ["overall_score", "confidence_score", "communication_score",
                     "body_language_score", "eye_contact_score"]:
            result[key] = min(result.get(key, 0), max_score)
        if "question_evaluations" in result:
            for q in result["question_evaluations"]:
                q["score"] = min(q.get("score", 0), max_score)

    # ── Cap 2: If most questions unanswered, cap overall ──
    if total_qs > 0:
        answer_ratio = 1 - (no_answer_qs / total_qs)
        max_overall = int(answer_ratio * 100)
        result["overall_score"] = min(result.get("overall_score", 0), max_overall)

    # ── Cap 3: Eye contact score cannot exceed actual eye contact + 15 ──
    result["eye_contact_score"] = min(
        result.get("eye_contact_score", 0),
        int(eye_contact + 15)
    )

    # ── Cap 4: Communication score penalized by filler words ──
    filler_penalty = min(filler_count * 2, 20)
    result["communication_score"] = max(0, result.get("communication_score", 0) - filler_penalty)

    # ── Cap 5: If high silence, cap confidence ──
    if silence_pct > 50:
        result["confidence_score"] = min(result.get("confidence_score", 0), 40)

    # ── Cap 6: Recalculate overall as weighted average ──
    weighted_avg = round(
        result.get("confidence_score", 0) * 0.25 +
        result.get("communication_score", 0) * 0.30 +
        result.get("body_language_score", 0) * 0.20 +
        result.get("eye_contact_score", 0) * 0.25
    )
    result["overall_score"] = min(result.get("overall_score", 100), weighted_avg)

    # Ensure all scores are [0, 100]
    for key in ["overall_score", "confidence_score", "communication_score",
                "body_language_score", "eye_contact_score"]:
        result[key] = max(0, min(100, result.get(key, 0)))

    return result


def _zero_score_result(reason: str) -> dict:
    """Return a zero-score result when no meaningful input was detected."""
    return {
        "overall_score": 0,
        "confidence_score": 0,
        "communication_score": 0,
        "body_language_score": 0,
        "eye_contact_score": 0,
        "strengths": ["You showed up and attempted the session — that's a good first step."],
        "weaknesses": [
            reason,
            "No verbal responses were captured for analysis.",
            "Unable to assess communication skills without speech input."
        ],
        "tips": [
            "Ensure your microphone is properly connected and not muted.",
            "Speak clearly and audibly when answering each question.",
            "Take a moment to think, then give a structured response.",
            "Practice answering common interview questions aloud before your next session."
        ],
        "question_evaluations": []
    }


def _minimal_score_result(analysis_data: dict, reason: str) -> dict:
    """Return minimal scores when very little speech was detected."""
    eye = analysis_data.get("eye_contact_pct", 0)
    return {
        "overall_score": 8,
        "confidence_score": 10,
        "communication_score": 5,
        "body_language_score": 15,
        "eye_contact_score": min(int(eye * 0.5), 30),
        "strengths": ["You were present and made an attempt at the session."],
        "weaknesses": [
            reason,
            "Responses were too brief to evaluate communication skills.",
            "More detailed answers are needed for an accurate assessment."
        ],
        "tips": [
            "Aim to speak for at least 30-60 seconds per question.",
            "Use the STAR method (Situation, Task, Action, Result) for behavioral questions.",
            "Practice speaking clearly and at a steady pace.",
            "Prepare key talking points before starting a session."
        ],
        "question_evaluations": []
    }


# ── Strict demo analysis (fallback without API key) ─────────────

def _strict_demo_analysis(transcript: str, analysis_data: dict) -> dict:
    """Strict fallback analysis when no API key is configured."""
    total_words = analysis_data.get("total_words", 0)
    eye = analysis_data.get("eye_contact_pct", 0)
    fillers = analysis_data.get("filler_count", 0)
    speed = analysis_data.get("speaking_speed_wpm", 0)
    stability = analysis_data.get("head_stability", 0)
    silence_pct = analysis_data.get("silence_percentage", 0)
    no_answer_qs = analysis_data.get("no_answer_questions", 0)
    total_qs = analysis_data.get("total_questions", 1)

    # ── STRICT: Calculate based on actual metrics ──

    # Communication: based on words spoken, fillers, speed
    if total_words < 10:
        communication = 5
    elif total_words < 30:
        communication = 20
    elif total_words < 80:
        communication = 40
    else:
        communication = min(85, 50 + (total_words / 10) - fillers * 3)
        # Speed penalty
        if speed > 0:
            if speed < 80 or speed > 200:
                communication -= 10
            elif speed < 100 or speed > 170:
                communication -= 5

    # Confidence: based on silence, fillers, speed
    if silence_pct > 70:
        confidence = 10
    elif silence_pct > 50:
        confidence = 25
    elif total_words < 20:
        confidence = 15
    else:
        confidence = max(20, min(85, 60 - fillers * 2 - silence_pct * 0.3))

    # Body language: based on head stability
    body_lang = max(10, min(85, stability * 0.7 + 10))

    # Eye contact: directly from measurement
    eye_score = max(5, min(90, eye * 0.85))

    # Answer ratio penalty
    if total_qs > 0:
        answer_ratio = 1 - (no_answer_qs / total_qs)
        communication *= answer_ratio
        confidence *= answer_ratio

    # Overall: weighted average
    overall = round(
        confidence * 0.25 +
        communication * 0.30 +
        body_lang * 0.20 +
        eye_score * 0.25
    )

    # Build feedback based on actual issues
    strengths = []
    weaknesses = []
    tips = []

    if eye > 50:
        strengths.append("Maintained reasonable eye contact with the camera.")
    if total_words > 100:
        strengths.append("Provided substantive answers with good detail.")
    if fillers < 3:
        strengths.append("Minimal use of filler words — good verbal discipline.")
    if not strengths:
        strengths.append("You showed up and attempted the session.")

    if total_words < 30:
        weaknesses.append("Answers were extremely brief — elaborate more on each question.")
    if fillers > 5:
        weaknesses.append(f"Used {fillers} filler words — this reduces perceived confidence.")
    if eye < 40:
        weaknesses.append("Eye contact was below average — try looking directly at the camera.")
    if silence_pct > 40:
        weaknesses.append(f"About {silence_pct:.0f}% of the session was silence — try to fill more time with responses.")
    if no_answer_qs > 0:
        weaknesses.append(f"Did not answer {no_answer_qs} out of {total_qs} questions.")
    if not weaknesses:
        weaknesses.append("Room for improvement in structuring answers more clearly.")

    tips = [
        "Practice the STAR method (Situation, Task, Action, Result) for behavioral questions.",
        "Record yourself speaking and review to identify filler word patterns.",
        "Maintain steady eye contact with the camera to simulate real interview presence.",
        "Take a brief pause before answering to collect your thoughts — silence is okay."
    ]

    return {
        "overall_score": max(0, min(100, round(overall))),
        "confidence_score": max(0, min(100, round(confidence))),
        "communication_score": max(0, min(100, round(communication))),
        "body_language_score": max(0, min(100, round(body_lang))),
        "eye_contact_score": max(0, min(100, round(eye_score))),
        "strengths": strengths,
        "weaknesses": weaknesses,
        "tips": tips,
        "question_evaluations": []
    }


# ── Demo fallback questions ─────────────────────────────────────

def _demo_interview_questions(role: str) -> list:
    """Fallback questions when no API key is configured."""
    return [
        f"Tell me about yourself and why you're interested in the {role} position.",
        f"What relevant experience do you have for a {role} role?",
        "Describe a challenging project you worked on. What was your approach?",
        "How do you handle tight deadlines and pressure at work?",
        "Where do you see yourself professionally in the next 3-5 years?",
        "Do you have any questions for us about the role or company?"
    ]


def _demo_communication_questions() -> list:
    """Fallback communication assessment questions."""
    return [
        "Please introduce yourself in about 60 seconds.",
        "Tell me about a time you had to explain a complex idea to someone with no background in the topic.",
        "What is your opinion on remote work vs office work? Convince me of your viewpoint.",
        "Describe a situation where you had to resolve a disagreement with a colleague.",
        "If you could change one thing about the world, what would it be and why?"
    ]
