# 🧾 BhashaBill — Offline-Ready Vernacular Quote & Invoice Studio

[![License](https://img.shields.io/badge/License-Apache_2.0-10b981?style=for-the-badge&logo=apache&logoColor=white)](https://github.com/prabhattopi/bhashabill/blob/main/LICENSE)
[![Built for #BuildHybridAI 2026](https://img.shields.io/badge/%23BuildHybridAI-2026-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](https://firebasehybridaihackathon.devpost.com/)
[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://bhashabill-ebon.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![PWA Ready](https://img.shields.io/badge/PWA-Offline_First-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white)](#-how-to-test-both-hybrid-modes)

![BhashaBill — Offline-Ready Hybrid AI Invoice Studio](./thumbnail.png)

**BhashaBill** is an offline-first Progressive Web App (PWA) built with **Firebase AI Logic** that helps Tier-2/3 merchants, wholesalers, and freelancers turn rough Hinglish, Hindi, and regional shop notes into GST-compliant tax invoices and quotations—both online and in zero-network zones.

---

## ⚡ Hybrid AI Architecture (`firebase/ai`)

BhashaBill splits intelligence between **on-device** and **cloud** execution using `firebase/ai` (`InferenceMode.PREFER_ON_DEVICE` and `InferenceMode.ONLY_IN_CLOUD`):

```mermaid
flowchart TD
    A["📝 Merchant Rough Note<br/>Hinglish / Hindi / Regional"] --> B{"⚡ Firebase AI Logic SDK<br/>PREFER_ON_DEVICE"}
    B -->|"🟢 Chrome Gemini Nano Ready"| C["🧠 On-Device Gemini Nano<br/>Private, Sub-Second, Offline"]
    B -->|"☁️ Mobile / Non-Nano Browser"| D["✨ Cloud Gemini 3.5 Flash Lite<br/>Automatic Seamless Fallback"]
    B -->|"🔌 Zero Network + No Nano"| E["🛡️ Deterministic Regex Parser<br/>Guaranteed Offline Resilience"]

    C --> F["🧮 Deterministic TypeScript GST Engine<br/>Zero-Drift Tax & Line Totals"]
    D --> F
    E --> F

    F --> G["⚖️ Step 2: Cloud Gemini Tax Auditor<br/>4-Digit HSN Codes + GST Slabs + Regional WhatsApp Pitch"]

    F --> H[("💾 Firestore Persistent Local Cache<br/>IndexedDB Queue → Auto Cloud Sync")]
    G --> H

    F --> I["📄 Client-Side A4 GST PDF Export<br/>Works Completely Offline"]
    G --> I

    style A fill:#0f172a,stroke:#94a3b8,color:#f8fafc
    style B fill:#064e3b,stroke:#10b981,color:#ecfdf5
    style C fill:#065f46,stroke:#34d399,color:#ecfdf5
    style D fill:#0c4a6e,stroke:#38bdf8,color:#f0f9ff
    style E fill:#78350f,stroke:#fbbf24,color:#fffbeb
    style F fill:#1e293b,stroke:#64748b,color:#f8fafc
    style G fill:#0c4a6e,stroke:#38bdf8,color:#f0f9ff
    style H fill:#451a03,stroke:#f59e0b,color:#fffbeb
    style I fill:#064e3b,stroke:#10b981,color:#ecfdf5
```

---

## 🧠 Why Hybrid Inference Matters Here

| Capability | Execution Target | Model / Engine | Why It Runs Here |
| :--- | :--- | :--- | :--- |
| 🗣️ **Vernacular Note Parsing** | On-Device (`PREFER_ON_DEVICE`) | Gemini Nano (Chrome Built-in AI) | Keeps sensitive customer pricing private, eliminates per-keystroke API costs, and works inside zero-network basements/markets. |
| ☁️ **Cross-Device Parsing Fallback** | Cloud (Automatic Fallback) | Gemini 3.5 Flash Lite (`firebase/ai`) | Ensures merchants on standard mobile browsers without local Nano weights get identical structured extraction. |
| ⚖️ **HSN & GST Slab Audit + Regional Pitch** | Cloud (`ONLY_IN_CLOUD`) | Gemini 3.5 Flash Lite (`firebase/ai`) | Leverages cloud reasoning to verify 4-digit Indian HSN codes, GST slabs (0%–28%), and fluent Hindi/Bengali/Marathi/Tamil WhatsApp summaries. |
| 🧮 **Financial Math & A4 PDF Export** | Client Deterministic | TypeScript + jsPDF-AutoTable | Guarantees ₹0.01-exact CGST/SGST arithmetic and instant offline A4 PDF generation. |
| 💾 **Invoice Ledger & Sync** | Offline-First Storage | Cloud Firestore (`persistentLocalCache`) | Writes immediately to IndexedDB when offline (`Pending Offline Sync`) and auto-syncs to cloud upon reconnect (`Cloud Synced`). |

---

## 🔥 Firebase Products Used

- 🤖 **Firebase AI Logic (`firebase/ai`)**: Powers hybrid on-device + cloud inference ([`src/lib/ai/hybridClient.ts`](src/lib/ai/hybridClient.ts), [`src/lib/ai/vernacularParser.ts`](src/lib/ai/vernacularParser.ts), [`src/lib/ai/cloudEnricher.ts`](src/lib/ai/cloudEnricher.ts)).
- 🛡️ **Firebase App Check (`firebase/app-check`)**: Protects AI endpoints using debug token attestation ([`src/lib/firebase/config.ts`](src/lib/firebase/config.ts)).
- 🗄️ **Cloud Firestore (`firebase/firestore`)**: Configured with `persistentLocalCache` and `persistentMultipleTabManager` for offline invoice queuing ([`src/lib/firebase/invoiceRepository.ts`](src/lib/firebase/invoiceRepository.ts)).
- 🔑 **Firebase Authentication (`firebase/auth`)**: Frictionless anonymous merchant sessions for per-user ledger isolation.
- 🎛️ **Firebase Remote Config (`firebase/remote-config`)**: Live remote toggle (`prefer_on_device`) to dynamically control hybrid routing thresholds.

---

## 🚀 Local Setup & Testing Instructions

### 1️⃣ Clone & Install

```bash
git clone https://github.com/prabhattopi/bhashabill.git
cd bhashabill
npm install
```

### 2️⃣ Configure Environment

Copy `.env.example` to `.env.local` and fill in your Firebase Web App credentials and App Check debug token:

```bash
cp .env.example .env.local
```

### 3️⃣ Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in Chrome.

---

## 🧪 How to Test Both Hybrid Modes

### 🟢 On-Device Mode (Offline)
1. Click **Extract Items On-Device (Hybrid Auto)** on any Hinglish/Hindi sample note.
2. Open Chrome DevTools (`F12`) → **Network** → set throttling to **Offline**.
3. Click **Extract Items On-Device (Hybrid Auto)** again—Gemini Nano parses the bill locally with zero internet, and **Download GST PDF (Works Offline)** + **Save to Offline Ledger** continue working offline.

### 🌐 Cloud Enrichment Mode (Online)
1. Re-enable network connectivity in Chrome DevTools.
2. Select a regional language (e.g., Hindi, Bengali, Marathi, Tamil).
3. Click **Verify HSN/GST & Generate Pitch (Cloud)** to audit HSN codes, recalculate GST totals, and generate a WhatsApp-ready buyer message.

---

## 📄 License

Licensed under the [Apache License, Version 2.0](./LICENSE).
