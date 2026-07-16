function renderNav(active){
  document.getElementById('nav-placeholder').innerHTML = `
  <nav class="topnav">
    <div class="topnav-inner">
      <a class="brand" href="/">
        <img src="/assets/logo.png" alt="DPM crest">
        <div class="brand-text">
          <div class="l1">DEUTSCH</div>
          <div class="l2">PARAMILITARY</div>
        </div>
      </a>
      <div class="navlinks">
        <a href="/" class="${active==='home'?'active':''}">Home</a>
        <a href="/about" class="${active==='about'?'active':''}">About</a>
        <a href="/recruitment" class="${active==='recruitment'?'active':''}">Recruitment</a>
        <a href="/roster" class="${active==='roster'?'active':''}">Roster</a>
      </div>
      <div class="navuser">Member</div>
    </div>
  </nav>`;
}
function renderFooter(){
  document.getElementById('footer-placeholder').innerHTML = `
  <footer>
    <div class="footgrid">
      <div class="footbrand">
        <img src="/assets/logo.png" alt="DPM crest">
        <div>
          <div class="l1">DEUTSCH PARAMILITARY</div>
          <div class="l2">est. 2024</div>
        </div>
      </div>
      <div class="footnote">A fictional roleplay organization. Not affiliated with any real-world military, government, or extremist group.</div>
    </div>
    <div class="copyright">© 2026 DEUTSCH PARAMILITARY. All rights reserved.</div>
  </footer>`;
}
