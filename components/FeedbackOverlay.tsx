"use client";

import { useEffect, useState } from "react";

const project = process.env.NEXT_PUBLIC_PNB_PROJECT_ID?.trim();
const server = process.env.NEXT_PUBLIC_PNB_SERVER?.trim();
export const feedbackConfigured = Boolean(project && server);

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

export default function FeedbackOverlay({ onClose }: { onClose: () => void }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let disposed = false;
    let board: HTMLElement | undefined;
    async function mount() {
      if (!project || !server) return;
      const { insideNimiqPay, PleaseNoBugsElement } = await import("pleasenobugs");
      if (!customElements.get("please-no-bugs")) {
        customElements.define("please-no-bugs", PleaseNoBugsElement);
      }
      const element = document.createElement("please-no-bugs");
      element.setAttribute("project", project);
      element.setAttribute("server", server);
      element.setAttribute("app-name", "Quorail");
      // Keep the panel and its backdrop one distinct layer apart even with float-based CSS calc().
      element.style.setProperty("--pnb-z", "1000");
      element.setAttribute("mode", "overlay");
      element.setAttribute("theme", "light");
      if (!insideNimiqPay()) {
        const { default: HubApi } = await import("@nimiq/hub-api");
        const hub = new HubApi("https://hub.nimiq.com");
        element.signer = async (message) => {
          const signed = await hub.signMessage({ appName: "Quorail", message });
          return { address: signed.signer, publicKey: hex(signed.signerPublicKey), signature: hex(signed.signature) };
        };
      }
      if (disposed) return;
      board = element;
      element.addEventListener("pleasenobugs:close", onClose);
      document.body.append(element);
    }
    void mount().catch(() => { if (!disposed) setFailed(true); });
    return () => {
      disposed = true;
      board?.removeEventListener("pleasenobugs:close", onClose);
      board?.remove();
    };
  }, [onClose]);
  return failed ? <button type="button" onClick={onClose}>Feedback could not load. Dismiss</button> : null;
}
