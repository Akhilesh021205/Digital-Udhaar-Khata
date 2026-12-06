import API from '../api/axios';
import { toast } from 'react-toastify';

const formatPhoneForSmsUri = (rawPhone) => {
  const trimmed = String(rawPhone || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('+')) {
    return `+${trimmed.slice(1).replace(/\D/g, '')}`;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length > 10) return `+${digits}`;
  return digits;
};

/**
 * Open the device's native SMS app pre-filled with a payment reminder + tokenized payment link.
 * Requires ZERO SMS API keys or paid gateway credits.
 */
export const sendSmsReminderForCustomer = async (customer, storeName = 'AI Digital Khata') => {
  if (!customer?._id) return false;
  if (!customer.phone) {
    toast.warning(`Please edit ${customer.name || 'this customer'} and add a mobile number first.`);
    return false;
  }

  let paymentUrl = `${window.location.origin}/pay/${customer._id}`;
  try {
    const { data } = await API.post(`/reminders/generate-link/${customer._id}`);
    if (data?.data?.token) {
      paymentUrl = `${window.location.origin}/pay/${data.data.token}`;
    } else if (data?.data?.paymentUrl) {
      paymentUrl = data.data.paymentUrl;
    }
  } catch {
    // Fallback to direct customer checkout link
  }

  const due = Math.max(0, Number(customer.balance || 0));
  const shop = storeName || 'AI Digital Khata';
  const message =
    due > 0
      ? `Namaste ${customer.name}, friendly payment reminder from ${shop}: your pending due is Rs.${due.toLocaleString('en-IN')}. Pay directly via UPI / QR & upload screenshot: ${paymentUrl}`
      : `Namaste ${customer.name}, view your account ledger & payment link for ${shop}: ${paymentUrl}`;

  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(message);
      copied = true;
    }
  } catch {
    copied = false;
  }

  const smsPhone = formatPhoneForSmsUri(customer.phone);
  const isIos = /iPad|iPhone|iPod/i.test(navigator.userAgent || '');
  const separator = isIos ? '&' : '?';
  const smsUri = `sms:${smsPhone}${separator}body=${encodeURIComponent(message)}`;

  const anchor = document.createElement('a');
  anchor.href = smsUri;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  toast.success(
    copied
      ? `Opened SMS app for ${customer.phone} (reminder also copied to clipboard).`
      : `Opened SMS app for ${customer.phone} with payment reminder.`
  );
  return true;
};

