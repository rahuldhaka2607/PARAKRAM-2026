"""Only readiness is exposed until the image analysis phase."""
import cv2
from fastapi import FastAPI

app = FastAPI(title="RoadWatch vision")


@app.get("/health")
def health() -> dict[str, str | bool]:
    return {"ready": True, "opencv": cv2.__version__, "detector_loaded": False}
