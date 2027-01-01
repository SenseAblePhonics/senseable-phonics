// Share bar used in the footer of every page.
// It builds plain links to the main social networks and a copy-link button.
// No tracking scripts and no external images: just normal share URLs.
(function () {
  'use strict';

  var hosts = document.querySelectorAll('[data-share]');
  if (!hosts.length) return;

  var canonical = document.querySelector('link[rel="canonical"]');
  var pageUrl = (canonical && canonical.href) || (location.origin + location.pathname);
  var title = document.title || 'SenseAble Phonics';
  var blurb = 'SenseAble Phonics: reading games that feel like play, for ages 3 to 8.';
  var image = 'https://senseable.com/assets/img/share-card.jpg';
  var enc = encodeURIComponent;

  var items = [
    { id: 'fb', label: 'Facebook', ico: 'f', color: '#1877F2', href: 'https://www.facebook.com/sharer/sharer.php?u=' + enc(pageUrl), newTab: true },
    { id: 'x', label: 'X', ico: 'X', color: '#111827', href: 'https://x.com/intent/post?text=' + enc(title) + '&url=' + enc(pageUrl), newTab: true },
    { id: 'pin', label: 'Pinterest', ico: 'P', color: '#E60023', href: 'https://www.pinterest.com/pin/create/button/?url=' + enc(pageUrl) + '&description=' + enc(title) + '&media=' + enc(image), newTab: true },
    { id: 'wa', label: 'WhatsApp', ico: 'W', color: '#25D366', href: 'https://wa.me/?text=' + enc(title + ' ' + pageUrl), newTab: true },
    { id: 'li', label: 'LinkedIn', ico: 'in', color: '#0A66C2', href: 'https://www.linkedin.com/sharing/share-offsite/?url=' + enc(pageUrl), newTab: true },
    { id: 'mail', label: 'Email', ico: '✉', color: '#FF6B4A', href: 'mailto:?subject=' + enc(title) + '&body=' + enc(blurb + '\n\n' + pageUrl), newTab: false }
  ];

  function makeIcon(glyph, color) {
    var ico = document.createElement('span');
    ico.className = 'share-ico';
    ico.setAttribute('aria-hidden', 'true');
    ico.style.setProperty('--sb', color);
    ico.textContent = glyph;
    return ico;
  }

  function makeLabel(text) {
    var lbl = document.createElement('span');
    lbl.className = 'share-txt';
    lbl.textContent = text;
    return lbl;
  }

  function buildRow() {
    var row = document.createElement('div');
    row.className = 'share-row';

    var lab = document.createElement('span');
    lab.className = 'share-label';
    lab.textContent = 'Share:';
    row.append(lab);

    items.forEach(function (it) {
      var a = document.createElement('a');
      a.className = 'share-btn share-btn--' + it.id;
      a.href = it.href;
      a.setAttribute('aria-label', 'Share on ' + it.label);
      if (it.newTab) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      a.append(makeIcon(it.ico, it.color), makeLabel(it.label));
      row.append(a);
    });

    var copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'share-btn share-btn--copy';
    copy.setAttribute('aria-label', 'Copy link to this page');
    var copyIcon = makeIcon('🔗', '#7C5CFF');
    var copyTxt = makeLabel('Copy link');
    copy.append(copyIcon, copyTxt);
    copy.addEventListener('click', function () {
      var done = function (ok) {
        if (ok) {
          copyTxt.textContent = 'Copied!';
        } else {
          copyTxt.textContent = 'Copy this link';
          window.prompt('Copy this link:', pageUrl);
        }
        window.setTimeout(function () { copyTxt.textContent = 'Copy link'; }, 2200);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(pageUrl).then(function () { done(true); }, function () { legacyCopy(done); });
      } else {
        legacyCopy(done);
      }
    });
    row.append(copy);
    return row;
  }

  function legacyCopy(done) {
    var ok = false;
    try {
      var ta = document.createElement('textarea');
      ta.value = pageUrl;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch (e) { ok = false; }
    done(ok);
  }

  Array.prototype.forEach.call(hosts, function (host) {
    host.replaceChildren(buildRow());
  });
})();
