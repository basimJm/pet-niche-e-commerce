// Sends one real OTP through ARQAM. Usage: ARQAM_API_KEY=... node scripts/send-test-otp.mjs +962XXXXXXXXX [code]
// Reads the base URL from ARQAM_BASE_URL (default taken from .env.example). Nothing is stored or hardcoded.
const [phone, code = String(Math.floor(100000 + Math.random() * 900000))] = process.argv.slice(2);
const key = process.env.ARQAM_API_KEY;
const baseUrl = process.env.ARQAM_BASE_URL;
if (!phone || !key || !baseUrl) {
  console.error('Usage: ARQAM_API_KEY=... ARQAM_BASE_URL=... node scripts/send-test-otp.mjs +962XXXXXXXXX [code]');
  process.exit(1);
}
const res = await fetch(`${baseUrl.replace(/\/$/, '')}/sms/otp`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-API-Key': key },
  body: JSON.stringify({ phoneNumber: phone, otpCode: code }),
});
console.log(res.status, JSON.stringify(await res.json().catch(() => ({}))));
console.log(`Code sent: ${code}`);
