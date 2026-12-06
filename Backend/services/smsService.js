const axios = require('axios');
const User = require('../models/User');
const { formatIndianPhoneNumber } = require('./fast2smsService');

const formatE164Phone = (phone) => {
  if (!phone) return null;
  const trimmed = String(phone).trim();
  if (/^\+\d{10,15}$/.test(trimmed)) return trimmed;
  const indian = formatIndianPhoneNumber(trimmed);
  if (indian) return `+91${indian}`;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  return null;
};

const getEffectiveSmsCredentials = async (ownerId) => {
  const owner = ownerId ? await User.findById(ownerId).select('smsConfig') : null;
  const cfg = owner?.smsConfig || {};

  const brevoSmsApiKey = (process.env.BREVO_SMS_API_KEY || '').trim();
  const brevoSmsSender = (process.env.BREVO_SMS_SENDER || 'KhataAI').trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 11) || 'KhataAI';
  const fast2smsApiKey = (process.env.FAST2SMS_API_KEY || '').trim();
  const twilioAccountSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioAuthToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioApiKeySid = (process.env.TWILIO_API_KEY_SID || '').trim();
  const twilioApiKeySecret = (process.env.TWILIO_API_KEY_SECRET || '').trim();
  const twilioFromNumber = (process.env.TWILIO_FROM_NUMBER || '').trim();
  const hasBrevo = Boolean(brevoSmsApiKey);
  const hasFast2Sms = Boolean(fast2smsApiKey && fast2smsApiKey !== 'your_fast2sms_api_key_here');
  const hasTwilioAuth = Boolean(twilioAuthToken || (twilioApiKeySid && twilioApiKeySecret));
  const hasTwilio = Boolean(twilioAccountSid && hasTwilioAuth && twilioFromNumber);

  const envProvider = (process.env.SMS_PROVIDER || '').trim().toLowerCase();
  const provider = envProvider || (hasTwilio ? 'twilio' : hasFast2Sms ? 'fast2sms' : hasBrevo ? 'brevo' : 'device');

  return {
    owner,
    enabled: cfg.enabled !== false,
    autoSendOnPayment: cfg.autoSendOnPayment !== false,
    autoSendOnCredit: cfg.autoSendOnCredit !== false,
    provider,
    brevoSmsApiKey,
    brevoSmsSender,
    fast2smsApiKey,
    fast2smsRoute: (process.env.FAST2SMS_ROUTE || 'q').trim(),
    fast2smsSenderId: (process.env.FAST2SMS_SENDER_ID || '').trim(),
    twilioAccountSid,
    twilioAuthToken,
    twilioApiKeySid,
    twilioApiKeySecret,
    twilioFromNumber,
  };
};

const sendViaBrevo = async ({ apiKey, sender = 'KhataAI', to, message }) => {
  const toE164 = formatE164Phone(to);
  if (!toE164) {
    throw new Error(`Invalid phone number for Brevo SMS: ${to}. Use 10-digit Indian mobile or E.164 format.`);
  }

  const cleanSender = String(sender || 'KhataAI').replace(/[^a-zA-Z0-9]/g, '').slice(0, 11) || 'KhataAI';
  const hasUnicode = /[^\x00-\x7F]/.test(message);

  try {
    const response = await axios.post(
      'https://api.brevo.com/v3/transactionalSMS/sms',
      {
        sender: cleanSender,
        recipient: toE164,
        content: message,
        type: 'transactional',
        ...(hasUnicode ? { unicodeEnabled: true } : {}),
      },
      {
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
          accept: 'application/json',
        },
        timeout: 12000,
      }
    );

    return {
      success: true,
      status: 'sent',
      provider: 'brevo',
      messageId: response.data?.messageId || response.data?.reference || '',
      remainingCredits: response.data?.remainingCredits,
      message: 'SMS sent via Brevo',
    };
  } catch (error) {
    const errMsg =
      error.response?.data?.message ||
      error.response?.data?.code ||
      error.message ||
      'Brevo SMS API request failed';
    if (String(errMsg).toLowerCase().includes('no sms related addons')) {
      throw new Error(
        'Brevo SMS add-on/credits are not enabled on your Brevo organization. Please activate SMS credits in Brevo (Usage & Plan -> Add-ons) or use Twilio/Fast2SMS in Backend/.env.'
      );
    }
    throw new Error(`Brevo SMS Error: ${errMsg}`);
  }
};

const sendViaFast2SMS = async ({ apiKey, route = 'q', senderId = '', to, message }) => {
  const indian10 = formatIndianPhoneNumber(to);
  if (!indian10) {
    throw new Error(`Invalid Indian mobile number for Fast2SMS: ${to}`);
  }
  const payload = {
    route,
    message,
    language: 'english',
    flash: 0,
    numbers: indian10,
  };
  if (route === 'dlt' && senderId) {
    payload.sender_id = senderId;
  }

  const response = await axios.post('https://www.fast2sms.com/dev/bulkV2', payload, {
    headers: {
      authorization: apiKey,
      'Content-Type': 'application/json',
      'cache-control': 'no-cache',
    },
    timeout: 10000,
  });

  if (response.data && response.data.return === true) {
    return {
      success: true,
      status: 'sent',
      provider: 'fast2sms',
      requestId: response.data.request_id || '',
      message: 'SMS sent via Fast2SMS',
    };
  }
  throw new Error(response.data?.message || 'Fast2SMS failed to send SMS');
};

