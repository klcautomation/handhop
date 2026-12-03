/* GitHub Pages serves 404.html for /book/<crew>. Send those visits to the booking page with the crew in ?c=. */
(function () {
  var m = location.pathname.match(/^\/book\/([a-z0-9][a-z0-9-]{1,38}[a-z0-9])\/?$/);
  if (m) location.replace("/book/?c=" + m[1]);
})();
