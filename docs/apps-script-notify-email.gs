// Google Apps Script — free e-mail delivery for in-portal notifications
// 1) script.google.com → New project → paste this file
// 2) Run > authorize once (choose your Gmail account)
// 3) Deploy > New deployment > Web app
//      Execute as: Me        Who has access: Anyone
// 4) Copy the web app URL (…/exec) into public/js/firebase/firebase-config.js → notifyWebhookUrl
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const to = String(body.to || "").trim();
    if (!to) return ContentService.createTextOutput("no recipient");
    const subject = "[BTCL MMSI] " + String(body.title || "Notification");
    const text = "Hello " + (body.name || "") + ",\n\n" + String(body.text || "") +
      "\n\nOpen: " + String(body.link || "https://mmsibtcl.web.app/") +
      "\n\n— BTCL MMSI Service (demonstration portal, automated message)";
    MailApp.sendEmail(to, subject, text);
    return ContentService.createTextOutput("sent");
  } catch (err) {
    return ContentService.createTextOutput("error: " + err);
  }
}
