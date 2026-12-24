/* star4FEED frontend loader.
   Fetches the four source parts (same-origin text), joins them in order and
   runs the result as one script, so the app keeps one shared scope. */
(function () {
  'use strict';
  var PARTS = ['app-part-1.js?v=2', 'app-part-2.js?v=2', 'app-part-3.js?v=2', 'app-part-4.js?v=2'];
  Promise.all(PARTS.map(function (p) {
    return fetch(p, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    });
  })).then(function (texts) {
    var s = document.createElement('script');
    s.textContent = texts.join('\n');
    document.body.appendChild(s);
  }).catch(function () {
    var main = document.getElementById('main');
    if (main) {
      main.innerHTML = '<section class="state"><h1 class="state-title">Showtimes could not load.</h1>' +
        '<p>This is usually a short connection problem. Reload the page to try again.</p></section>';
    }
  });
})();
