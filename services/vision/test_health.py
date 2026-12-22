import unittest
from fastapi.testclient import TestClient
from app.main import app


class HealthTest(unittest.TestCase):
    def test_no_prediction_for_health_check(self):
        response = TestClient(app).get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["detector_loaded"])
        self.assertTrue(response.json()["opencv"])
        self.assertNotIn("confidence", response.json())
