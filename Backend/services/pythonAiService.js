const axios = require('axios');

const PYTHON_AI_URL = (process.env.PYTHON_AI_URL || 'http://localhost:8000').trim();

/**
 * Calls the optional Python risk-scoring microservice with a fast timeout.
 * Falls back to null if the Python service is not running.
 */
const predictCustomerRiskViaPython = async ({ balance = 0, totalTransactions = 0, daysSinceLastPayment = 0 }) => {
  try {
    const res = await axios.post(
      `${PYTHON_AI_URL}/predict-risk`,
      { balance, totalTransactions, daysSinceLastPayment },
      { timeout: 1500 }
    );
    return res.data || null;
  } catch {
    return null;
  }
};

module.exports = { predictCustomerRiskViaPython };
