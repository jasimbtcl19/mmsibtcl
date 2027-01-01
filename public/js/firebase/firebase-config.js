// Firebase web settings. These are not secret; Security Rules protect the data.
export const firebaseConfig = {
  apiKey: "AIzaSyCpIc25bcDSl_wF41upNsBgn9w2-r0n7rM",
  authDomain: "mmsibtcl.firebaseapp.com",
  projectId: "mmsibtcl",
  storageBucket: "mmsibtcl.firebasestorage.app",
  messagingSenderId: "161177477715",
  appId: "1:161177477715:web:835395fe56f75c175e1ca6",
  // Paste the reCAPTCHA v3 site key here (Firebase Console > App Check > Apps > web app).
  // Leave it empty to keep App Check off.
  appCheckSiteKey: "6Lfpo1QuAAAAADkptHvzgsM4A3fCk7K4vnFhl6__",
  // Site-wide demo notice. Set to "" to hide the top banner when the portal becomes official.
  demoNotice: "Demonstration website. Not an official BTCL service yet.",
  // Optional Google Analytics 4 measurement id (e.g. "G-XXXXXXX"). Leave empty to disable analytics.
  gaMeasurementId: "",
  // Optional email webhook (Google Apps Script web app URL) — see docs/apps-script-notify-email.gs
  notifyWebhookUrl: ""
};
