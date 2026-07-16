// api/logout.js
module.exports = (req, res) => {
  res.setHeader("Set-Cookie", "dpm_session=; Max-Age=0; Path=/");
  res.writeHead(302, { Location: "/" });
  res.end();
};
