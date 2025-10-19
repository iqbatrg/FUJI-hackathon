from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel
import requests, base64, os, io, json
from dotenv import load_dotenv
from uuid import uuid4
from typing import Dict, List

import google.generativeai as genai
from elevenlabs import ElevenLabs


# ------------------------------------------------------------
# CONFIG
# ------------------------------------------------------------
TEST_MODE = False
load_dotenv()

app = FastAPI(title="Tutor OCR")

origins = [
    "http://localhost:3000",
    "https://fuji-hackathon-xfen3.vercel.app",
    "https://fuji-hackathon.vercel.app",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["session-id", "analysis-json"],
)

MATHPIX_ID = os.getenv("MATHPIX_ID")
MATHPIX_KEY = os.getenv("MATHPIX_KEY")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
ELEVEN_API_KEY = os.getenv("ELEVEN_API_KEY")

genai.configure(api_key=GEMINI_API_KEY)
eleven_client = ElevenLabs(api_key=ELEVEN_API_KEY)
VOICE = "Rachel"
VOICE_ID = os.getenv("ELEVEN_VOICE_ID", "21m00Tcm4TlvDq8ikWAM")  # Default to Rachel's ID

SESSION_MEMORY: Dict[str, List[str]] = {}


# ------------------------------------------------------------
# CORS PREFLIGHT HANDLER
# ------------------------------------------------------------
@app.options("/{rest_of_path:path}")
async def preflight_handler(rest_of_path: str):
    return JSONResponse(
        content={},
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "*",
            "Access-Control-Allow-Headers": "*",
            "Access-Control-Expose-Headers": "session-id, analysis-json",
        },
    )


# ------------------------------------------------------------
# ROOT
# ------------------------------------------------------------
@app.get("/")
def root():
    return {"message": "backend running"}


# ------------------------------------------------------------
# OCR ENDPOINT
# ------------------------------------------------------------
@app.post("/api/ocr")
async def ocr_step(image: UploadFile = File(...)):
    try:
        img_bytes = await image.read()
        if len(img_bytes) == 0:
            return {"error": "Empty image file."}

        img_b64 = base64.b64encode(img_bytes).decode()

        response = requests.post(
            "https://api.mathpix.com/v3/text",
            headers={
                "app_id": MATHPIX_ID,
                "app_key": MATHPIX_KEY,
                "Content-type": "application/json",
            },
            json={
                "src": f"data:image/jpeg;base64,{img_b64}",
                "formats": ["latex_styled", "mathml"],
                "data_options": {"include_asciimath": True},
            },
        )

        result = response.json()
        return {
            "latex": result.get("latex_styled", ""),
            "mathml": result.get("mathml", ""),
            "text": result.get("text", ""),
            "confidence": result.get("confidence", ""),
        }

    except Exception as e:
        return {"error": str(e)}


