// Accessibility font-size control: scales the root font size (all rem-based text)
// and remembers the choice across pages.
(function () {
  var SIZES = { 'font-small': '87.5%', 'font-medium': '100%', 'font-large': '125%' };

  function applyFontSize(value) {
    if (!SIZES[value]) value = 'font-medium';
    document.documentElement.style.fontSize = SIZES[value];
    try { localStorage.setItem('fontSize', value); } catch (e) {}
    var select = document.getElementById('font-size-select');
    if (select) select.value = value;
  }

  function saved() {
    try { return localStorage.getItem('fontSize'); } catch (e) { return null; }
  }

  window.applyFontSize = applyFontSize;
  applyFontSize(saved());  // apply before first paint to avoid a size flash
  document.addEventListener('DOMContentLoaded', function () { applyFontSize(saved()); });
})();
