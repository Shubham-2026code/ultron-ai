"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, QrCode, Smartphone } from "lucide-react";

export default function QrPairCard() {
  const [url, setUrl] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const liveUrl = window.location.origin;
    setUrl(liveUrl);
    QRCode.toDataURL(liveUrl, {
      width: 220,
      margin: 2,
      color: { dark: "#ff4d5a", light: "#100b0d" },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, []);

  const copyUrl = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section className="card">
      <div className="card-head">
        <div className="card-title">
          <QrCode size={17} /> Remote Dashboard Pairing
        </div>
        <span className="badge ok">QR Live</span>
      </div>
      <p className="page-subtitle">
        Scan this QR code from any phone, tablet, or laptop to open your synced Ultron dashboard.
      </p>
      {qrDataUrl && (
        <div className="qr-wrap">
          <img src={qrDataUrl} alt="Ultron pairing QR code" className="qr-img" />
        </div>
      )}
      <div className="row">
        <span className="diag-key flex-1" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
          <Smartphone size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
          {url}
        </span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={copyUrl}>
          <Copy size={13} /> {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </section>
  );
}
