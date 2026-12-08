import json
import math
from datetime import datetime
from http.server import BaseHTTPRequestHandler, HTTPServer


def score_customer_risk(payload: dict) -> dict:
    balance = float(payload.get("balance", 0) or 0)
    total_txns = int(payload.get("totalTransactions", 0) or 0)
    days_since_payment = float(payload.get("daysSinceLastPayment", 0) or 0)

    score = 800
    if balance > 0:
        score -= min(220, int(math.log1p(balance) * 18))
    if days_since_payment > 7:
        score -= min(200, int((days_since_payment - 7) * 4.5))
    if total_txns >= 5:
        score += min(60, total_txns * 3)

    score = max(300, min(900, score))
    if score >= 700:
        risk_level = "low"
        prediction = "trusted"
        est_days = 3
    elif score >= 520:
        risk_level = "medium"
        prediction = "delay"
        est_days = 10
    else:
        risk_level = "high"
        prediction = "risky"
        est_days = 21

    return {
        "creditScore": score,
        "riskLevel": risk_level,
        "duePrediction": prediction,
        "estimatedPaymentDays": est_days,
        "engine": "python-risk-service",
        "evaluatedAt": datetime.utcnow().isoformat() + "Z",
    }


class RiskHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, body: dict):
        data = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/health":
            self._send_json(200, {"status": "ok", "service": "python-ai-service"})
        else:
            self._send_json(404, {"error": "Not found"})

    def do_POST(self):
        if self.path != "/predict-risk":
            self._send_json(404, {"error": "Not found"})
            return
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            payload = json.loads(raw.decode("utf-8"))
        except Exception:
            self._send_json(400, {"error": "Invalid JSON"})
            return
        self._send_json(200, score_customer_risk(payload))


if __name__ == "__main__":
    server = HTTPServer(("0.0.0.0", 8000), RiskHandler)
    print("Python AI Risk Service running on http://localhost:8000")
    server.serve_forever()
