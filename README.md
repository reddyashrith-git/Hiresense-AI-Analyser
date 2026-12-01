# Smart Powered Interview & Communication Analyzer

An AI-powered web application for practicing mock interviews and communication assessments with real-time analysis of eye contact, facial expressions, body language, and speech patterns.

## 🚀 Features

- **Secure Authentication** — Signup/Login with JWT tokens, bcrypt password hashing
- **Interview Analyzer** — AI-generated questions based on job role, TTS, real-time webcam analysis
- **Communication Analyzer** — Communication skill assessment with fluency and grammar focus
- **Real-time Face Tracking** — Eye contact detection, expression analysis via MediaPipe
- **Speech Analysis** — Filler word detection, speaking speed, clarity metrics via Deepgram
- **AI Feedback** — OpenAI-powered scoring with strengths, weaknesses, and improvement tips
- **Scorecard** — Animated score visualizations with downloadable PDF reports
- **History & Progress** — Track past sessions with progress charts
- **Dark/Light Theme** — Toggle between themes with smooth transitions

## 📦 Tech Stack

| Layer       | Technology                                     |
|------------|------------------------------------------------|
| Frontend   | HTML5, CSS3, Vanilla JavaScript                |
| Backend    | Python Flask, SQLAlchemy, Flask-JWT-Extended    |
| Database   | SQLite (local) / PostgreSQL (deployment)       |
| AI         | OpenAI GPT-4o-mini                             |
| Speech     | Deepgram Nova-2                                |
| Face Track | MediaPipe Face Mesh (client-side)              |
| TTS        | Web Speech API (browser-native)                |

## 📂 Folder Structure

```
RTRP/
├── backend/
│   ├── app.py              # Flask entry point
│   ├── config.py           # Environment config
│   ├── models.py           # Database models
│   ├── auth.py             # Authentication routes
│   ├── interview.py        # Interview API routes
│   ├── communication.py    # Communication API routes
│   ├── ai_service.py       # OpenAI integration
│   ├── speech_service.py   # Deepgram integration
│   ├── requirements.txt    # Python dependencies
│   └── .env                # API keys (DO NOT COMMIT)
├── frontend/
│   ├── index.html          # Login/Signup
│   ├── dashboard.html      # Main dashboard
│   ├── interview.html      # Interview session
│   ├── communication.html  # Communication session
│   ├── scorecard.html      # Results scorecard
│   ├── history.html        # Past sessions
│   ├── css/styles.css      # Global styles
│   └── js/
│       ├── utils.js        # Shared utilities
│       ├── auth.js         # Auth logic
│       ├── dashboard.js    # Dashboard logic
│       ├── interview.js    # Interview flow
│       ├── analysis.js     # Face/speech analysis
│       ├── communication.js # Communication flow
│       ├── scorecard.js    # Score display
│       └── history.js      # History display
├── README.md
└── run.bat                 # Windows startup script
```

## ⚡ Quick Start

### Prerequisites
- **Python 3.9+** installed
- **pip** (Python package manager)
- Modern browser (Chrome/Edge recommended)

### 1. Clone or navigate to the project
```bash
cd RTRP
```

### 2. Set up the backend
```bash
cd backend
pip install -r requirements.txt
```

### 3. Configure API keys
Edit `backend/.env` with your API keys:
```
OPENAI_API_KEY=sk-your-openai-key
DEEPGRAM_API_KEY=your-deepgram-key
```

### 4. Run the server
```bash
python app.py
```

### 5. Open in browser
Navigate to: **http://localhost:5000**

### Windows Quick Start
Double-click `run.bat` in the project root.

### Render deployment with PostgreSQL

1. Create a PostgreSQL database in Render and copy its internal database URL.
2. Create a Web Service for this repository with `backend` as the root directory.
3. Use `pip install -r requirements.txt` as the build command and
   `gunicorn --bind 0.0.0.0:$PORT --workers 1 'app:create_app()'` as the start command.
4. Add `DATABASE_URL` to the web service environment and set it to the database URL.
   Render's `postgres://` and `postgresql://` URLs are normalized to the psycopg driver.
5. Also set `SECRET_KEY`, `JWT_SECRET_KEY`, and `FLASK_DEBUG=False` in the service
   environment. Add `OPENAI_API_KEY` and `DEEPGRAM_API_KEY` if those integrations are used.

The app creates its tables when it starts. PostgreSQL will be empty initially; existing
local SQLite accounts and sessions are not copied automatically.

## 🔑 API Keys

| Service  | Purpose                    | Get yours at                          |
|----------|---------------------------|---------------------------------------|
| OpenAI   | Question generation, AI feedback | https://platform.openai.com        |
| Deepgram | Speech-to-text transcription     | https://console.deepgram.com       |

> **Note:** The app works without API keys in demo mode with fallback questions and simulated analysis.

## 🔒 Security

- Passwords hashed with bcrypt
- JWT tokens for session management
- API keys stored in `.env` (never committed)
- Input validation on both client and server side
- CORS configured for API routes

## 🌐 Browser Support

| Feature          | Chrome | Edge | Firefox | Safari |
|-----------------|--------|------|---------|--------|
| Core App        | ✅     | ✅   | ✅      | ✅     |
| MediaPipe       | ✅     | ✅   | ✅      | ⚠️     |
| Web Speech TTS  | ✅     | ✅   | ✅      | ⚠️     |
| MediaRecorder   | ✅     | ✅   | ✅      | ✅     |

## 📄 License

MIT License — Free for personal and educational use.
