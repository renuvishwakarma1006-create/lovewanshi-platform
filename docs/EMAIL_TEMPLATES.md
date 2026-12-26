# Customer email templates (Supabase)

Paste these into **Supabase → Authentication → Emails → Templates** after the email sender (SMTP) is connected. Each email is in English and Hindi.

- Keep `{{ .ConfirmationURL }}` exactly as written. Supabase replaces it with the secure link.
- The footer already has the business phone (+91 76972 72905) and website.
- Staff never receive these emails: the owner sets staff passwords in Staff Accounts.

---

## 1. Confirm signup

**Subject:** `Confirm your Lovewanshi account / अपना लववंशी खाता पक्का करें`

```html
<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1f2937">
  <h2 style="color:#073B32;margin:0 0 4px">Lovewanshi Enterprises and Auto Dealer</h2>
  <p style="color:#6b7280;margin:0 0 24px">Bawdikheda, Madhya Pradesh</p>

  <p>Welcome! Please confirm your email address to activate your account.</p>
  <p style="margin:24px 0">
    <a href="{{ .ConfirmationURL }}" style="background:#073B32;color:#ffffff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Confirm my email</a>
  </p>
  <p>Once confirmed you can track your enquiries, finance requests and service bookings in your account.</p>

  <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0">
  <p>स्वागत है! अपना खाता चालू करने के लिए कृपया अपना ईमेल पक्का करें।</p>
  <p style="margin:16px 0">
    <a href="{{ .ConfirmationURL }}" style="color:#073B32;font-weight:bold">मेरा ईमेल पक्का करें</a>
  </p>

  <p style="color:#6b7280;font-size:12px;margin-top:32px">
    If you did not create this account, you can ignore this email.<br>
    अगर आपने यह खाता नहीं बनाया है, तो इस ईमेल को अनदेखा करें।<br>
    Help: +91 76972 72905 · www.lovewanshienterprises.com
  </p>
</div>
```

## 2. Reset password

**Subject:** `Reset your Lovewanshi password / लववंशी पासवर्ड बदलें`

```html
<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1f2937">
  <h2 style="color:#073B32;margin:0 0 4px">Lovewanshi Enterprises and Auto Dealer</h2>
  <p style="color:#6b7280;margin:0 0 24px">Password reset</p>

  <p>We received a request to reset the password for your account. Click below to choose a new password.</p>
  <p style="margin:24px 0">
    <a href="{{ .ConfirmationURL }}" style="background:#073B32;color:#ffffff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Choose a new password</a>
  </p>
  <p>This link works only once and expires soon.</p>

  <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0">
  <p>आपके खाते का पासवर्ड बदलने का अनुरोध मिला है। नया पासवर्ड चुनने के लिए नीचे क्लिक करें।</p>
  <p style="margin:16px 0">
    <a href="{{ .ConfirmationURL }}" style="color:#073B32;font-weight:bold">नया पासवर्ड चुनें</a>
  </p>

  <p style="color:#6b7280;font-size:12px;margin-top:32px">
    If you did not ask for this, ignore this email. Your password stays the same.<br>
    अगर आपने यह अनुरोध नहीं किया, तो इसे अनदेखा करें। आपका पासवर्ड नहीं बदलेगा।<br>
    Help: +91 76972 72905 · www.lovewanshienterprises.com
  </p>
</div>
```

## 3. Change email address

**Subject:** `Confirm your new email / अपना नया ईमेल पक्का करें`

```html
<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1f2937">
  <h2 style="color:#073B32;margin:0 0 4px">Lovewanshi Enterprises and Auto Dealer</h2>
  <p>Please confirm that you want to use <b>{{ .NewEmail }}</b> for your Lovewanshi account.</p>
  <p style="margin:24px 0">
    <a href="{{ .ConfirmationURL }}" style="background:#073B32;color:#ffffff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Confirm new email</a>
  </p>
  <p>कृपया पक्का करें कि आप अपने खाते के लिए <b>{{ .NewEmail }}</b> इस्तेमाल करना चाहते हैं।</p>
  <p style="color:#6b7280;font-size:12px;margin-top:32px">If you did not ask for this, ignore this email. / अगर आपने यह अनुरोध नहीं किया, तो इसे अनदेखा करें।</p>
</div>
```

## After saving

1. **Authentication → URL Configuration:** Site URL `https://www.lovewanshienterprises.com`; Redirect URLs include `https://www.lovewanshienterprises.com/auth/callback` and `https://www.lovewanshienterprises.com/reset-password`.
2. Test both emails with a second email address you own:
   - Sign up at `/signup`, then open the link.
   - Use "Forgot password?" on `/login`, then open the link.
3. Emails are sent through Resend from `no-reply@lovewanshienterprises.com` (domain verified with SPF, DKIM and DMARC records in Hostinger DNS).
