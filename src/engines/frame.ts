"use client";

/**
 * An emulator's own little page. EmulatorJS and js-dos both set globals and load
 * stylesheets that would leak into the site, and neither can be unloaded. Inside
 * a frame that is harmless, and removing the frame removes all of it.
 */
export function openFrame(mount: HTMLElement, title: string, css: string, body: string): HTMLIFrameElement {
  const iframe = document.createElement("iframe");
  iframe.title = title;
  iframe.style.cssText = "width:100%;height:100%;border:0;display:block;background:#000";
  iframe.allow = "gamepad; fullscreen; autoplay";
  mount.appendChild(iframe);
  const doc = iframe.contentDocument!;
  doc.open();
  // connect-src keeps the promise that a player's file never leaves the device:
  // the emulators have CDN and netplay addresses built in, and can reach none.
  doc.write(
    `<!doctype html><html><head><meta charset="utf-8">` +
      `<meta http-equiv="Content-Security-Policy" content="connect-src 'self' blob: data:">` +
      `<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}${css}</style>` +
      `</head><body>${body}</body></html>`,
  );
  doc.close();
  return iframe;
}

export function addScript(doc: Document, src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = doc.createElement("script");
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("emulator runtime missing. run `npm run setup:engines`"));
    doc.body.appendChild(script);
  });
}
