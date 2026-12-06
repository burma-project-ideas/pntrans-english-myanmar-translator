# Po Naing Lin Translator — အင်္ဂလိပ်မှ မြန်မာ ဘာသာပြန်

[App ကို ဖွင့်ရန်](https://ponainglin-trans-english-myanmar-tr.vercel.app/) · [Development နဲ့ စမ်းသပ်ပုံ](react-translator/README.md)

အင်္ဂလိပ်စာကို Browser ထဲမှာ မြန်မာလို ဘာသာပြန်နိုင်တဲ့ React app ပါ။ ဘာသာပြန်ရင်း ဂဏန်း၊ ငွေပမာဏနဲ့ ရာခိုင်နှုန်းတွေ ကျန်ခဲ့လား စစ်နိုင်ပါတယ်။ ပြန်စမ်းချင်တဲ့ ဝါကျကို ရွေးပြီး MyMemory အဖြေကို ရယူနိုင်ပါတယ်။

[Burma Project Ideas](https://github.com/burma-project-ideas) အောက်မှာ ဘာသာပြန် app ရဲ့ workflow၊ API fallback နဲ့ စာကို အပိုင်းခွဲပို့ပုံတွေ လေ့လာနိုင်ဖို့ ထားထားပါတယ်။

## အသုံးပြုပုံ

1. English အကွက်ထဲ စာသားထည့်ပြီး **Translate** နှိပ်ပါ။
2. **Number and amount checks** မှာ ဘာသာပြန်ချက်ထဲ မတွေ့တဲ့ တန်ဖိုးတွေ ရှိမရှိ ကြည့်ပါ။
3. တစ်ဝါကျချင်းစီ ပြန်စမ်းချင်ရင် **Retry sentences with MyMemory** ကို ဖွင့်၊ ဝါကျရွေးပြီး **Retry selected** နှိပ်ပါ။
4. MyMemory အဖြေကို သုံးချင်ရင် **Apply to translation** နှိပ်ပါ။ ထည့်မယ့်နေရာကို cursor ချပြီး **Insert at cursor** နှိပ်နိုင်ပါတယ်။ အစားထိုးချင်တဲ့စာကို ရွေးပြီး **Replace selection** လည်း နှိပ်နိုင်ပါတယ်။ App က ပမာဏတွေကို ပြန်စစ်ပေးပါတယ်။

## App ရဲ့ workflow

- Browser က Google `gtx` ကို အရင်ခေါ်ပြီး အပိုင်းတစ်ခု မအောင်မြင်ရင် အဲဒီစာပိုင်းကို MyMemory နဲ့ ဆက်စမ်းပါတယ်။
- MyMemory ကို ပို့တဲ့ စာရှည်တွေကို request တစ်ခုလျှင် UTF-8 500 bytes အထိ ခွဲပို့ပါတယ်။ API key နဲ့ database မလိုဘဲ Internet လိုပါတယ်။
- Myanmar ဂဏန်းနဲ့ English ဂဏန်းပုံစံတွေကို ယှဉ်စစ်ပါတယ်။ ဥပမာ `USD 1.25 million`၊ `USD 1,250,000` နဲ့ `အမေရိကန်ဒေါ်လာ ၁.၂၅ သန်း` ကို တူညီတဲ့ ပမာဏအဖြစ် စစ်ပါတယ်။ ဘာသာပြန်အဓိပ္ပာယ်ကိုလည်း မူရင်းစာနဲ့ ယှဉ်ကြည့်နိုင်ပါတယ်။

## Local မှာ run ဖို့

```sh
cd react-translator
npm ci
npm run dev
```

React နဲ့ Vite app ကို `react-translator/` ထဲမှာ ထားထားပါတယ်။ Unit test အတွက် `npm test` သုံးနိုင်ပါတယ်။ Browser test နဲ့ production build အတွက် [development README](react-translator/README.md) မှာ ကြည့်နိုင်ပါတယ်။

## Creator credit

<img src="react-translator/src/assets/po-naing-lin.png" width="72" alt="Po Naing Lin" />

**Po Naing Lin (Creator)** က မူရင်း PNTrans translator ကို ဖန်တီးခဲ့ပါတယ်။ မူရင်း HTML ကို [PNTrans.zip](PNTrans.zip) ထဲမှာ တွေ့နိုင်ပါတယ်။
