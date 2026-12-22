"""OpenCV ORB feature matching, RANSAC homography alignment and honest comparison."""

from __future__ import annotations

import base64
from typing import Any

import cv2
import numpy as np

from app.analysis import decode_image

HONEST_LIMITATION_DISCLAIMER = (
    "Visual comparison checks surface appearance differences only and does not establish "
    "structural quality, pothole depth, material strength, compaction, or fraud."
)


def _resize_for_alignment(img: np.ndarray, max_dim: int = 960) -> np.ndarray:
    h, w = img.shape[:2]
    scale = min(1.0, float(max_dim) / float(max(w, h)))
    if scale >= 0.999:
        return img
    return cv2.resize(
        img,
        (max(1, int(round(w * scale))), max(1, int(round(h * scale)))),
        interpolation=cv2.INTER_AREA,
    )


def compare_photographs(before_raw: bytes, after_raw: bytes) -> dict[str, Any]:
    before_full = decode_image(before_raw, label="before image")
    after_full = decode_image(after_raw, label="after image")

    before = _resize_for_alignment(before_full)
    after = _resize_for_alignment(after_full)
    bh, bw = before.shape[:2]

    gray_before = cv2.cvtColor(before, cv2.COLOR_BGR2GRAY)
    gray_after = cv2.cvtColor(after, cv2.COLOR_BGR2GRAY)
    brightness_delta = abs(float(np.mean(gray_before)) - float(np.mean(gray_after)))

    if brightness_delta > 95.0:
        return {
            "aligned": False,
            "alignmentStatus": "EXTREME_LIGHTING",
            "compatibilityNote": (
                f"Lighting conditions differ sharply between photographs (mean brightness gap "
                f"{brightness_delta:.0f}/255). Automatic alignment is disabled; use manual slider or side-by-side comparison."
            ),
            "disclaimer": HONEST_LIMITATION_DISCLAIMER,
            "changedAreaPercent": None,
            "diffOverlayDataUrl": None,
            "metrics": {
                "goodMatches": 0,
                "inliers": 0,
                "inlierRatio": 0.0,
                "brightnessDelta": round(brightness_delta, 1),
                "overlapPercent": 0.0,
            },
        }

    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    eq_before = clahe.apply(gray_before)
    eq_after = clahe.apply(gray_after)

    orb = cv2.ORB_create(nfeatures=1200)
    kp1, des1 = orb.detectAndCompute(eq_before, None)
    kp2, des2 = orb.detectAndCompute(eq_after, None)

    if des1 is None or des2 is None or len(kp1) < 12 or len(kp2) < 12:
        return {
            "aligned": False,
            "alignmentStatus": "INSUFFICIENT_FEATURES",
            "compatibilityNote": (
                "Too few matching surface landmarks to align photographs reliably. "
                "Compare manually with the slider or side-by-side view."
            ),
            "disclaimer": HONEST_LIMITATION_DISCLAIMER,
            "changedAreaPercent": None,
            "diffOverlayDataUrl": None,
            "metrics": {
                "goodMatches": 0,
                "inliers": 0,
                "inlierRatio": 0.0,
                "brightnessDelta": round(brightness_delta, 1),
                "overlapPercent": 0.0,
            },
        }

    matcher = cv2.BFMatcher(cv2.NORM_HAMMING)
    raw_matches = matcher.knnMatch(des2, des1, k=2)
    good_matches = []
    for pair in raw_matches:
        if len(pair) == 2:
            m, n = pair
            if m.distance < 0.76 * n.distance:
                good_matches.append(m)

    if len(good_matches) < 12:
        return {
            "aligned": False,
            "alignmentStatus": "INCOMPATIBLE_VIEWPOINT",
            "compatibilityNote": (
                f"Viewpoints or surface texture do not share enough matching keypoints "
                f"({len(good_matches)} found, at least 12 needed) for geometric alignment. "
                "Use manual slider or side-by-side comparison."
            ),
            "disclaimer": HONEST_LIMITATION_DISCLAIMER,
            "changedAreaPercent": None,
            "diffOverlayDataUrl": None,
            "metrics": {
                "goodMatches": len(good_matches),
                "inliers": 0,
                "inlierRatio": 0.0,
                "brightnessDelta": round(brightness_delta, 1),
                "overlapPercent": 0.0,
            },
        }

    src_pts = np.float32([kp2[m.queryIdx].pt for m in good_matches]).reshape(-1, 1, 2)
    dst_pts = np.float32([kp1[m.trainIdx].pt for m in good_matches]).reshape(-1, 1, 2)

    H, mask = cv2.findHomography(src_pts, dst_pts, cv2.RANSAC, 5.0)
    inliers = int(mask.sum()) if mask is not None else 0
    inlier_ratio = float(inliers) / float(len(good_matches))

    homography_valid = False
    if H is not None and inliers >= 10 and inlier_ratio >= 0.25:
        det = float(np.linalg.det(H[:2, :2]))
        persp_ok = abs(float(H[2, 0])) < 0.0025 and abs(float(H[2, 1])) < 0.0025
        homography_valid = (0.25 <= det <= 4.0) and persp_ok

    if not homography_valid or H is None:
        return {
            "aligned": False,
            "alignmentStatus": "INCOMPATIBLE_VIEWPOINT",
            "compatibilityNote": (
                "Camera angles or distances differ too strongly to form a reliable planar projection "
                f"({inliers} geometric inliers out of {len(good_matches)} matches). Use manual comparison instead."
            ),
            "disclaimer": HONEST_LIMITATION_DISCLAIMER,
            "changedAreaPercent": None,
            "diffOverlayDataUrl": None,
            "metrics": {
                "goodMatches": len(good_matches),
                "inliers": inliers,
                "inlierRatio": round(inlier_ratio, 3),
                "brightnessDelta": round(brightness_delta, 1),
                "overlapPercent": 0.0,
            },
        }

    warped_after = cv2.warpPerspective(after, H, (bw, bh))
    ones = np.full((after.shape[0], after.shape[1]), 255, dtype=np.uint8)
    valid_mask = cv2.warpPerspective(ones, H, (bw, bh)) > 0
    overlap_ratio = float(np.mean(valid_mask))

    if overlap_ratio < 0.35:
        return {
            "aligned": False,
            "alignmentStatus": "LOW_OVERLAP",
            "compatibilityNote": (
                f"Aligned overlapping road area is only {overlap_ratio * 100:.0f}%, which is too small "
                "for reliable automated change highlighting. Compare manually side by side."
            ),
            "disclaimer": HONEST_LIMITATION_DISCLAIMER,
            "changedAreaPercent": None,
            "diffOverlayDataUrl": None,
            "metrics": {
                "goodMatches": len(good_matches),
                "inliers": inliers,
                "inlierRatio": round(inlier_ratio, 3),
                "brightnessDelta": round(brightness_delta, 1),
                "overlapPercent": round(overlap_ratio * 100.0, 1),
            },
        }

    # Equalize local luminance lightly inside the overlapping frame before differencing
    # so uniform exposure drift does not flood visual change highlights.
    lab_b = cv2.cvtColor(before, cv2.COLOR_BGR2LAB)
    lab_a = cv2.cvtColor(warped_after, cv2.COLOR_BGR2LAB)
    lb = lab_b[:, :, 0].astype(np.float32)
    la = lab_a[:, :, 0].astype(np.float32)
    mean_b = float(np.mean(lb[valid_mask]))
    mean_a = float(np.mean(la[valid_mask]))
    if abs(mean_a) > 1e-3:
        la_adj = np.clip(la + (mean_b - mean_a), 0, 255)
    else:
        la_adj = la

    diff = np.abs(cv2.GaussianBlur(lb, (5, 5), 0) - cv2.GaussianBlur(la_adj, (5, 5), 0))
    chroma_diff = np.abs(
        cv2.GaussianBlur(lab_b[:, :, 1].astype(np.float32), (5, 5), 0)
        - cv2.GaussianBlur(lab_a[:, :, 1].astype(np.float32), (5, 5), 0)
    ) + np.abs(
        cv2.GaussianBlur(lab_b[:, :, 2].astype(np.float32), (5, 5), 0)
        - cv2.GaussianBlur(lab_a[:, :, 2].astype(np.float32), (5, 5), 0)
    )
    combined = (0.75 * diff + 0.5 * chroma_diff) * valid_mask.astype(np.float32)
    change_mask = combined > 24.0

    # Morphological cleanup to remove isolated JPEG compression speckles
    kernel = np.ones((5, 5), dtype=np.uint8)
    clean_mask = cv2.morphologyEx(change_mask.astype(np.uint8), cv2.MORPH_OPEN, kernel)
    clean_mask = cv2.dilate(clean_mask, kernel, iterations=1)
    overlap_pixels = max(1, int(np.sum(valid_mask)))
    changed_percent = float(np.sum((clean_mask > 0) & valid_mask)) / float(overlap_pixels) * 100.0

    overlay = warped_after.copy()
    highlight = warped_after.copy()
    highlight[clean_mask > 0] = (45, 75, 235)  # High-contrast coral-red BGR highlight
    cv2.addWeighted(highlight, 0.52, overlay, 0.48, 0, overlay)

    ok, encoded = cv2.imencode(".jpg", overlay, [int(cv2.IMWRITE_JPEG_QUALITY), 86])
    data_url = (
        "data:image/jpeg;base64," + base64.b64encode(encoded.tobytes()).decode("ascii")
        if ok
        else None
    )

    return {
        "aligned": True,
        "alignmentStatus": "ALIGNED",
        "compatibilityNote": (
            f"Geometric alignment succeeded ({inliers} matched inliers, {overlap_ratio * 100:.0f}% overlap). "
            f"Highlighted areas show {changed_percent:.1f}% visible surface appearance change."
        ),
        "disclaimer": HONEST_LIMITATION_DISCLAIMER,
        "changedAreaPercent": round(changed_percent, 1),
        "diffOverlayDataUrl": data_url,
        "metrics": {
            "goodMatches": len(good_matches),
            "inliers": inliers,
            "inlierRatio": round(inlier_ratio, 3),
            "brightnessDelta": round(brightness_delta, 1),
            "overlapPercent": round(overlap_ratio * 100.0, 1),
        },
    }
