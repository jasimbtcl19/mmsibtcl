// QR code helper — uses the bundled qrcode-generator library (loaded on demand, no external request)
let libPromise = null;
function loadLib() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  if (!libPromise) {
    libPromise = new Promise(function (resolve, reject) {
      const s = document.createElement("script");
      s.src = "/js/vendor/qrcode.js";
      s.onload = function () { resolve(window.qrcode); };
      s.onerror = function () { reject(new Error("QR library failed to load")); };
      document.head.appendChild(s);
    });
  }
  return libPromise;
}

export async function qrImage(text, px) {
  const qrcode = await loadLib();
  const qr = qrcode(0, "M");
  qr.addData(String(text));
  qr.make();
  const img = document.createElement("img");
  img.className = "qr-img";
  img.alt = "QR code";
  img.src = qr.createDataURL(4, 2);
  const size = px || 110;
  img.width = size; img.height = size;
  img.style.width = size + "px"; img.style.height = size + "px";
  return img;
}

// Adds a QR box (image + caption) to parent; falls back to plain text if the library cannot load
export async function qrBox(parent, text, caption, px) {
  const box = document.createElement("div");
  box.className = "qr-box";
  try {
    box.appendChild(await qrImage(text, px || 110));
  } catch (e) {
    const s = document.createElement("span"); s.className = "qr-cap"; s.textContent = text; box.appendChild(s);
  }
  if (caption) { const c = document.createElement("span"); c.className = "qr-cap"; c.textContent = caption; box.appendChild(c); }
  parent.appendChild(box);
  return box;
}

export function trackUrl(refNo) {
  return "https://mmsibtcl.web.app/track.html" + (refNo ? "?ref=" + encodeURIComponent(refNo) : "");
}
