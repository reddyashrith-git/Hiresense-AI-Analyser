"""
speech_service.py - Deepgram integration for speech-to-text transcription.
"""
import httpx
from config import Config

DEEPGRAM_URL = "https://api.deepgram.com/v1/listen"


def transcribe_audio(audio_bytes: bytes, mimetype: str = "audio/webm") -> dict:
    """
    Send audio bytes to Deepgram for transcription.
    
    Parameters:
        audio_bytes: Raw audio data
        mimetype: Audio MIME type (default: audio/webm from MediaRecorder)

    Returns:
        dict with 'transcript' string and 'words' list with timestamps
    """
    api_key = Config.DEEPGRAM_API_KEY

    if not api_key:
        print("[Speech Service] No Deepgram API key configured. Returning empty transcript.")
        return {"transcript": "", "words": [], "error": "No API key configured"}

    headers = {
        "Authorization": f"Token {api_key}",
        "Content-Type": mimetype,
    }

    params = {
        "model": "nova-2",
        "smart_format": "true",
        "filler_words": "true",     # Detect filler words like um, uh
        "punctuate": "true",
        "utterances": "true",
    }

    try:
        response = httpx.post(
            DEEPGRAM_URL,
            headers=headers,
            params=params,
            content=audio_bytes,
            timeout=60.0,
        )
        response.raise_for_status()
        data = response.json()

        # Extract transcript from Deepgram response
        alternatives = (
            data.get("results", {})
            .get("channels", [{}])[0]
            .get("alternatives", [{}])
        )

        if alternatives:
            transcript = alternatives[0].get("transcript", "")
            words = alternatives[0].get("words", [])
            return {
                "transcript": transcript,
                "words": [
                    {
                        "word": w.get("word", ""),
                        "start": w.get("start", 0),
                        "end": w.get("end", 0),
                        "confidence": w.get("confidence", 0),
                    }
                    for w in words
                ],
            }

        return {"transcript": "", "words": []}

    except httpx.HTTPStatusError as e:
        print(f"[Speech Service] Deepgram HTTP error: {e.response.status_code} - {e.response.text}")
        return {"transcript": "", "words": [], "error": f"Deepgram error: {e.response.status_code}"}
    except Exception as e:
        print(f"[Speech Service] Transcription error: {e}")
        return {"transcript": "", "words": [], "error": str(e)}
