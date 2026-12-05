# PNL English to Myanmar Translator · React

This React version of Po Naing Lin's translator lives alongside the original `PNTrans.zip`.

```powershell
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm test` for the translation regression tests or `npm run build` to generate the static site in `dist/`.

The browser sends English text to Google `gtx` first. If a part fails, the browser sends that part to MyMemory in chunks of at most 500 UTF-8 bytes and combines the results in order. The app needs Internet access and runs without an API key or database. The services can restrict access or quota, and the app reports a failure if neither service can complete a part. The translation uses the provider's default writing style.
