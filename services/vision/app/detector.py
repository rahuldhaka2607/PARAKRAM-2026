"""Optional CPU-runnable ONNX pothole/road-damage detector.

Never fabricates predictions, bounding boxes, or confidence scores. If no
verified weights and metadata manifest are configured, `detector.loaded` is
False and `detect(...)` returns an explicit unavailable result.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import cv2
import numpy as np


CATEGORY_MAP = {
    "pothole": "Pothole",
    "potholes": "Pothole",
    "crack": "Surface cracking",
    "cracks": "Surface cracking",
    "alligator crack": "Surface cracking",
    "longitudinal crack": "Surface cracking",
    "transverse crack": "Surface cracking",
    "surface cracking": "Surface cracking",
    "waterlogging": "Waterlogging",
    "broken edge": "Broken edge",
}


@dataclass(frozen=True)
class ModelMetadata:
    name: str
    source: str
    licence: str
    classes: list[str]
    version: str
    inference_requirements: str
    input_size: int = 640
    confidence_threshold: float = 0.35
    nms_threshold: float = 0.45

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "source": self.source,
            "licence": self.licence,
            "classes": self.classes,
            "version": self.version,
            "inferenceRequirements": self.inference_requirements,
            "inputSize": self.input_size,
        }


class OptionalOnnxDetector:
    def __init__(self) -> None:
        self.net: cv2.dnn.Net | None = None
        self.metadata: ModelMetadata | None = None
        self.unavailable_reason: str = (
            "Detection unavailable: no validated road-damage ONNX weights configured."
        )
        self.reload()

    @property
    def loaded(self) -> bool:
        return self.net is not None and self.metadata is not None

    def reload(self) -> None:
        self.net = None
        self.metadata = None
        model_path_raw = os.getenv("VISION_MODEL_PATH", "").strip()
        if not model_path_raw:
            self.unavailable_reason = (
                "Detection unavailable: no validated road-damage model weights configured. "
                "Manual damage selection remains active."
            )
            return

        model_path = Path(model_path_raw)
        if not model_path.is_file():
            self.unavailable_reason = (
                f"Detection unavailable: configured model file not found ({model_path.name})."
            )
            return

        manifest_raw = os.getenv("VISION_MODEL_MANIFEST", "").strip()
        manifest_path = Path(manifest_raw) if manifest_raw else model_path.with_suffix(".json")
        if not manifest_path.is_file():
            self.unavailable_reason = (
                "Detection unavailable: model verification manifest (.json with source, licence, "
                "classes, version, and inferenceRequirements) is missing."
            )
            return

        try:
            raw_meta = json.loads(manifest_path.read_text(encoding="utf-8"))
            required = ("name", "source", "licence", "classes", "version", "inferenceRequirements")
            for key in required:
                if not raw_meta.get(key):
                    raise ValueError(f"Missing required manifest field: {key}")
            classes = [str(c) for c in raw_meta["classes"]]
            if not classes:
                raise ValueError("Manifest classes cannot be empty")
            meta = ModelMetadata(
                name=str(raw_meta["name"]),
                source=str(raw_meta["source"]),
                licence=str(raw_meta["licence"]),
                classes=classes,
                version=str(raw_meta["version"]),
                inference_requirements=str(raw_meta["inferenceRequirements"]),
                input_size=int(raw_meta.get("inputSize", 640)),
                confidence_threshold=float(raw_meta.get("confidenceThreshold", 0.35)),
                nms_threshold=float(raw_meta.get("nmsThreshold", 0.45)),
            )
            net = cv2.dnn.readNetFromONNX(str(model_path))
            net.setPreferableBackend(cv2.dnn.DNN_BACKEND_OPENCV)
            net.setPreferableTarget(cv2.dnn.DNN_TARGET_CPU)
            self.net = net
            self.metadata = meta
            self.unavailable_reason = ""
        except Exception as exc:
            self.net = None
            self.metadata = None
            self.unavailable_reason = f"Detection unavailable: failed to load ONNX model ({exc})."

    def detect(self, image_bgr: np.ndarray) -> dict[str, Any]:
        if not self.loaded or self.net is None or self.metadata is None:
            return {
                "detectorLoaded": False,
                "detectionStatus": "UNAVAILABLE",
                "predictedCategory": None,
                "confidence": None,
                "detections": [],
                "modelVersion": None,
                "modelInfo": None,
                "detectionMessage": self.unavailable_reason,
            }

        meta = self.metadata
        h, w = image_bgr.shape[:2]
        size = meta.input_size
        scale = min(size / w, size / h)
        new_w, new_h = int(round(w * scale)), int(round(h * scale))
        resized = cv2.resize(image_bgr, (new_w, new_h), interpolation=cv2.INTER_LINEAR)
        canvas = np.full((size, size, 3), 114, dtype=np.uint8)
        pad_x = (size - new_w) // 2
        pad_y = (size - new_h) // 2
        canvas[pad_y : pad_y + new_h, pad_x : pad_x + new_w] = resized

        blob = cv2.dnn.blobFromImage(canvas, scalefactor=1.0 / 255.0, size=(size, size), swapRB=True)
        self.net.setInput(blob)
        outputs = self.net.forward()
        pred = np.asarray(outputs)
        if pred.ndim == 3:
            pred = pred[0]

        num_classes = len(meta.classes)
        # Support YOLOv8/YOLO11 (4+C, N) as well as YOLOv5/end2end (N, 4+C or N, 5+C or N, 6)
        boxes_xywh: list[list[float]] = []
        scores: list[float] = []
        class_ids: list[int] = []

        if pred.ndim == 2 and pred.shape[1] == 6:
            # Post-NMS ONNX export [x1, y1, x2, y2, score, cls]
            for row in pred:
                conf = float(row[4])
                if conf < meta.confidence_threshold:
                    continue
                cls_id = int(row[5])
                if not (0 <= cls_id < num_classes):
                    continue
                x1, y1, x2, y2 = [float(v) for v in row[:4]]
                boxes_xywh.append([x1, y1, max(1.0, x2 - x1), max(1.0, y2 - y1)])
                scores.append(conf)
                class_ids.append(cls_id)
        elif pred.ndim == 2:
            if pred.shape[0] == 4 + num_classes and pred.shape[1] > pred.shape[0]:
                pred = pred.T
            for row in pred:
                if row.shape[0] == 4 + num_classes:
                    cls_scores = row[4:]
                    cls_id = int(np.argmax(cls_scores))
                    conf = float(cls_scores[cls_id])
                elif row.shape[0] == 5 + num_classes:
                    obj_conf = float(row[4])
                    cls_scores = row[5:]
                    cls_id = int(np.argmax(cls_scores))
                    conf = obj_conf * float(cls_scores[cls_id])
                else:
                    continue
                if conf < meta.confidence_threshold or cls_id >= num_classes:
                    continue
                cx, cy, bw, bh = [float(v) for v in row[:4]]
                boxes_xywh.append([cx - bw / 2.0, cy - bh / 2.0, bw, bh])
                scores.append(conf)
                class_ids.append(cls_id)

        detections: list[dict[str, Any]] = []
        if boxes_xywh:
            indices = cv2.dnn.NMSBoxes(
                boxes_xywh, scores, meta.confidence_threshold, meta.nms_threshold
            )
            flat = np.asarray(indices).flatten().tolist() if len(indices) > 0 else []
            for idx in flat:
                bx, by, bw, bh = boxes_xywh[idx]
                x1 = max(0.0, min(float(w), (bx - pad_x) / scale))
                y1 = max(0.0, min(float(h), (by - pad_y) / scale))
                x2 = max(0.0, min(float(w), (bx + bw - pad_x) / scale))
                y2 = max(0.0, min(float(h), (by + bh - pad_y) / scale))
                if x2 <= x1 or y2 <= y1:
                    continue
                raw_label = meta.classes[class_ids[idx]]
                mapped = CATEGORY_MAP.get(raw_label.strip().lower(), "Other")
                detections.append(
                    {
                        "x": round(x1, 1),
                        "y": round(y1, 1),
                        "width": round(x2 - x1, 1),
                        "height": round(y2 - y1, 1),
                        "xNorm": round(x1 / w, 4),
                        "yNorm": round(y1 / h, 4),
                        "widthNorm": round((x2 - x1) / w, 4),
                        "heightNorm": round((y2 - y1) / h, 4),
                        "label": raw_label,
                        "mappedCategory": mapped,
                        "confidence": round(float(scores[idx]), 4),
                    }
                )

        detections.sort(key=lambda d: d["confidence"], reverse=True)
        top = detections[0] if detections else None
        return {
            "detectorLoaded": True,
            "detectionStatus": "DETECTED" if top else "NO_DETECTION",
            "predictedCategory": top["mappedCategory"] if top else None,
            "confidence": top["confidence"] if top else None,
            "detections": detections,
            "modelVersion": meta.version,
            "modelInfo": meta.to_dict(),
            "detectionMessage": (
                f"Detected {len(detections)} candidate region(s) ({meta.name} v{meta.version})."
                if detections
                else f"Model ({meta.name} v{meta.version}) found no road damage above threshold."
            ),
        }
