from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
import requests, base64, os
from dotenv import load_dotenv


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

