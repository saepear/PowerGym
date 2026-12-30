// Runs in the dedicated WhatsApp Web window. Never sends or clicks a message.
function prepareDraft({ caption, png, phone }) {
  if (window.top !== window || location.origin !== "https://web.whatsapp.com") return;
  const marker = new URLSearchParams(location.search);
  if (marker.get("phone") !== phone || marker.get("text") !== caption) return;
  const deadline = Date.now() + 180000;
  const timer = setInterval(() => {
    if (Date.now() > deadline) { clearInterval(timer); return; }
    const editor = document.querySelector('#main footer [contenteditable="true"][role="textbox"], #main footer [contenteditable="true"]');
    // Never put the image in a different conversation or overwrite an existing draft.
    if (!editor || editor.innerText.trim() !== caption || !editor.getClientRects().length) return;
    clearInterval(timer);
    const data = new DataTransfer();
    const bytes = Uint8Array.from(atob(png), c => c.charCodeAt(0));
    data.items.add(new File([bytes], "PowerGym-QR.png", { type: "image/png" }));
    editor.focus();
    editor.dispatchEvent(new ClipboardEvent("paste", {clipboardData:data, bubbles:true, cancelable:true, composed:true}));
  }, 450);
  window.addEventListener("pagehide", () => clearInterval(timer), { once:true });
}
