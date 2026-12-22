"""FastAPI vision microservice for genuine image quality analysis, comparison, and reuse hashing."""

from __future__ import annotations

import cv2
from fastapi import FastAPI, File, HTTPException, UploadFile

from app.analysis import InvalidImageError, analyze_image
from app.comparison import compare_photographs
from app.detector import OptionalOnnxDetector

app = FastAPI(title="RoadWatch vision")
detector = OptionalOnnxDetector()


@app.get("/health")
def health() -> dict[str, object]:
    return {
        "ready": True,
        "opencv": cv2.__version__,
        "detector_loaded": detector.loaded,
        "features": {
            "quality": True,
            "comparison": True,
            "reuse_hash": True,
        },
        "model": detector.metadata.to_dict() if detector.metadata else None,
    }


@app.post("/analyze")
async def analyze(photo: UploadFile = File(...)) -> dict[str, object]:
    raw = await photo.read()
    try:
        return analyze_image(raw, detector)
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/compare")
async def compare(
    before: UploadFile = File(...),
    after: UploadFile = File(...),
) -> dict[str, object]:
    before_raw = await before.read()
    after_raw = await after.read()
    try:
        return compare_photographs(before_raw, after_raw)
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
