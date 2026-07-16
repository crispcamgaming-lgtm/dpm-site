// api/admin.js
//
// The actual gate. Unlike a static page under /public (which Vercel would
// serve to anyone who knows the URL), this is a real server-side check
// that runs on every request - no valid session cookie, no admin content,
// full stop.

const fs = require("fs");
const path = require("path");
const { verifySession } = require("./_session");

module.exports = (req, res) => {
  const session = verifySession(req);

  if (!session) {
    res.writeHead(302, { Location: "/login-required" });
    res.end();
    return;
  }

  // Deliberately stored outside /public - anything in /public is served
  // as a static file automatically, which would let someone bypass this
  // check entirely by requesting the file directly.
  const templatePath = path.join(process.cwd(), "admin-template.html");
  let html;
  try {
    html = fs.readFileSync(templatePath, "utf8");
  } catch (err) {
    console.error("Missing admin-template.html", err);
    res.status(500).send("Admin page template is missing from the deployment.");
    return;
  }

  html = html.replace(/\{\{USERNAME\}\}/g, session.username || "Staff");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(html);
};
