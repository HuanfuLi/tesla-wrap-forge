// Paste into the image model's tab (run it as page JavaScript) to add a magenta XFER button. A REAL click on it (a
// user gesture, so the popup is allowed; a synthetic element.click() is blocked) sends the newest generated image
// to tools/recv.mjs on 127.0.0.1:8765. Set window.__xferName (file name in the inbox) first; window.__xferDone
// becomes that name when the file is saved, window.__xferError says what went wrong.
// Which image: the last large one that is a generated image (ChatGPT: alt "Generated image..."; AI Studio: a
// blob: URL), else the last large image on the page. Tested on AI Studio and ChatGPT. If the site's images can't be
// fetched (cross-origin), use the site's download button and tools/inbox.mjs instead.
// Keep the button over empty space: on AI Studio, top-left sits on the logo link and a missed click opens a new chat.
document.getElementById('xfer')?.remove();
const b = document.createElement('button'); b.id = 'xfer'; b.textContent = 'XFER';
Object.assign(b.style, { position: 'fixed', left: '20px', top: '560px', width: '80px', height: '40px', zIndex: 999999, background: '#f0f', color: '#000' });
b.onclick = async ev => {
  ev.preventDefault(); ev.stopPropagation(); window.__xferError = null;
  const big = [...document.querySelectorAll('img')].filter(i => i.naturalWidth >= (window.__xferWidth || 1000));
  const gen = big.filter(i => /^Generated image/i.test(i.alt) || i.src.startsWith('blob:'));
  const img = (gen.length ? gen : big).at(-1);
  if (!img) { window.__xferError = 'no large image on the page'; return; }
  let blob; try { blob = await (await fetch(img.src)).blob(); } catch (e) { window.__xferError = 'fetch failed: ' + e.message; return; }
  const w = window.open('http://127.0.0.1:8765/', 'recv', 'width=300,height=200');
  window.addEventListener('message', function h(e) {
    if (e.data && e.data.ready) w.postMessage({ name: window.__xferName, blob }, '*');
    if (e.data && e.data.done) { window.__xferDone = e.data.done; window.removeEventListener('message', h); w.close(); }
  });
};
document.body.append(b);
