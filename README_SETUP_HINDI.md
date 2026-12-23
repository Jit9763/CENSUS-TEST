# जनगणना 2027 (भिनाय) — 1000 प्रश्नों का हिंदी प्रैक्टिस टेस्ट ऐप (GitHub Pages + Google Sheet)

## 1. Google Sheet में डेटा सेव करने का सेटअप (केवल 2 मिनट)
1. अपनी Google Sheet खोलें (या नई Sheet बनाएं) और ऊपर मेनू में **Extensions → Apps Script** पर क्लिक करें।
2. `google_apps_script_Code.gs` फाइल का पूरा कोड कॉपी करके Apps Script एडिटर में पेस्ट करें और **Save** करें।
3. **Deploy → New deployment → Type: Web app** चुनें:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
   - **Deploy** पर क्लिक करें और मिला हुआ **Web App URL** कॉपी करें।
4. `app.js` फाइल में `SHEET_WEBHOOK_URL: ""` के अंदर वह URL पेस्ट करके सेव करें।

## 2. GitHub Pages पर लाइव करना
1. GitHub पर एक नया रिपॉजिटरी (जैसे `bhinai-census-quiz`) बनाएं।
2. `bhinai-census-quiz` फोल्डर की चारों फाइलें (`index.html`, `app.js`, `questions_1000.js`, `README_SETUP_HINDI.md`) अपलोड/पुश करें।
3. रिपॉजिटरी की **Settings → Pages → Source: `main` branch (`/root`)** चुनें — कुछ ही सेकंड में आपका लाइव लिंक तैयार हो जाएगा।

## 3. ऐप की प्रमुख विशेषताएँ
- **1000 अद्वितीय हिंदी प्रश्न:** पूरे `PE_English_Manual` (अध्याय 1 से 9 एवं अनुलग्नक) पर आधारित।
- **हर बार नया टेस्ट:** हर नए प्रयास में पूरे सिलेबस के सभी 8 भागों से रैंडम **20 नए प्रश्न** (विकल्पों के क्रम भी रैंडम)।
- **अधूरा टेस्ट भी स्वतः सेव:** हर उत्तर पर और पेज बंद करने पर भी नाम, HLB, मोबाइल, हल किए प्रश्न, स्कोर व समय `Quiz_Results` शीट में सेव होता रहता है।
