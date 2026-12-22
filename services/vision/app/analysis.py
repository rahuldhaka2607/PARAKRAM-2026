"""Genuine OpenCV image quality measurements and perceptual reuse hashing."""

from __future__ import annotations

import hashlib
from typing import Any

import cv2
import numpy as np

from app.detector import OptionalOnnxDetector

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_DIMENSION = 6000
MAX_PIXELS = 24_000_000


class InvalidImageError(ValueError):
    """Raised when uploaded bytes cannot be decoded into a safe image."""


def decode_image(raw: bytes, label: str = "image") -> np.ndarray:
    if not raw:
        raise InvalidImageError(f"Empty {label} file.")
    if len(raw) > MAX_IMAGE_BYTES:
        raise InvalidImageError(f"Uploaded {label} exceeds the 10 MB limit.")

    buf = np.frombuffer(raw, dtype=np.uint8)
    image = cv2.imdecode(buf, cv2.IMREAD_COLOR)
    if image is None or image.size == 0:
        raise InvalidImageError(
            f"Unable to decode {label}. Please upload a valid JPG, PNG, or WebP photograph."
        )

    h, w = image.shape[:2]
    if w <= 0 or h <= 0 or w > MAX_DIMENSION or h > MAX_DIMENSION or (w * h) > MAX_PIXELS:
        raise InvalidImageError(
            f"{label.capitalize()} dimensions ({w}x{h}) exceed supported limits (max 24 MP / 6000px)."
        )
    return image


def compute_dhash(gray: np.ndarray) -> str:
    """Compute a 64-bit difference hash (16 hex characters) for reuse checks."""
    resized = cv2.resize(gray, (9, 8), interpolation=cv2.INTER_AREA)
    diff = resized[:, 1:] > resized[:, :-1]
    bits = 0
    for val in diff.flatten():
        bits = (bits << 1) | (1 if bool(val) else 0)
    return f"{bits:016x}"


def dhash_hamming_distance(a: str, b: str) -> int:
    if len(a) != 16 or len(b) != 16:
        return 64
    return (int(a, 16) ^ int(b, 16)).bit_count()


def analyze_image(raw: bytes, detector: OptionalOnnxDetector) -> dict[str, Any]:
    image = decode_image(raw, label="photo")
    h, w = image.shape[:2]
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    # Compute Laplacian variance on a capped analysis width so resolution scaling
    # does not artificially inflate noise/blur scores across 48MP vs 640px photos.
    analysis_gray = gray
    if max(w, h) > 1280:
        scale = 1280.0 / float(max(w, h))
        analysis_gray = cv2.resize(
            gray,
            (max(1, int(round(w * scale))), max(1, int(round(h * scale)))),
            interpolation=cv2.INTER_AREA,
        )

    blur_score = float(cv2.Laplacian(analysis_gray, cv2.CV_64F).var())
    brightness = float(np.mean(gray))
    contrast = float(np.std(gray))
    overexposed_ratio = float(np.mean(gray >= 245))
    underexposed_ratio = float(np.mean(gray <= 20))

    too_low_resolution = min(w, h) < 320 or (w * h) < 160_000
    is_blurry = blur_score < 60.0
    is_underexposed = brightness < 45.0 or underexposed_ratio > 0.55
    is_overexposed = brightness > 215.0 or overexposed_ratio > 0.45
    is_low_contrast = contrast < 22.0

    recommendations: list[str] = []
    if is_blurry:
        recommendations.append("Image is too blurry. Please capture another photograph.")
    if is_underexposed:
        recommendations.append(
            "Image is too dark (underexposed). Capture in clearer lighting or away from deep shadow."
        )
    if is_overexposed:
        recommendations.append(
            "Image is overexposed (glare or bright washout). Reduce direct glare and capture again."
        )
    if is_low_contrast:
        recommendations.append(
            "Image contrast is low, which makes cracks and surface edges harder to distinguish."
        )
    if too_low_resolution:
        recommendations.append(
            f"Image resolution ({w}x{h}) is too low. Use a clearer photo of at least 320px width and height."
        )

    usable = not (is_blurry or is_underexposed or is_overexposed or too_low_resolution)
    if not usable:
        quality_status = "POOR"
    elif is_low_contrast:
        quality_status = "CAUTION"
    else:
        quality_status = "USABLE"
        recommendations.append("Image quality is clear and suitable for inspection review.")

    sha256_hex = hashlib.sha256(raw).hexdigest()
    dhash_hex = compute_dhash(gray)

    detection = detector.detect(image)

    return {
        "width": int(w),
        "height": int(h),
        "megapixels": round((w * h) / 1_000_000.0, 2),
        "blurScore": round(blur_score, 2),
        "brightness": round(brightness, 2),
        "contrast": round(contrast, 2),
        "overexposedRatio": round(overexposed_ratio, 4),
        "underexposedRatio": round(underexposed_ratio, 4),
        "isBlurry": bool(is_blurry),
        "isOverexposed": bool(is_overexposed),
        "isUnderexposed": bool(is_underexposed),
        "isLowContrast": bool(is_low_contrast),
        "tooLowResolution": bool(too_low_resolution),
        "usable": bool(usable),
        "qualityStatus": quality_status,
        "recommendations": recommendations,
        "sha256": sha256_hex,
        "dhash": dhash_hex,
        **detection,
    }
