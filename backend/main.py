from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import requests, base64, os
from dotenv import load_dotenv
from fastapi.staticfiles import StaticFiles


import google.generativeai as genai
from elevenlabs import ElevenLabs
import json
from uuid import uuid4
from typing import Dict, List

TEST_MODE = True


load_dotenv()
app = FastAPI(title="tutor OCR")
app.mount("/audio", StaticFiles(directory="."), name="audio")

origins = [
    "http://localhost:3000",
    "https://fuji-hackathon-xfen3.vercel.app",
    "https://fuji-hackathon.vercel.app",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials = True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MATHPIX_ID = os.getenv("MATHPIX_ID")
MATHPIX_KEY = os.getenv("MATHPIX_KEY")

@app.options("/{rest_of_path:path}")
async def preflight_handler(rest_of_path: str):
    """
    Handles preflight OPTIONS requests so browsers stop complaining about CORS.
    """
    return JSONResponse(
        content={},
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "*",
            "Access-Control-Allow-Headers": "*",
        },
    )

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
You are an AI math tutor evaluating a student's written work. The OCR text below was detected from their notes:

{mathpix_text}

Previous context: {prev_context}
Prior work: {combined_context}

TASKS:
There is a chance multiple questions, are shown, in this case, evaluate which one is currently being worked on, and use that one for your output DO NOT take into account what might be multiple problems as one problem
1. Identify if the OCR output contains any obvious reading or symbol errors (e.g. wrong sign, missing variable).
2. Independently compute or reason through what the correct next step or solution should be.
3. Compare the student's step with the correct mathematical reasoning.
4. If their work is correct so far, set "needs_feedback" = false.
5. If they have shown no work so far, this is not incorrect, so "needs_feedback" = false, but if their is some work that doesn't logically add up, this is "needs_feedback" = true
6. If there is any mathematical or reasoning mistake, set "needs_feedback" = true, and describe the error precisely.
7. Write a short, supportive 1–2 sentence coaching line for ElevenLabs to read aloud, helping the student think about what went wrong.

Respond ONLY with valid JSON (no code blocks or backticks):
{{
  "ocr_error": "none / likely_error / unclear",
  "correction": "string or empty",
  "needs_feedback": true/false,
  "student_error": "short description of the math error if any",
  "elevenlabs_script": "short encouraging voice message"
}}
"""


        model = genai.GenerativeModel("gemini-2.5-flash")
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
            if(not TEST_MODE):
                audio_response = eleven_client.text_to_speech.convert(
                    voice=VOICE,
                    model_id="eleven_multilingual_v2",
                    text=data["elevenlabs_script"],
                )
                    
                audio_path = f"{session_id}_feedback.mp3"
                with open(audio_path, "wb") as f:
                    f.write(audio_response)

                return {"session_id": session_id, "analysis": data, "audio_file": audio_path}
            
        
        return {"session_id": session_id, "analysis": data, "audio_file": None}


    except Exception as e:
        return {"error": str(e)}
