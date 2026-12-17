(function () {
    'use strict';
    const frame = document.getElementById('slate-notes-reader');
    if (!frame) return;
    const mount = () => window.VAM?.mountSlateNotesEditor?.(frame);
    frame.addEventListener('load', mount, { once: true });
    window.addEventListener('load', () => setTimeout(mount, 0), { once: true });
})();
