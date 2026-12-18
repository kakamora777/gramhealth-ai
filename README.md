# GramHealth AI — Firebase-connected starter

A React + TypeScript rural healthcare platform with separate patient and professional workspaces. Firebase is used for phone OTP authentication, Firestore data, role-based access rules and appointment reminders. The FastAPI service powers the multilingual AI assistant.

> **Important:** This is a hackathon / development foundation, not a certified clinical system. Do not use it for real patient care until a security review, clinical governance review, privacy assessment, penetration test and applicable legal/compliance review have been completed. The AI assistant does not diagnose or prescribe. The sample project contains no seeded patient, doctor, medicine or appointment data; the screens start empty and display data only after it is entered into your Firebase project.

## Product experiences

- **Patient workspace:** personal overview, doctor search, appointment requests, private health notes, medicine stock view, nearby doctor map and AI assistant.
- **Doctor workspace:** appointment queue, shared patient records, professional profile and optional live location sharing.
- **Health worker workspace:** medicine inventory updates and shared care workflow. Health worker accounts require administrator approval.
- **Administrator:** approve doctor and health-worker registrations. The first administrator must be provisioned manually as described below.

## 1. Requirements

- Node.js 20+
- Python 3.11+
- A Firebase project with a Web App registered
- Firebase CLI for deploying Firestore rules, indexes, Cloud Functions and Hosting
- An OpenAI API key for the assistant (kept only in the backend)

## 2. Configure Firebase

1. Create a project at https://console.firebase.google.com/.
2. Add a **Web App** to the project and copy its Firebase configuration.
3. In **Authentication → Sign-in method**, enable **Phone**.
4. In **Authentication → Settings → Authorized domains**, add `localhost` for local development and your deployed domain for production.
5. In **Firestore Database**, create the `default` database in production mode. Keep the Database ID as `default`; the application and deploy configuration target that ID.
6. Copy `frontend/.env.example` to `frontend/.env` and fill in the Firebase Web App values:

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
VITE_FIREBASE_VAPID_KEY=...
VITE_API_URL=http://localhost:8000
```

The Firebase web configuration is intended for client use; Firestore Security Rules are what protect database access. Never put a Firebase Admin SDK service-account private key or an AI provider key in frontend `.env`.

### Phone OTP setup

- Firebase Phone Authentication uses reCAPTCHA and SMS verification. Real SMS delivery is subject to Firebase quotas, regional availability and billing / abuse-prevention controls.
- Use Firebase's **Phone numbers for testing** during development to avoid repeatedly sending real SMS messages.
- Users must enter an international phone number such as `+919876543210`.

### Deploy Firestore rules and indexes

At the project root:

```bash
npm install -g firebase-tools
firebase login
firebase use --add
firebase deploy --only firestore:rules,firestore:indexes
```

Choose the Firebase project you created. The rules enforce:
- each user can read their own user profile;
- patients can read their own health records;
- doctors can read only records explicitly shared with their UID;
- appointments are visible only to the patient, assigned doctor and administrator;
- only verified doctors can be booked;
- health workers / administrators can maintain medicine inventory;
- only administrators can approve professional accounts.

## 3. Create the first administrator

Public registration intentionally does **not** allow users to choose the administrator role.

1. Register a normal account using your own test mobile number.
2. In Firebase Console → Firestore → `users` collection, open that account document (document ID is the Firebase Auth UID).
3. Change its `role` field to `admin` and keep `status` as `active`.
4. Sign out and sign in again. The administrator workspace will appear.

Only do this for a trusted administrator account. Do not expose admin access to the public.

## 4. Run the frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

The app no longer uses the role selector or hard-coded demo users. If Firebase settings are missing, it shows a setup screen instead of inventing demo data.

## 5. Run the AI backend

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS / Linux:
source .venv/bin/activate
pip install -r requirements.txt
```

Copy `backend/.env.example` to `backend/.env`, add your server-side AI key and Firebase project ID. For local development, create a Firebase Admin service-account key from Firebase Console → Project settings → Service accounts, save it as `backend/serviceAccountKey.json`, and keep it private; `.gitignore` excludes this suggested filename. Set `GOOGLE_APPLICATION_CREDENTIALS=./serviceAccountKey.json`. In production, use the hosting platform's managed service identity instead of a downloaded key where possible:

```bash
uvicorn app.main:app --reload --port 8000
```

The assistant accepts English (`en`), Hindi (`hi`) and Telugu (`te`) language settings and instructs the model to respond in the selected language. It reads the verified doctor directory, medicine stock and registered dispensaries from Firestore to answer relevant questions, without loading patient records. The API verifies the Firebase ID token and checks that the caller has an active patient profile before using the AI provider. Chat history stays in the browser session and is sent to the backend for the current conversation; this starter does not save chat history to Firestore. Do not send personally identifiable or sensitive medical records to an AI provider unless you have an approved privacy and legal basis.