# ------------------------------------------------------------
# GEMINI + ELEVENLABS ANALYSIS ENDPOINT
# ------------------------------------------------------------
@app.post("/api/analyze")
async def analyze_math_step(
    mathpix_text: str = Form(...),
    prev_context: str = Form(""),
    session_id: str = Form(None),
):
    try:
        # --- Session management ---
        if not session_id:
            session_id = str(uuid4())

        history = SESSION_MEMORY.get(session_id, [])
        combined_context = "\n\n".join(history[-5:])

        # --- Gemini reasoning ---
        prompt = f"""
You are an AI math tutor evaluating a student's written work.
OCR text:
{mathpix_text}

Previous context: {prev_context}
Prior work: {combined_context}

TASKS:
If multiple questions appear, pick the one currently being worked on.
1. Identify if the OCR output contains any obvious reading or symbol errors (e.g. wrong sign, missing variable).
2. Independently compute or reason through what the correct next step or solution should be.
3. Compare the student's step with the correct reasoning.
4. If correct, set "needs_feedback" = false.
5. If there is no visible work, also "needs_feedback" = false.
6. If there is a mistake, set "needs_feedback" = true and describe it.
7. Write a short, encouraging 1–2 sentence voice hint for ElevenLabs to say.

Respond ONLY in valid JSON:
{{
  "ocr_error": "none / likely_error / unclear",
  "correction": "string or empty",
  "needs_feedback": true/false,
  "student_error": "short description",
  "elevenlabs_script": "short encouraging voice message"
}}
"""

        model = genai.GenerativeModel("gemini-2.5-flash")
        gemini_response = model.generate_content(prompt)

        try:
            # Handle Gemini's markdown-wrapped JSON response
            response_text = gemini_response.text.strip()
            
            # Remove markdown code block wrapper if present
            if response_text.startswith('```json') and response_text.endswith('```'):
                # Extract JSON from markdown code block
                json_start = response_text.find('{')
                json_end = response_text.rfind('}') + 1
                json_text = response_text[json_start:json_end]
            elif response_text.startswith('```') and response_text.endswith('```'):
                # Handle generic code block
                lines = response_text.split('\n')
                json_text = '\n'.join(lines[1:-1])  # Remove first and last line
            else:
                # No markdown wrapper, use as is
                json_text = response_text
            
            data = json.loads(json_text)
        except Exception as e:
            data = {"raw_text": gemini_response.text, "error": f"JSON parse failed: {str(e)}"}

        # --- Save step in memory ---
        SESSION_MEMORY.setdefault(session_id, []).append(mathpix_text)

        # --- Decide whether to speak ---
        voice_mode = bool(prev_context and prev_context.strip())
        eleven_script = (data.get("elevenlabs_script") or "").strip() if isinstance(data, dict) else ""

        # If this was a voice request, ensure we respond with audio even if no mistake
        should_speak = False
        if voice_mode:
            should_speak = True
        elif data.get("needs_feedback") and eleven_script:
            should_speak = True

        # If we need to speak but have no script, synthesize a short one
        if should_speak and not eleven_script:
            # Prefer a correction or student_error; otherwise summarize
            correction = (data.get("correction") or "").strip()
            student_error = (data.get("student_error") or "").strip()
            if correction:
                eleven_script = f"Quick tip: {correction}"
            elif student_error:
                eleven_script = f"Heads up: {student_error}."
            else:
                # Fall back to a generic helpful nudge
                eleven_script = "Got it. Keep going—focus on the next clear step and check your operations carefully."
            data["elevenlabs_script"] = eleven_script

        if not should_speak:
            return {"session_id": session_id, "analysis": data, "audio_file": None}

        if TEST_MODE:
            # Skip ElevenLabs in test mode
            return {
                "session_id": session_id,
                "analysis": data,
                "audio_file": "TEST_MODE_ENABLED",
            }

        # ElevenLabs SDK: use convert with voice_id/model_id/text
        audio_response = eleven_client.text_to_speech.convert(
            voice_id=VOICE_ID,
            model_id="eleven_flash_v2_5",
            text=eleven_script,
            output_format="mp3_44100_128",
        )

        headers = {
            "session-id": session_id,
            "analysis-json": json.dumps(data),
        }

        # convert() may return a generator (stream) or bytes; support both
        if isinstance(audio_response, (bytes, bytearray)):
            audio_stream = io.BytesIO(audio_response)
            return StreamingResponse(audio_stream, media_type="audio/mpeg", headers=headers)
        else:
            def chunk_gen():
                for chunk in audio_response:
                    if chunk:
                        yield chunk
            return StreamingResponse(chunk_gen(), media_type="audio/mpeg", headers=headers)

    except Exception as e:
        return {"error": str(e)}


# Simple request model to control voice assistant state
class VoiceToggle(BaseModel):
    voice_enabled: bool

# ------------------------------------------------------------
# VOICE ASSISTANT SETTINGS
# ------------------------------------------------------------
@app.get("/api/voice")
def get_voice_status():
    """Return current voice assistant state.
    voice_enabled = not TEST_MODE
    test_mode = TEST_MODE
    """
    return {"voice_enabled": not TEST_MODE, "test_mode": TEST_MODE}

@app.post("/api/voice")
async def set_voice_status(toggle: VoiceToggle):
    """Set voice assistant state. voice_enabled=true => TEST_MODE=False."""
    global TEST_MODE
    TEST_MODE = not toggle.voice_enabled
    return {"voice_enabled": not TEST_MODE, "test_mode": TEST_MODE}

@app.post("/api/voice/toggle")
async def toggle_voice_status():
    """Toggle voice assistant state."""
    global TEST_MODE
    TEST_MODE = not TEST_MODE
    return {"voice_enabled": not TEST_MODE, "test_mode": TEST_MODE}
