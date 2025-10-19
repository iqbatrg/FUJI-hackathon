# Notes Minimal Backend

A minimal, production-ready FastAPI backend for a student notes app with Firebase authentication, file upload/download, and SQLite storage.

## 🚀 Quick Start

### Install Dependencies

```bash
pip install -r requirements.txt
```

### Set Environment Variables

```bash
export FIREBASE_PROJECT_ID="your-firebase-project-id"
```

**Windows (Command Prompt):**
```cmd
set FIREBASE_PROJECT_ID=your-firebase-project-id
```

**Windows (PowerShell):**
```powershell
$env:FIREBASE_PROJECT_ID="your-firebase-project-id"
```

### Run the Server

```bash
python -m uvicorn main:app --reload --port 8080
```

The API will be available at: `http://localhost:8080`

Interactive API docs: `http://localhost:8080/docs`

## 🔐 Authentication

All endpoints (except `/healthz`) require Firebase Authentication.

**Required Header:**
```
Authorization: Bearer <Firebase_ID_token>
```

The backend automatically:
- Verifies Firebase ID tokens using Google's JWKS
- Creates user profiles on first authenticated request
- Extracts `uid`, `email`, and `name` from JWT claims

## 📡 API Endpoints

### Health Check
```http
GET /healthz
```
**Response:** `{"ok": true}`

### Upload Original File
```http
POST /files/upload
Content-Type: multipart/form-data

Form field: original (PDF or image file)
```
**Accepted MIME types:** `application/pdf`, `image/*`
**Response:** `{"file_id": "<uuid>", "name": "<filename>"}`

### Upload Annotated PDF
```http
POST /files/{file_id}/annotated
Content-Type: multipart/form-data

Form field: annotated (PDF file only)
```
**Response:** `{"ok": true}`

### List User's Files
```http
GET /files
```
**Response:**
```json
[
  {
    "id": "<uuid>",
    "name": "<original_filename>",
    "has_annotated": true|false,
    "created_at": "<iso_datetime>"
  }
]
```

### Download File
```http
GET /files/{file_id}/download?kind=raw|annotated
```
**Query Parameters:**
- `kind`: `"raw"` (default) or `"annotated"`

**Response:** File download with appropriate filename

## 💾 Storage Structure

### Database (SQLite)
- **File:** `./app.db` (auto-created)
- **Tables:**
  - `profiles`: User information
  - `files`: File metadata and paths

### File Storage (Local Disk)
```
./data/
├── {user_id}/
│   └── {file_id}/
│       ├── raw_{original_name}
│       └── annotated_{original_name}.pdf
```

## 🔒 Security & Validation

### Authentication
- Firebase JWT token verification via JWKS
- Automatic user profile creation/updates
- User isolation (users can only access their own files)

### File Validation
- **Original files:** PDF or image formats only
- **Annotated files:** PDF format only
- **Access control:** 403 error for accessing other users' files

### Error Responses
- **400:** Bad input (invalid MIME type, wrong `kind` parameter)
- **401:** Missing or invalid Firebase token
- **403:** Attempting to access another user's files
- **404:** File not found or annotated file not yet uploaded

## 🛠 Development

### Project Structure
```
backend/
├── main.py              # Complete FastAPI application
├── requirements.txt     # Python dependencies
├── README.md           # This file
├── app.db              # SQLite database (auto-created)
└── data/               # File storage (auto-created)
```

### Key Features
- **Firebase Auth Integration:** JWKS-based JWT verification
- **File Management:** Original + annotated file linking
- **User Profiles:** Auto-creation from Firebase claims
- **CORS Enabled:** Wide open for development
- **SQLite Database:** Simple, file-based storage
- **Local File Storage:** Organized by user and file ID

## 🧪 Testing

### Manual Testing with curl

1. **Health Check:**
```bash
curl http://localhost:8000/healthz
```

2. **Upload File (requires valid Firebase token):**
```bash
curl -X POST "http://localhost:8000/files/upload" \
  -H "Authorization: Bearer YOUR_FIREBASE_TOKEN" \
  -F "original=@test.pdf"
```

3. **List Files:**
```bash
curl -X GET "http://localhost:8000/files" \
  -H "Authorization: Bearer YOUR_FIREBASE_TOKEN"
```

4. **Download File:**
```bash
curl -X GET "http://localhost:8000/files/FILE_ID/download?kind=raw" \
  -H "Authorization: Bearer YOUR_FIREBASE_TOKEN" \
  --output downloaded_file.pdf
```

## 📋 Acceptance Criteria

- ✅ Original files saved as `./data/{uid}/{file_id}/raw_{name}`
- ✅ Annotated PDFs saved as `./data/{uid}/{file_id}/annotated_{name}.pdf`
- ✅ `GET /files` returns user's files with `has_annotated` flag
- ✅ Download works for both `kind=raw` and `kind=annotated`
- ✅ 401 response without valid Firebase ID token
- ✅ 403 response when accessing another user's file
- ✅ 404 response for missing files or missing annotated files

## 🔧 Configuration

### Environment Variables
- `FIREBASE_PROJECT_ID` (required): Your Firebase project ID

### Dependencies
- `fastapi==0.115.0`: Web framework
- `uvicorn[standard]==0.30.6`: ASGI server
- `python-jose==3.3.0`: JWT token verification
- `requests==2.32.3`: HTTP client for JWKS fetching