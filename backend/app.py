import base64
import os
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path

import cv2
import numpy as np
from fastapi import APIRouter, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from predict import FloodPredictor

HERE = Path(__file__).resolve().parent
SPECS = {"m4": "app_spec.json", "m2": "app_spec_m2.json"}
MODEL_NAME = os.getenv("FLOODIX_MODEL", "m4")
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_MASK_SIDE = 1024    # mask ke frontend maksimal segini piksel sisi panjang
MAX_OVERLAY_SIDE = 1024

state = {}
infer_lock = threading.Lock()   # satu inferensi dalam satu waktu


@asynccontextmanager
async def lifespan(app: FastAPI):
    state["fp"] = FloodPredictor(HERE / SPECS[MODEL_NAME])
    yield
    state.clear()


app = FastAPI(title="Floodix API", lifespan=lifespan)
router = APIRouter(prefix="/api")

origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=os.getenv("CORS_ORIGIN_REGEX") or None,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["*"],
)

def decode_image(data: bytes) -> np.ndarray:
    bgr = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if bgr is None:
        raise HTTPException(400, "File bukan gambar yang valid (pakai JPG/PNG).")
    return cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)

# def mask_to_data_url(mask: np.ndarray) -> str:
#     h, w = mask.shape
#     s = MAX_MASK_SIDE / max(h, w)
#     if s < 1:
#         mask = cv2.resize(mask.astype(np.uint8), (round(w * s), round(h * s)),
#                           interpolation=cv2.INTER_NEAREST).astype(bool)
#     rgba = np.zeros((*mask.shape, 4), np.uint8)
#     rgba[mask] = (0, 120, 255, 140)
#     ok, buf = cv2.imencode(".png", cv2.cvtColor(rgba, cv2.COLOR_RGBA2BGRA))
#     if not ok:
#         raise HTTPException(500, "Gagal membuat mask PNG.")
#     return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode()

def make_overlay_data_url(img_rgb: np.ndarray, mask: np.ndarray,
                          alpha: float = 0.45, color=(0, 120, 255)) -> str:
    h, w = mask.shape
    s = min(1.0, MAX_OVERLAY_SIDE / max(h, w))
    if s < 1:
        size = (round(w * s), round(h * s))
        img_rgb = cv2.resize(img_rgb, size, interpolation=cv2.INTER_AREA)
        mask = cv2.resize(mask.astype(np.uint8), size, interpolation=cv2.INTER_NEAREST).astype(bool)
    out = img_rgb.copy()
    out[mask] = (img_rgb[mask].astype(np.float32) * (1 - alpha)
                 + np.array(color, np.float32) * alpha).astype(np.uint8)
    ok, buf = cv2.imencode(".png", cv2.cvtColor(out, cv2.COLOR_RGB2BGR),
                           [cv2.IMWRITE_PNG_COMPRESSION, 3])
    if not ok:
        raise HTTPException(500, "Gagal memuat overlay.")
    return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode()


@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL_NAME, "loaded": "fp" in state}


@router.post("/predict")
def predict(photo: UploadFile = File(...)):
    data = photo.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Ukuran foto maksimal 10 MB.")
    img = decode_image(data)

    t0 = time.perf_counter()
    with infer_lock:
        out = state["fp"].predict(img, with_attention=False)
    ms = (time.perf_counter() - t0) * 1000

    return {
        "overlay_data_url": make_overlay_data_url(img, out["mask"]),
        "flood_percentage": round(out["flood_percent"], 2),
        "is_low_light": bool(out["is_dark"]),
        "confidence": round(out["confidence"], 4),
        "brightness": round(out["brightness"], 1),
        "warning": out["warning"],
        "model": MODEL_NAME,
        "inference_ms": round(ms, 1),
    }

app.include_router(router)