const { createWorker } = require('tesseract.js');

/**
 * Performs OCR on a Base64 payment screenshot to extract UTR/Ref No and any visible ₹ amount.
 * @param {string} base64Image - Data URL or Base64 string of the payment screenshot
 * @returns {Promise<{ utr: string|null, detectedAmount: number|null, rawText: string }>}
 */
const analyzePaymentScreenshot = async (base64Image) => {
  if (!base64Image) return { utr: null, detectedAmount: null, rawText: '' };

  try {
    let imageInput = base64Image;
    if (base64Image.startsWith('data:image')) {
      const base64Data = base64Image.split(',')[1];
      imageInput = Buffer.from(base64Data, 'base64');
    }

    const worker = await createWorker('eng');
    const { data: { text } } = await worker.recognize(imageInput);
    await worker.terminate();

    if (!text || text.trim().length === 0) {
      return { utr: null, detectedAmount: null, rawText: '' };
    }

    let utr = null;
    const labelMatch = text.match(/(?:Ref\.?\s*No|UPI\s*Ref(?:\s*No)?|UTR|Txn\s*ID|Transaction\s*ID)[:\s.#]*([0-9]{10,18})/i);
    if (labelMatch && labelMatch[1]) {
      const extracted = labelMatch[1].trim();
      if (extracted.length >= 8 && extracted.length <= 22) {
        utr = extracted;
      }
    }

    if (!utr) {
      const twelveDigitMatches = text.match(/\b([0-9]{12})\b/g);
      if (twelveDigitMatches && twelveDigitMatches.length > 0) {
        const nonPhone = twelveDigitMatches.find(c => !c.startsWith('9198') && !c.startsWith('9199'));
        utr = nonPhone || twelveDigitMatches[0];
      }
    }

    // Extract currency amount if visible (e.g. "₹1,500", "Rs. 500.00", "INR 2500")
    let detectedAmount = null;
    const amtMatch = text.match(/(?:₹|Rs\.?|INR)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    if (amtMatch && amtMatch[1]) {
      const parsed = parseFloat(amtMatch[1].replace(/,/g, ''));
      if (!Number.isNaN(parsed) && parsed > 0) {
        detectedAmount = parsed;
      }
    }

    return { utr, detectedAmount, rawText: text };
  } catch (err) {
    console.error('Error analyzing screenshot via Tesseract OCR:', err.message || err);
    return { utr: null, detectedAmount: null, rawText: '' };
  }
};

/**
 * Extracts real UTR / Ref. No. from Base64 payment screenshot image using Tesseract OCR + Regex Matching
 * @param {string} base64Image - Data URL or Base64 string of the payment screenshot
 * @returns {Promise<string|null>} - Extracted 12-digit UTR or null
 */
const extractUtrFromScreenshot = async (base64Image) => {
  const { utr } = await analyzePaymentScreenshot(base64Image);
  return utr;
};

module.exports = {
  extractUtrFromScreenshot,
  analyzePaymentScreenshot,
};
