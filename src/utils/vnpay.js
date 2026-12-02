import crypto from 'node:crypto';
import { env } from '../config/environment.js';
import { safeEqual } from './crypto.js';

const sortObject = (obj) => {
  const sorted = {};
  Object.keys(obj).sort().forEach((key) => { sorted[key] = obj[key]; });
  return sorted;
};

/** Build the VNPay secure hash (HMAC-SHA512) over sorted, non-empty params. */
export const createVnpaySecureHash = (params) => {
  const sorted = sortObject(params);
  const signData = Object.entries(sorted)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  return crypto.createHmac('sha512', env.VNPay_HASH_SECRET).update(signData).digest('hex');
};

/** Build the VNPay payment URL for a sandbox checkout. Amount is in minor units (VND), VNPay expects x100. */
export const buildVnpayPaymentUrl = ({ amountMinor, orderInfo, txnRef, ipAddr }) => {
  const now = new Date();
  const pad2 = (n) => String(n).padStart(2, '0');
  const fmt = (d) => `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
  const createDate = fmt(now);
  const expireDate = fmt(new Date(now.getTime() + 15 * 60 * 1000));

  const vnpParams = {
    vnp_Version: '2.1.0',
    vnp_Command: 'pay',
    vnp_TmnCode: env.VNPay_TMN_CODE,
    vnp_Amount: String(amountMinor * 100),
    vnp_CurrCode: 'VND',
    vnp_TxnRef: txnRef,
    vnp_OrderInfo: orderInfo,
    vnp_OrderType: 'hotel_payment',
    vnp_Locale: 'vn',
    vnp_ReturnUrl: env.VNPay_RETURN_URL,
    vnp_IpAddr: ipAddr,
    vnp_CreateDate: createDate,
    vnp_ExpireDate: expireDate,
  };

  const secureHash = createVnpaySecureHash(vnpParams);
  const query = Object.entries(vnpParams)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .concat(`vnp_SecureHash=${secureHash}`)
    .join('&');

  return `${env.VNPay_URL}?${query}`;
};

/** Verify a VNPay return/IPN secure hash. Returns { valid, params } without the hash field. */
export const verifyVnpayHash = (query) => {
  const { vnp_SecureHash, ...params } = query;
  const expected = createVnpaySecureHash(params);
  return { valid: safeEqual(expected, vnp_SecureHash), params };
};
