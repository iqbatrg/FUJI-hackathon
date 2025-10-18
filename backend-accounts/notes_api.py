import os, uuid, datetime as dt, shutil, sqlite3, pathlib, requests
from fastapi import FastAPI, UploadFile, File, Depends, HTTPException, Header, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
from jose import jwt

# ---------------------
# config & paths
# ---------------------
APP_DIR = pathlib.Path(__file__).parent.resolve()
DATA_DIR = APP_DIR / "data"; DATA_DIR.mkdir(exist_ok=True)
DB_PATH = APP_DIR / "app.db"

FIREBASE_PROJECT_ID = os.getenv("FIREBASE_PROJECT_ID", "")
if not FIREBASE_PROJECT_ID:
    # allow startup, but raise on first auth use to make it obvious
    pass
FIREBASE_ISS = f"https://securetoken.google.com/{FIREBASE_PROJECT_ID}"
FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"

# -------------
# tiny db layer
# -------------
def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = db()
    cur = conn.cursor()
    cur.execute("""
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT,
      created_at TEXT NOT NULL
    );
    """)
    cur.execute("""
    CREATE TABLE IF NOT EXISTS files (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      original_name TEXT NOT NULL,
      raw_path TEXT NOT NULL,
      annotated_path TEXT,
      mime TEXT NOT NULL,
      size INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    """)
    conn.commit(); conn.close()

init_db()

# -------------
# auth (firebase)
# -------------
_JWKS = None
def _get_jwks():
    global _JWKS
    if _JWKS is None:
        _JWKS = requests.get(FIREBASE_JWKS_URL, timeout=5).json()
    return _JWKS

def _get_key(kid: str | None):
    for k in _get_jwks().get("keys", []):
        if k.get("kid") == kid:
            return k
    return None

def verify_firebase(authorization: str | None):
    if not FIREBASE_PROJECT_ID:
        raise HTTPException(500, "Server missing FIREBASE_PROJECT_ID")
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Missing Authorization Bearer token")
    token = authorization.split(" ", 1)[1]
    header = jwt.get_unverified_header(token)
    key = _get_key(header.get("kid"))
    if not key:
        raise HTTPException(401, "Bad token header (kid)")
    try:
        claims = jwt.decode(
            token, key, algorithms=["RS256"],
            audience=FIREBASE_PROJECT_ID, issuer=FIREBASE_ISS
        )
    except Exception as e:
        raise HTTPException(401, f"Token verify failed: {e}")
    return {
        "uid": claims.get("user_id"),
        "email": claims.get("email") or "",
        "name": claims.get("name") or (claims.get("email") or "").split("@")[0],
    }

async def current_user(authorization: str | None = Header(default=None)):
    user = verify_firebase(authorization)
    # upsert profile
    conn = db(); cur = conn.cursor()
    cur.execute("SELECT id FROM profiles WHERE id = ?", (user["uid"],))
    row = cur.fetchone()
    if not row:
        cur.execute(
            "INSERT INTO profiles (id,email,name,created_at) VALUES (?,?,?,?)",
            (user["uid"], user["email"], user["name"], dt.datetime.utcnow().isoformat())
        )
        conn.commit()
    conn.close()
    return user

# -------------
# schemas
# -------------
class FileBrief(BaseModel):
    id: str
    name: str
    has_annotated: bool
    created_at: str

# -------------
# helpers
# -------------
def user_dir(uid: str) -> pathlib.Path:
    p = DATA_DIR / uid
    p.mkdir(parents=True, exist_ok=True)
    return p

def file_dir(uid: str, fid: str) -> pathlib.Path:
    p = user_dir(uid) / fid
    p.mkdir(parents=True, exist_ok=True)
    return p

def save_upload(dst_path: pathlib.Path, up: UploadFile):
    with dst_path.open("wb") as out:
        shutil.copyfileobj(up.file, out)

