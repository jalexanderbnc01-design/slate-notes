(function () {
  'use strict';

  const TARGET_LABEL = 'READING STATS & GAMIFICATION';
  const FRAME_SRC = '/winning-quote-printer.html';

  function findTargetCard() {
    const labels = document.querySelectorAll('span, h2, h3, div');
    for (const label of labels) {
      if (label.childElementCount === 0 && label.textContent.trim() === TARGET_LABEL) {
        return label.parentElement?.parentElement || null;
      }
    }
    return null;
  }

  function mountPrinter() {
    const card = findTargetCard();
    if (!card) return;

    card.dataset.slateWinningQuotePrinter = 'mounted';
    card.style.minHeight = '420px';
    card.style.height = '100%';
    card.style.padding = '0';
    card.style.overflow = 'hidden';

    for (const child of Array.from(card.children)) {
      if (!child.matches('[data-slate-winning-quote-printer-frame]')) {
        child.style.display = 'none';
      }
    }

    let frame = card.querySelector('[data-slate-winning-quote-printer-frame]');
    if (!frame) {
      frame = document.createElement('iframe');
      frame.title = 'Winning Quote Printer';
      frame.src = FRAME_SRC;
      frame.dataset.slateWinningQuotePrinterFrame = 'true';
      frame.setAttribute('loading', 'eager');
      frame.setAttribute('referrerpolicy', 'no-referrer');
      frame.style.display = 'block';
      frame.style.width = '100%';
      frame.style.height = '420px';
      frame.style.minHeight = '420px';
      frame.style.border = '0';
      frame.style.background = 'transparent';
      card.appendChild(frame);
    }
  }

  const observer = new MutationObserver(mountPrinter);
  observer.observe(document.body, { childList: true, subtree: true });
  mountPrinter();
})();
