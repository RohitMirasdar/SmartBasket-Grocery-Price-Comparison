import json
import os
from datetime import datetime, timedelta
from typing import List

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "price_model.pkl")
METRICS_PATH = os.path.join(BASE_DIR, "model_metrics.json")

app = FastAPI(
    title="Grocery Price Prediction API",
    description="Random Forest Regression service for 7-day and 30-day iterative grocery price estimates.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def load_artifacts():
    if not os.path.exists(MODEL_PATH):
        raise RuntimeError("Model file price_model.pkl not found. Run train_model.py first.")
    loaded_model = joblib.load(MODEL_PATH)
    loaded_metrics = {}
    if os.path.exists(METRICS_PATH):
        with open(METRICS_PATH, "r", encoding="utf-8") as f:
            loaded_metrics = json.load(f)
    return loaded_model, loaded_metrics


model, model_metrics = load_artifacts()


class PriceInput(BaseModel):
    product: str
    store: str
    day: int = Field(..., ge=1, le=31)
    month: int = Field(..., ge=1, le=12)
    day_of_week: int = Field(..., ge=0, le=6)
    previous_price: float = Field(..., gt=0)
    average_price: float = Field(..., gt=0)


class ForecastRequest(BaseModel):
    product: str
    store: str
    start_date: str
    horizon_days: int = Field(7, ge=1, le=30)
    recent_prices: List[float] = Field(..., min_length=1)


@app.get("/")
def root():
    return {"message": "Grocery Price Prediction ML API Running"}


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_loaded": model is not None,
        "metrics": model_metrics,
    }


@app.post("/predict")
def predict_price(data: PriceInput):
    input_df = pd.DataFrame(
        [
            {
                "product": data.product,
                "store": data.store,
                "day": data.day,
                "month": data.month,
                "day_of_week": data.day_of_week,
                "previous_price": data.previous_price,
                "average_price": data.average_price,
            }
        ]
    )
    predicted = float(model.predict(input_df)[0])
    return {
        "product": data.product,
        "store": data.store,
        "predicted_price": round(predicted, 2),
        "disclaimer": "Statistical estimate based on historical price records, not a guaranteed retail price.",
    }


@app.post("/forecast")
def forecast_prices(req: ForecastRequest):
    try:
        current_date = datetime.strptime(req.start_date, "%Y-%m-%d").date()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="start_date must be in YYYY-MM-DD format.") from exc

    window = [float(p) for p in req.recent_prices if p > 0]
    if not window:
        raise HTTPException(status_code=400, detail="recent_prices must contain positive numbers.")

    initial_price = window[-1]
    predictions = []

    for step in range(1, req.horizon_days + 1):
        prev_price = window[-1]
        avg_price = sum(window[-7:]) / len(window[-7:])

        row_df = pd.DataFrame(
            [
                {
                    "product": req.product,
                    "store": req.store,
                    "day": current_date.day,
                    "month": current_date.month,
                    "day_of_week": current_date.weekday(),
                    "previous_price": prev_price,
                    "average_price": avg_price,
                }
            ]
        )
        predicted = max(1.0, round(float(model.predict(row_df)[0]), 2))

        predictions.append(
            {
                "date": current_date.isoformat(),
                "day_index": step,
                "predicted_price": predicted,
                "previous_price_input": round(prev_price, 2),
                "rolling_7d_avg_input": round(avg_price, 2),
            }
        )

        # Iterative step: append predicted price so next day uses only prior estimates
        window.append(predicted)
        current_date = current_date + timedelta(days=1)

    pred_values = [p["predicted_price"] for p in predictions]
    end_price = pred_values[-1]
    change_pct = round(((end_price - initial_price) / initial_price) * 100, 2) if initial_price > 0 else 0.0

    return {
        "product": req.product,
        "store": req.store,
        "horizon_days": req.horizon_days,
        "predictions": predictions,
        "summary": {
            "min_predicted": round(min(pred_values), 2),
            "max_predicted": round(max(pred_values), 2),
            "avg_predicted": round(sum(pred_values) / len(pred_values), 2),
            "end_predicted": end_price,
            "expected_change_percent": change_pct,
        },
        "metrics": model_metrics,
        "disclaimer": "7-day and 30-day forecasts are iterative Random Forest estimates, not guaranteed future store prices.",
    }