The AI request also reads a limited snapshot of verified doctor names/specialties/online status, reported medicine quantities and dispensary names from Firestore; it does not load private patient records. The chat is not written to Firestore, but messages are processed by the configured AI provider. Speech input uses the browser SpeechRecognition API; speech output uses the browser's speech synthesis voices. Browser / operating-system voice availability differs, particularly for Telugu. For reliable production speech across devices, integrate a dedicated multilingual speech service and test it with native speakers.

## 6. Doctor verification and live map

- Doctors and health workers can self-register using phone OTP.
- New professional accounts are created with `status: pending`; doctor profiles start with `verified: false`.
- The administrator approves them in **Verification requests**.
- Only verified doctors appear in patient search. A doctor must also choose **Go online and share location** to appear on the map.
- Location sharing requires browser permission and HTTPS (localhost is allowed for development). A doctor can go offline to remove their location from the map.
- The map uses OpenStreetMap tiles. It shows only provider locations intentionally shared with the platform; it does not magically locate doctors who have not opted in.

## 7. Appointment reminders / browser notifications

1. In Firebase Console → Project settings → Cloud Messaging, generate a Web Push certificate (VAPID key) and put it in `VITE_FIREBASE_VAPID_KEY`.
2. Replace the placeholder Firebase config values in `frontend/public/firebase-messaging-sw.js` with the same Web App config values.
3. Install and deploy Cloud Functions:

```bash
cd functions
npm install
npm run build
cd ..
firebase deploy --only functions
```

The scheduled function checks confirmed appointments every five minutes and creates reminders at approximately 24 hours, 6 hours and 1 hour before the appointment. The patient and doctor must enable browser notifications on a device. Cloud Functions deployment may require the Blaze billing plan and can incur usage charges. The in-app notification count is also stored in Firestore. For Firebase Hosting, build the frontend with `cd frontend && npm run build`, return to the project root and run `firebase deploy --only hosting`.

## 8. Deploy the API to Google Cloud Run

The FastAPI assistant is a separate service from Firebase Hosting. Cloud Run is one option for hosting it alongside Firebase:

1. Enable billing and the Cloud Run, Cloud Build and Secret Manager APIs in the Google Cloud project linked to Firebase. Cloud Run and AI requests can incur charges.
2. Create a runtime service account and grant it the `Cloud Datastore User` role so Firebase Admin can read Firestore. Create an OpenAI API key in Secret Manager, then grant this service account access to that secret. Do not put the key in the frontend or commit it to Git.
3. Deploy the API from the repository root, replacing the placeholders. The frontend origin must match the Firebase Hosting site:

```bash
gcloud run deploy gramhealth-ai-api \
  --source backend \
  --project YOUR_FIREBASE_PROJECT_ID \
  --region asia-south1 \
  --allow-unauthenticated \
  --service-account gramhealth-api@YOUR_FIREBASE_PROJECT_ID.iam.gserviceaccount.com \
  --set-env-vars FIREBASE_PROJECT_ID=YOUR_FIREBASE_PROJECT_ID,FRONTEND_ORIGINS=https://YOUR_FIREBASE_PROJECT_ID.web.app \
  --set-secrets OPENAI_API_KEY=gramhealth-openai:latest
```

4. Copy the Cloud Run service URL from the deployment output into `VITE_API_URL` in the frontend's untracked production `.env`, alongside the Firebase web app settings.

The API endpoint is publicly reachable, but `/api/assistant` requires a valid Firebase sign-in token and an active patient account. Build the frontend with the production `.env` and deploy Hosting with `firebase deploy --only hosting`. If using a custom domain, add its exact origin to `FRONTEND_ORIGINS` and Firebase Authentication's authorized domains. Review Google Cloud IAM, Firestore rules, billing alerts and the healthcare limitations below before inviting users.

## 9. Firebase collections

| Collection | Purpose |
|---|---|
| `users/{uid}` | Role, display name, phone, account status, language preference |
| `doctors/{uid}` | Doctor specialty, verification, online status and opt-in location |
| `healthWorkers/{uid}` | Health worker verification and dispensary association |
| `appointments/{id}` | Patient/doctor booking, time, status and reminder flags |
| `medicines/{id}` | Medicine, dispensary, quantity and last update |
| `healthRecords/{id}` | Patient-owned notes and explicit `sharedWith` doctor UIDs |
| `notifications/{uid}/items/{id}` | Reminder and notification history |
| `users/{uid}/fcmTokens/{token}` | Browser push tokens for that user's devices |

## 10. Current implementation boundaries

- The database starts empty. A medicine appears only after a participating health worker or administrator records stock.
- The patient can create private text notes. Secure document upload, virus scanning, access expiry and detailed consent/audit workflows still need implementation before real records are stored.
- The doctor map displays only verified doctors who opt in to location sharing. It is not a public location tracker.
- The AI assistant gives general information and safety precautions. It must not diagnose, prescribe, or replace a cancelled appointment with a chatbot conversation.
- Appointment reminders require the scheduled Cloud Function and browser push setup above; without those, there is no server-side reminder delivery.
- Admin approval is a starter workflow. Add credential review, professional registration checks and audit trails before deployment.
- For real-world healthcare, review applicable Indian privacy, health-data, telemedicine and professional-practice requirements with qualified experts.