const sendViaTwilio = async ({
  accountSid,
  authToken,
  apiKeySid,
  apiKeySecret,
  fromNumber,
  to,
  message,
}) => {
  const toE164 = formatE164Phone(to);
  if (!toE164) {
    throw new Error(`Invalid phone number for Twilio SMS: ${to}`);
  }
  const params = new URLSearchParams();
  params.append('To', toE164);
  params.append('From', fromNumber);
  params.append('Body', message);

  const authUser = apiKeySid && apiKeySecret ? apiKeySid : accountSid;
  const authPass = apiKeySid && apiKeySecret ? apiKeySecret : authToken;
  const auth = Buffer.from(`${authUser}:${authPass}`).toString('base64');

  try {
    const response = await axios.post(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      params.toString(),
      {
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        timeout: 12000,
      }
    );

    return {
      success: true,
      status: 'sent',
      provider: 'twilio',
      sid: response.data?.sid || '',
      message: 'SMS sent via Twilio',
    };
  } catch (error) {
    const errCode = error.response?.data?.code;
    const errMsg = error.response?.data?.message || error.message || 'Twilio SMS API request failed';
    if (errCode === 572006 || String(errMsg).toLowerCase().includes('predefined sms templates')) {
      throw new Error(
        'Twilio Trial restriction (572006): Trial accounts only allow Twilio predefined templates, not custom bill SMS text. Click "Upgrade for full access" in Twilio (or top up Brevo/Fast2SMS credits) to send custom SMS bills.'
      );
    }
    throw new Error(`Twilio SMS Error: ${errMsg}`);
  }
};

/**
 * Send a real SMS using Owner DB configuration or server environment credentials.
 * Fails gracefully when allowUnconfigured=true (for background bill automation).
 */
const sendOwnerSMS = async ({ ownerId, to, message, allowUnconfigured = true }) => {
  const creds = await getEffectiveSmsCredentials(ownerId);
  if (!creds.enabled) {
    return { success: false, status: 'disabled', message: 'SMS notifications are disabled in Settings.' };
  }

  if (!to) {
    if (!allowUnconfigured) throw new Error('Recipient phone number is required.');
    return { success: false, status: 'skipped', message: 'Customer phone number missing.' };
  }

  if (creds.provider === 'device') {
    const msg = 'SMS reminders open your phone Messages app directly (no SMS gateway API key configured).';
    if (!allowUnconfigured) throw new Error(msg);
    return { success: false, status: 'device_sms_only', provider: 'device', message: msg };
  }

  if (creds.provider === 'brevo') {
    if (!creds.brevoSmsApiKey) {
      if (!allowUnconfigured) {
        throw new Error('Brevo SMS API key (BREVO_SMS_API_KEY) is not configured on the server.');
      }
      console.log(`📱 [SMS Preview - Brevo not configured] To: ${to} | ${message}`);
      return { success: false, status: 'unconfigured', provider: 'brevo', message: 'Brevo SMS not configured.' };
    }
    return await sendViaBrevo({
      apiKey: creds.brevoSmsApiKey,
      sender: creds.brevoSmsSender,
      to,
      message,
    });
  }

  if (creds.provider === 'twilio') {
    const hasTwilioAuth = Boolean(creds.twilioAuthToken || (creds.twilioApiKeySid && creds.twilioApiKeySecret));
    if (!creds.twilioAccountSid || !hasTwilioAuth || !creds.twilioFromNumber) {
      const missing = [];
      if (!creds.twilioAccountSid) missing.push('TWILIO_ACCOUNT_SID (starts with AC...)');
      if (!hasTwilioAuth) missing.push('TWILIO_AUTH_TOKEN or TWILIO_API_KEY_SID/SECRET');
      if (!creds.twilioFromNumber) missing.push('TWILIO_FROM_NUMBER');
      const errText = `Twilio SMS setup incomplete in Backend/.env. Missing: ${missing.join(', ')}.`;
      if (!allowUnconfigured) {
        throw new Error(errText);
      }
      console.log(`📱 [SMS Preview - ${errText}] To: ${to} | ${message}`);
      return { success: false, status: 'unconfigured', provider: 'twilio', message: errText };
    }
    return await sendViaTwilio({
      accountSid: creds.twilioAccountSid,
      authToken: creds.twilioAuthToken,
      apiKeySid: creds.twilioApiKeySid,
      apiKeySecret: creds.twilioApiKeySecret,
      fromNumber: creds.twilioFromNumber,
      to,
      message,
    });
  }

  // Default: Fast2SMS
  if (!creds.fast2smsApiKey || creds.fast2smsApiKey === 'your_fast2sms_api_key_here') {
    if (!allowUnconfigured) {
      throw new Error('Fast2SMS API key is not configured in Settings or .env.');
    }
    console.log(`📱 [SMS Preview - Fast2SMS not configured] To: ${to} | ${message}`);
    return { success: false, status: 'unconfigured', provider: 'fast2sms', message: 'Fast2SMS API key not configured.' };
  }

  return await sendViaFast2SMS({
    apiKey: creds.fast2smsApiKey,
    route: creds.fast2smsRoute,
    senderId: creds.fast2smsSenderId,
    to,
    message,
  });
};

module.exports = {
  getEffectiveSmsCredentials,
  sendOwnerSMS,
  formatE164Phone,
};

