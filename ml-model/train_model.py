import json
import os
import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, root_mean_squared_error
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_PATH = os.path.abspath(os.path.join(BASE_DIR, "..", "datasets", "price_history.csv"))
MODEL_PATH = os.path.join(BASE_DIR, "price_model.pkl")
METRICS_PATH = os.path.join(BASE_DIR, "model_metrics.json")

FEATURE_COLUMNS = [
    "product",
    "store",
    "day",
    "month",
    "day_of_week",
    "previous_price",
    "average_price",
]


def build_features(df: pd.DataFrame) -> pd.DataFrame:
    data = df.copy()
    data["date"] = pd.to_datetime(data["date"])
    data = data.sort_values(["product", "store", "date"]).reset_index(drop=True)

    # Date features
    data["day"] = data["date"].dt.day
    data["month"] = data["date"].dt.month
    data["day_of_week"] = data["date"].dt.day_of_week

    # Strictly backward-looking historical features (no future leakage)
    grouped = data.groupby(["product", "store"])["price"]
    data["previous_price"] = grouped.shift(1)
    data["average_price"] = grouped.transform(
        lambda s: s.shift(1).rolling(7, min_periods=1).mean()
    )

    data = data.dropna(subset=["previous_price", "average_price"]).reset_index(drop=True)
    return data


def create_pipeline() -> Pipeline:
    preprocessor = ColumnTransformer(
        transformers=[
            ("cat", OneHotEncoder(handle_unknown="ignore"), ["product", "store"]),
            ("num", "passthrough", ["day", "month", "day_of_week", "previous_price", "average_price"]),
        ]
    )
    return Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            ("regressor", RandomForestRegressor(n_estimators=160, max_depth=16, random_state=42, n_jobs=-1)),
        ]
    )


def train_and_evaluate() -> dict:
    raw = pd.read_csv(DATASET_PATH)
    data = build_features(raw)

    # Chronological 80/20 split by unique dates so evaluation never leaks future observations
    unique_dates = np.sort(data["date"].unique())
    split_idx = max(1, int(len(unique_dates) * 0.8))
    cutoff_date = unique_dates[split_idx]

    train_df = data[data["date"] < cutoff_date]
    test_df = data[data["date"] >= cutoff_date]

    X_train = train_df[FEATURE_COLUMNS]
    y_train = train_df["price"]
    X_test = test_df[FEATURE_COLUMNS]
    y_test = test_df["price"]

    eval_model = create_pipeline()
    eval_model.fit(X_train, y_train)
    preds = eval_model.predict(X_test)

    rf_mae = float(mean_absolute_error(y_test, preds))
    rf_rmse = float(root_mean_squared_error(y_test, preds))

    # Last-known-price baseline on the exact same test dates
    baseline_preds = test_df["previous_price"]
    baseline_mae = float(mean_absolute_error(y_test, baseline_preds))
    baseline_rmse = float(root_mean_squared_error(y_test, baseline_preds))

    # Fit final production model on all valid observations
    final_model = create_pipeline()
    final_model.fit(data[FEATURE_COLUMNS], data["price"])
    joblib.dump(final_model, MODEL_PATH)

    metrics = {
        "algorithm": "RandomForestRegressor",
        "total_observations": int(len(data)),
        "train_observations": int(len(train_df)),
        "test_observations": int(len(test_df)),
        "cutoff_date": pd.Timestamp(cutoff_date).strftime("%Y-%m-%d"),
        "random_forest_mae": round(rf_mae, 4),
        "random_forest_rmse": round(rf_rmse, 4),
        "baseline_last_price_mae": round(baseline_mae, 4),
        "baseline_last_price_rmse": round(baseline_rmse, 4),
        "beats_baseline_mae": bool(rf_mae <= baseline_mae),
        "products_count": int(data["product"].nunique()),
        "stores_count": int(data["store"].nunique()),
        "note": "Evaluated chronologically on later dates against a last-known-price baseline using sample data."
    }

    with open(METRICS_PATH, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    return metrics


if __name__ == "__main__":
    result = train_and_evaluate()
    print("Model saved to:", MODEL_PATH)
    print(json.dumps(result, indent=2))
