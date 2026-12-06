# PNTrans English–Myanmar Translator · React

This React version of Po Naing Lin's translator lives alongside the original `PNTrans.zip`.
See the [repository README](../README.md) for the live app, how to use it, and creator credit.

```powershell
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm test` for the translation regression tests or `npm run build` to generate the static site in `dist/`.

Run the browser tests for inserting, replacing, and cancelling a MyMemory alternative and rechecking the grant amounts:

```powershell
npx playwright install chromium
npm run test:e2e
```

The browser tests build the app, start a local preview server, and use fixed Google and MyMemory responses.

The browser sends English text to Google `gtx` first. If a part fails, the browser sends that part to MyMemory in chunks of at most 500 UTF-8 bytes and combines the results in order. The app needs Internet access and runs without an API key or database. The services can restrict access or quota, and the app reports a failure if neither service can complete a part. The translation uses the provider's default writing style.

After translating, the review panel compares written numbers, percentages, and common currencies such as USD and MMK across English and Myanmar digits. It flags source values without a match. To get an alternate translation, open **Retry sentences with MyMemory**, select one or more source sentences, and choose **Retry selected**. To use an alternative in the main translation, choose **Apply to translation**, select the sentence to replace or place the cursor where the new sentence belongs, and confirm. That updates the main translation and rechecks its amounts.
