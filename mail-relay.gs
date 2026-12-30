// Paste into script.google.com while signed in to the sender Gmail.
const SECRET = 'PUT_THE_SAME_LONG_SECRET_AS_MAIL_SCRIPT_SECRET';

function doPost(e) {
  const m = JSON.parse(e.postData.contents);
  if (m.secret !== SECRET) return reply(false);
  GmailApp.sendEmail(m.to, m.subject, m.text, { htmlBody: m.html, name: 'DEDONNI CO.' });
  return reply(true);
}
function reply(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok: ok }));
}
