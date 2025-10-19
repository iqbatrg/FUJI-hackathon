from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
import requests, base64, os
from dotenv import load_dotenv

import google.generativeai as genai
from elevenlabs import ElevenLabs
import json
from uuid import uuid4
from typing import Dict, List


load_dotenv()
app = FastAPI(title="tutor OCR")


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials = True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MATHPIX_ID = os.getenv("MATHPIX_ID")
MATHPIX_KEY = os.getenv("MATHPIX_KEY")

@app.get("/")
def root():
    return {"message": "backend running"}

@app.post("/api/ocr")
async def ocr_step(image: UploadFile = File(...)):
    try:
        img_bytes = await image.read()
        img_b64 = base64.b64encode(img_bytes).decode()
        print("Uploaded file size:", len(img_bytes))
        img_b64 = base64.b64encode(img_bytes).decode()

        response = requests.post(
            "https://api.mathpix.com/v3/text",
            headers = {
            "app_id": MATHPIX_ID,
            "app_key": MATHPIX_KEY,
            "Content-type": "application/json"
            },
            json = {
                "src": f"data:image/jpeg;base64,{img_b64}",
                "formats": ["latex_styled", "mathml"],
                "data_options": {"include_asciimath": True}
            }
        )

        # Extract relevant data
        result = response.json()
        return {
            "latex": result.get("latex_styled", ""),
            "mathml": result.get("mathml", ""),
            "text": result.get("text", ""),
            "confidence": result.get("confidence", ""),
        }

    except Exception as e:
        return {"error": str(e)}


# --- Gemini backend setup ---
SESSION_MEMORY: Dict[str, List[str]] = {}

genai.configure(api_key=os.getenv("GEMINI_API_KEY"))
eleven_client = ElevenLabs(api_key=os.getenv("ELEVEN_API_KEY"))
VOICE = "Rachel"


@app.post("/api/analyze")
async def analyze_math_step(
    mathpix_text: str = Form(...),
    prev_context: str = Form(""),
    session_id: str = Form(None),
):
    try:
        # ---- Session management ----
        if not session_id:
            session_id = str(uuid4())

        history = SESSION_MEMORY.get(session_id, [])
        combined_context = "\n\n".join(history[-5:])

        # ---- Gemini reasoning ----
        prompt = f"""
        You are an AI math tutor evaluating OCR math text.
        Input text (from OCR): {mathpix_text}
        Previous context: {prev_context}
        Context of prior steps: {combined_context}

        TASKS:
        1. Determine if Mathpix made a reading error (e.g., missing symbols, wrong signs).
        2. If there is an error and the correction is obvious, work with the correction
           (state it as well in the later script). If it is not obvious, ask for clarification.
        3. Determine if the student's work is correct so far.
        4. If correct, set "needs_feedback" = false.
           If not, pinpoint the error and write a short friendly voice script that guides
           the student toward the right direction (for ElevenLabs).

        Respond ONLY in valid JSON format:
        {{
          "ocr_error": "none / likely_error / unclear",
          "correction": "string or empty",
          "needs_feedback": true/false,
          "student_error": "description of what went wrong",
          "elevenlabs_script": "short 1-2 sentence voice hint"
        }}
        """

        model = genai.GenerativeModel("gemini-1.5-flash")
        gemini_response = model.generate_content(prompt)

        try:
            data = json.loads(gemini_response.text)
        except Exception:
            data = {"raw_text": gemini_response.text, "error": "JSON parse failed"}

        # ---- Save step in session ----
        SESSION_MEMORY.setdefault(session_id, []).append(mathpix_text)

        # ---- ElevenLabs generation ----
        audio_path = None
        if data.get("needs_feedback") and data.get("elevenlabs_script"):
            audio_response = eleven_client.text_to_speech.convert(
                voice=VOICE,
                model_id="eleven_multilingual_v2",
                text=data["elevenlabs_script"],
            )
            audio_path = f"{session_id}_feedback.mp3"
            with open(audio_path, "wb") as f:
                f.write(audio_response)

        return {"session_id": session_id, "analysis": data, "audio_file": audio_path}

    except Exception as e:
        return {"error": str(e)}
