import unittest
from fastapi.testclient import TestClient

from predict_api import app


class MlApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_health_endpoint(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertTrue(data["model_loaded"])
        self.assertIn("random_forest_mae", data["metrics"])

    def test_single_predict(self):
        res = self.client.post(
            "/predict",
            json={
                "product": "Tata Sampann Toor Dal (1 kg)",
                "store": "DMart",
                "day": 19,
                "month": 12,
                "day_of_week": 5,
                "previous_price": 165.0,
                "average_price": 164.5,
            },
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertGreater(data["predicted_price"], 100)
        self.assertLess(data["predicted_price"], 220)

    def test_7_and_30_day_forecasts_distinguish_pack_sizes(self):
        res_1kg = self.client.post(
            "/forecast",
            json={
                "product": "Tata Sampann Toor Dal (1 kg)",
                "store": "DMart",
                "start_date": "2026-12-19",
                "horizon_days": 7,
                "recent_prices": [164, 165, 166, 165, 164, 165, 165],
            },
        )
        self.assertEqual(res_1kg.status_code, 200)
        d1 = res_1kg.json()
        self.assertEqual(len(d1["predictions"]), 7)

        res_500g = self.client.post(
            "/forecast",
            json={
                "product": "Tata Sampann Toor Dal (500 g)",
                "store": "DMart",
                "start_date": "2026-12-19",
                "horizon_days": 30,
                "recent_prices": [85, 86, 85, 86, 87, 86, 86],
            },
        )
        self.assertEqual(res_500g.status_code, 200)
        d500 = res_500g.json()
        self.assertEqual(len(d500["predictions"]), 30)
        self.assertLess(d500["summary"]["avg_predicted"], d1["summary"]["avg_predicted"])


if __name__ == "__main__":
    unittest.main()
