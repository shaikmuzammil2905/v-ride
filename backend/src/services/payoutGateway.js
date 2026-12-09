const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

function getGatewayCredentials() {
  const keyId = process.env.RAZORPAYX_KEY_ID || process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAYX_KEY_SECRET || process.env.RAZORPAY_KEY_SECRET || '';
  const accountNumber = process.env.RAZORPAYX_ACCOUNT_NUMBER || '';
  return { keyId: keyId.trim(), keySecret: keySecret.trim(), accountNumber: accountNumber.trim() };
}

export function isRazorpayXConfigured() {
  const { keyId, keySecret, accountNumber } = getGatewayCredentials();
  return Boolean(keyId && keySecret && accountNumber);
}

async function razorpayXRequest(path, payload, { keyId, keySecret }) {
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const res = await fetch(`${RAZORPAY_API_BASE}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const desc = data?.error?.description || data?.error?.reason || data?.message || `RazorpayX HTTP ${res.status}`;
    const err = new Error(desc);
    err.statusCode = res.status;
    err.gatewayError = data?.error || data;
    throw err;
  }
  return data;
}

/**
 * Disburses a real bank/UPI payout via RazorpayX (Contacts -> Fund Account -> Payout).
 */
export async function disburseBankPayout({ payout, beneficiary }) {
  const creds = getGatewayCredentials();
  if (!creds.keyId || !creds.keySecret || !creds.accountNumber) {
    return {
      configured: false,
      reason: 'Missing RAZORPAYX_ACCOUNT_NUMBER (and RazorpayX API keys) in backend/.env'
    };
  }

  const amountRupees = Number(payout.amount || 0);
  if (!Number.isFinite(amountRupees) || amountRupees <= 0) {
    throw new Error('Payout amount must be greater than zero');
  }

  const bank = beneficiary?.bankDetails || {};
  const accountHolder = String(bank.accountHolder || bank.holderName || beneficiary?.name || payout.partner_name || 'Partner').trim();
  const accountNumber = String(bank.accountNumber || '').replace(/\s+/g, '');
  const ifsc = String(bank.ifsc || bank.ifscCode || payout.ifsc || '').trim().toUpperCase();
  const upiId = String(bank.upiId || bank.upi || '').trim();
  const preferredMode = String(bank.payoutMode || bank.preferredMode || '').toLowerCase();

  const useUpi = (preferredMode === 'upi' && Boolean(upiId)) || (!accountNumber && Boolean(upiId));
  if (!useUpi && (!accountNumber || !ifsc)) {
    throw new Error('Beneficiary bank account number and IFSC code are required for bank transfer');
  }

  const contact = await razorpayXRequest(
    '/contacts',
    {
      name: accountHolder,
      email: beneficiary?.email || undefined,
      contact: beneficiary?.phone || undefined,
      type: payout.type === 'vendor' ? 'vendor' : 'employee',
      reference_id: String(payout.partner_id || payout.id)
    },
    creds
  );

  const fundAccountPayload = useUpi
    ? {
        contact_id: contact.id,
        account_type: 'vpa',
        vpa: { address: upiId }
      }
    : {
        contact_id: contact.id,
        account_type: 'bank_account',
        bank_account: {
          name: accountHolder,
          ifsc,
          account_number: accountNumber
        }
      };

  const fundAccount = await razorpayXRequest('/fund_accounts', fundAccountPayload, creds);

  const transferMode = useUpi ? 'UPI' : amountRupees > 500000 ? 'NEFT' : 'IMPS';
  const rzpPayout = await razorpayXRequest(
    '/payouts',
    {
      account_number: creds.accountNumber,
      fund_account_id: fundAccount.id,
      amount: Math.round(amountRupees * 100),
      currency: 'INR',
      mode: transferMode,
      purpose: 'payout',
      queue_if_low_balance: true,
      reference_id: String(payout.id),
      narration: `V RIDE ${payout.type === 'vendor' ? 'Vendor' : 'Rider'} Payout`
    },
    creds
  );

  return {
    configured: true,
    gatewayPayoutId: rzpPayout.id || null,
    utr: rzpPayout.utr || null,
    transferMode,
    gatewayStatus: rzpPayout.status || 'processing'
  };
}
