import io
import json
import os
import tempfile
import unittest
from pathlib import Path

import cv2
import numpy as np
from fastapi.testclient import TestClient

from app.analysis import dhash_hamming_distance
from app.detector import OptionalOnnxDetector
from app.main import app


def make_road_texture(seed: int = 42, size: tuple[int, int] = (720, 540), patch: bool = False) -> np.ndarray:
    rng = np.random.default_rng(seed)
    w, h = size
    base = np.full((h, w, 3), 108, dtype=np.uint8)
    # Gravel / aggregate texture across the road surface so Laplacian and ORB find crisp features
    noise = rng.integers(-35, 36, size=(h, w, 1), dtype=np.int16)
    img = np.clip(base.astype(np.int16) + noise, 0, 255).astype(np.uint8)

    # Painted lane edge & road markings (fixed high-contrast landmarks for ORB matching)
    cv2.line(img, (60, 0), (85, h), (235, 235, 225), 10)
    cv2.line(img, (w - 80, 0), (w - 60, h), (235, 215, 70), 8)
    for y in range(40, h, 90):
        cv2.rectangle(img, (150, y), (185, y + 32), (175, 175, 170), -1)
        cv2.rectangle(img, (w - 190, y + 20), (w - 155, y + 52), (75, 75, 80), -1)

    if patch:
        # Fresh darker cold-mix / asphalt patch over the central defect region
        cv2.ellipse(img, (w // 2, h // 2), (95, 65), 12, 0, 360, (42, 44, 48), -1)
        cv2.ellipse(img, (w // 2, h // 2), (95, 65), 12, 0, 360, (25, 25, 28), 3)
    else:
        # Damaged pothole / aggregate spalling cavity with sharp edge gradients
        cv2.ellipse(img, (w // 2, h // 2), (82, 54), 10, 0, 360, (52, 45, 40), -1)
        cv2.polylines(
            img,
            [np.array([[w // 2 - 70, h // 2], [w // 2 - 20, h // 2 - 35], [w // 2 + 55, h // 2 + 12], [w // 2 - 10, h // 2 + 42]])],
            True,
            (215, 200, 185),
            3,
        )
    return img


def encode_jpg(img: np.ndarray, quality: int = 92) -> bytes:
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    assert ok
    return buf.tobytes()


class VisionAnalysisTest(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)

    def test_genuine_road_photograph(self) -> None:
        raw = encode_jpg(make_road_texture())
        res = self.client.post("/analyze", files={"photo": ("road.jpg", raw, "image/jpeg")})
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["width"], 720)
        self.assertEqual(body["height"], 540)
        self.assertTrue(body["usable"])
        self.assertEqual(body["qualityStatus"], "USABLE")
        self.assertGreater(body["blurScore"], 60.0)
        self.assertFalse(body["isBlurry"])
        self.assertFalse(body["isUnderexposed"])
        self.assertFalse(body["isOverexposed"])
        self.assertFalse(body["detectorLoaded"])
        self.assertEqual(body["detectionStatus"], "UNAVAILABLE")
        self.assertIsNone(body["predictedCategory"])
        self.assertIsNone(body["confidence"])
        self.assertEqual(body["detections"], [])
        self.assertEqual(len(body["sha256"]), 64)
        self.assertEqual(len(body["dhash"]), 16)

    def test_blurry_photograph(self) -> None:
        smooth = cv2.GaussianBlur(make_road_texture(), (35, 35), 14.0)
        raw = encode_jpg(smooth)
        res = self.client.post("/analyze", files={"photo": ("blurry.jpg", raw, "image/jpeg")})
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["isBlurry"])
        self.assertFalse(body["usable"])
        self.assertEqual(body["qualityStatus"], "POOR")
        self.assertIn("Image is too blurry. Please capture another photograph.", body["recommendations"])

    def test_dark_and_overexposed_photographs(self) -> None:
        dark = np.clip(make_road_texture().astype(np.int16) - 92, 5, 32).astype(np.uint8)
        res_dark = self.client.post(
            "/analyze", files={"photo": ("dark.jpg", encode_jpg(dark), "image/jpeg")}
        )
        self.assertEqual(res_dark.status_code, 200)
        self.assertTrue(res_dark.json()["isUnderexposed"])
        self.assertFalse(res_dark.json()["usable"])

        bright = np.full((540, 720, 3), 248, dtype=np.uint8)
        res_bright = self.client.post(
            "/analyze", files={"photo": ("glare.jpg", encode_jpg(bright), "image/jpeg")}
        )
        self.assertEqual(res_bright.status_code, 200)
        self.assertTrue(res_bright.json()["isOverexposed"])
        self.assertFalse(res_bright.json()["usable"])

    def test_invalid_image_rejected(self) -> None:
        res = self.client.post(
            "/analyze", files={"photo": ("broken.jpg", b"not-an-image-bytes", "image/jpeg")}
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("Unable to decode", res.json()["detail"])

    def test_missing_model_stays_unavailable_never_fabricates(self) -> None:
        prev = os.environ.get("VISION_MODEL_PATH")
        try:
            with tempfile.TemporaryDirectory() as tmp:
                os.environ["VISION_MODEL_PATH"] = str(Path(tmp) / "missing-pothole.onnx")
                detector = OptionalOnnxDetector()
                self.assertFalse(detector.loaded)
                out = detector.detect(make_road_texture())
                self.assertFalse(out["detectorLoaded"])
                self.assertEqual(out["detectionStatus"], "UNAVAILABLE")
                self.assertIsNone(out["confidence"])
                self.assertEqual(out["detections"], [])

                # Missing or corrupt ONNX with valid manifest still safely refuses to load
                bad_onnx = Path(tmp) / "corrupt.onnx"
                bad_onnx.write_bytes(b"corrupt-weights")
                Path(tmp, "corrupt.json").write_text(
                    json.dumps(
                        {
                            "name": "TestNet",
                            "source": "internal",
                            "licence": "MIT",
                            "classes": ["Pothole"],
                            "version": "1.0.0",
                            "inferenceRequirements": "CPU",
                        }
                    ),
                    encoding="utf-8",
                )
                os.environ["VISION_MODEL_PATH"] = str(bad_onnx)
                detector_bad = OptionalOnnxDetector()
                self.assertFalse(detector_bad.loaded)
        finally:
            if prev is None:
                os.environ.pop("VISION_MODEL_PATH", None)
            else:
                os.environ["VISION_MODEL_PATH"] = prev

    def test_perceptual_dhash_reuse_detection(self) -> None:
        img = make_road_texture(seed=7)
        recompressed = cv2.resize(img, (640, 480), interpolation=cv2.INTER_AREA)
        r1 = self.client.post("/analyze", files={"photo": ("a.jpg", encode_jpg(img, 95), "image/jpeg")}).json()
        r2 = self.client.post(
            "/analyze", files={"photo": ("b.jpg", encode_jpg(recompressed, 65), "image/jpeg")}
        ).json()
        self.assertNotEqual(r1["sha256"], r2["sha256"])
        self.assertLessEqual(dhash_hamming_distance(r1["dhash"], r2["dhash"]), 4)

        distinct = np.zeros((540, 720, 3), dtype=np.uint8)
        cv2.circle(distinct, (600, 120), 90, (240, 240, 240), -1)
        cv2.rectangle(distinct, (30, 360), (280, 500), (200, 200, 200), -1)
        r3 = self.client.post("/analyze", files={"photo": ("c.jpg", encode_jpg(distinct), "image/jpeg")}).json()
        self.assertGreater(dhash_hamming_distance(r1["dhash"], r3["dhash"]), 8)

    def test_compatible_and_incompatible_comparison(self) -> None:
        before = make_road_texture(seed=101, patch=False)
        after_aligned_source = make_road_texture(seed=101, patch=True)
        # Apply a mild perspective/translation shift simulating handheld retake from similar viewpoint
        M = np.float32([[1.0, 0.02, 14.0], [-0.015, 1.0, 10.0]])
        after_shifted = cv2.warpAffine(after_aligned_source, M, (720, 540), borderMode=cv2.BORDER_REFLECT)

        comp_ok = self.client.post(
            "/compare",
            files={
                "before": ("before.jpg", encode_jpg(before), "image/jpeg"),
                "after": ("after.jpg", encode_jpg(after_shifted), "image/jpeg"),
            },
        )
        self.assertEqual(comp_ok.status_code, 200)
        ok_body = comp_ok.json()
        self.assertTrue(ok_body["aligned"])
        self.assertEqual(ok_body["alignmentStatus"], "ALIGNED")
        self.assertIsNotNone(ok_body["diffOverlayDataUrl"])
        self.assertGreater(ok_body["changedAreaPercent"], 0.5)
        self.assertIn("does not establish structural quality", ok_body["disclaimer"])

        # Completely unrelated scene / viewpoint
        unrelated = np.full((540, 720, 3), 230, dtype=np.uint8)
        cv2.putText(unrelated, "NO MATCH", (80, 260), cv2.FONT_HERSHEY_SIMPLEX, 3, (120, 120, 120), 6)
        comp_bad = self.client.post(
            "/compare",
            files={
                "before": ("before.jpg", encode_jpg(before), "image/jpeg"),
                "after": ("after.jpg", encode_jpg(unrelated), "image/jpeg"),
            },
        )
        self.assertEqual(comp_bad.status_code, 200)
        bad_body = comp_bad.json()
        self.assertFalse(bad_body["aligned"])
        self.assertIn(
            bad_body["alignmentStatus"],
            ("INCOMPATIBLE_VIEWPOINT", "INSUFFICIENT_FEATURES", "EXTREME_LIGHTING", "LOW_OVERLAP"),
        )
        self.assertIsNone(bad_body["diffOverlayDataUrl"])


if __name__ == "__main__":
    unittest.main()
