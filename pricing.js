// Inbox OCD's price: one license, one price, and the one place it lives.
// Every page that shows it loads this file and marks the spot with
// data-price. The HTML holds the same number as text for readers without
// JavaScript, and tests/pricing.test.mjs fails if the two drift apart.
// Business: 1 to 4 seats cost this price each. The price from 5 seats
// ($14.99) is written in index.html and business.html.
(function (root) {
  'use strict';

  var PRICING = { license: '19.99' };

  PRICING.price = function () {
    return '$' + PRICING.license;
  };

  PRICING.fill = function (doc) {
    var list = doc.querySelectorAll('[data-price]');
    for (var i = 0; i < list.length; i++) list[i].textContent = PRICING.price();
  };

  root.InboxOCDPricing = PRICING;
  if (typeof module !== 'undefined' && module.exports) module.exports = PRICING;
  // Script tags sit at the end of <body>, so the page is already there.
  if (root.document && root.document.querySelectorAll) PRICING.fill(root.document);
})(typeof window !== 'undefined' ? window : globalThis);