# -------------
# app
# -------------
app = FastAPI(title="Notes Minimal Backend", version="0.0.1")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], allow_credentials=True,
    allow_methods=["*"], allow_headers=["*"],
)

@app.get("/healthz")
def healthz():
    return {"ok": True}

# 1) Upload ORIGINAL file (creates DB row)
@app.post("/files/upload")
def upload_file(original: UploadFile = File(...), user=Depends(current_user)):
    # Guard: only PDF or images
    if not (original.content_type.startswith("application/pdf") or original.content_type.startswith("image/")):
        raise HTTPException(400, "Only PDF or image files are allowed")

    fid = str(uuid.uuid4())
    folder = file_dir(user["uid"], fid)
    raw_path = folder / f"raw_{original.filename}"
    save_upload(raw_path, original)

    conn = db(); cur = conn.cursor()
    cur.execute("""
        INSERT INTO files (id, owner_id, original_name, raw_path, annotated_path, mime, size, created_at)
        VALUES (?, ?, ?, ?, NULL, ?, ?, ?)
    """, (
        fid, user["uid"], original.filename, str(raw_path),
        original.content_type, raw_path.stat().st_size,
        dt.datetime.utcnow().isoformat()
    ))
    conn.commit(); conn.close()

    return {"file_id": fid, "name": original.filename}

# 2) Upload ANNOTATED PDF (attach to existing file)
@app.post("/files/{file_id}/annotated")
def upload_annotated(file_id: str, annotated: UploadFile = File(...), user=Depends(current_user)):
    if annotated.content_type != "application/pdf":
        raise HTTPException(400, "Annotated file must be a PDF")

    conn = db(); cur = conn.cursor()
    cur.execute("SELECT id, owner_id, original_name FROM files WHERE id = ?", (file_id,))
    row = cur.fetchone()
    if not row:
        conn.close(); raise HTTPException(404, "File not found")
    if row["owner_id"] != user["uid"]:
        conn.close(); raise HTTPException(403, "Not your file")

    folder = file_dir(user["uid"], file_id)
    ann_path = folder / f"annotated_{row['original_name']}.pdf"
    save_upload(ann_path, annotated)

    cur.execute("UPDATE files SET annotated_path = ? WHERE id = ?", (str(ann_path), file_id))
    conn.commit(); conn.close()
    return {"ok": True}

# 3) List my files
@app.get("/files", response_model=list[FileBrief])
def list_files(user=Depends(current_user)):
    conn = db(); cur = conn.cursor()
    cur.execute("""
      SELECT id, original_name, annotated_path, created_at
      FROM files WHERE owner_id = ?
      ORDER BY datetime(created_at) DESC
    """, (user["uid"],))
    rows = cur.fetchall()
    conn.close()
    return [
        FileBrief(
            id=r["id"],
            name=r["original_name"],
            has_annotated=bool(r["annotated_path"]),
            created_at=r["created_at"]
        ) for r in rows
    ]

# 4) Download raw or annotated
@app.get("/files/{file_id}/download")
def download(file_id: str, kind: str = Query("raw"), user=Depends(current_user)):
    if kind not in ("raw", "annotated"):
        raise HTTPException(400, "kind must be 'raw' or 'annotated'")

    conn = db(); cur = conn.cursor()
    cur.execute("SELECT owner_id, raw_path, annotated_path, original_name FROM files WHERE id = ?", (file_id,))
    row = cur.fetchone(); conn.close()
    if not row:
        raise HTTPException(404, "File not found")
    if row["owner_id"] != user["uid"]:
        raise HTTPException(403, "Not your file")

    if kind == "raw":
        path = row["raw_path"]; filename = row["original_name"]
    else:
        if not row["annotated_path"]:
            raise HTTPException(404, "Annotated PDF not uploaded yet")
        path = row["annotated_path"]; filename = f"annotated_{row['original_name']}.pdf"

    return FileResponse(path, filename=filename)