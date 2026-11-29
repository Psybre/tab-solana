"use client";

import { QRCodeSVG } from "qrcode.react";
import { useRef, useState } from "react";
import type { StallPayment } from "@/lib/attendee/attendee-store";
import { formatUsdc } from "@/lib/usdc";

const CLUSTER = process.env.NEXT_PUBLIC_CLUSTER || "devnet";

interface ReceiptCardProps {
  tabAddress: string;
  ownerAddress: string;
  deposited: bigint;
  paid: bigint;
  claimed: bigint;
  available: bigint;
  refunded: boolean;
  payments: StallPayment[];
}

function shortAddr(addr: string): string {
  return addr.length <= 12 ? addr : `${addr.slice(0, 5)}…${addr.slice(-5)}`;
}

export function ReceiptCard({
  tabAddress,
  ownerAddress,
  deposited,
  paid,
  claimed,
  available,
  refunded,
  payments,
}: ReceiptCardProps) {
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const qrContainerRef = useRef<HTMLDivElement>(null);

  const explorerUrl = `https://explorer.solana.com/address/${tabAddress}?cluster=${CLUSTER}`;
  const refundable = refunded ? 0n : available;

  async function handleDownloadPng() {
    setDownloading(true);
    try {
      const width = 1080;
      const height = 1420;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Obsidian studio card background
      ctx.fillStyle = "#06070B";
      ctx.fillRect(0, 0, width, height);

      // Subtle aurora glow top-left & bottom-right
      const g1 = ctx.createRadialGradient(180, 140, 20, 180, 140, 420);
      g1.addColorStop(0, "rgba(153, 69, 255, 0.25)");
      g1.addColorStop(1, "rgba(153, 69, 255, 0)");
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      const g2 = ctx.createRadialGradient(900, 1240, 20, 900, 1240, 440);
      g2.addColorStop(0, "rgba(20, 241, 149, 0.2)");
      g2.addColorStop(1, "rgba(20, 241, 149, 0)");
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, width, height);

      // White physical receipt sheet
      const pad = 64;
      const cardX = pad;
      const cardY = pad;
      const cardW = width - pad * 2;
      const cardH = height - pad * 2;
      ctx.fillStyle = "#F6F7FA";
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 36);
      ctx.fill();

      // Header
      ctx.fillStyle = "#090B12";
      ctx.font = "800 44px Inter, system-ui, sans-serif";
      ctx.fillText("TAB", cardX + 52, cardY + 92);

      ctx.fillStyle = "#067A4B";
      ctx.font = "700 22px monospace";
      ctx.fillText("CUSTODY-FREE RECEIPT", cardX + cardW - 350, cardY + 86);

      ctx.strokeStyle = "#090B12";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cardX + 52, cardY + 124);
      ctx.lineTo(cardX + cardW - 52, cardY + 124);
      ctx.stroke();

      // Big Summary
      ctx.fillStyle = "#4A5266";
      ctx.font = "600 22px monospace";
      ctx.fillText("TOTAL DEPOSITED INTO SOLANA PDA VAULT", cardX + 52, cardY + 186);

      ctx.fillStyle = "#090B12";
      ctx.font = "800 76px monospace";
      ctx.fillText(`${formatUsdc(deposited)} USDC`, cardX + 52, cardY + 272);

      // Breakdown rows
      const rows: [string, string][] = [
        ["Paid via offline QR", `${formatUsdc(paid)} USDC`],
        ["Claimed by stalls on Solana", `${formatUsdc(claimed)} USDC`],
        [
          refunded ? "Returned to your wallet" : "Auto-refundable in vault",
          `${formatUsdc(refunded ? deposited - claimed : refundable)} USDC`,
        ],
        ["Network gas & rent paid by you", "0 SOL"],
      ];

      let y = cardY + 340;
      for (const [label, value] of rows) {
        ctx.fillStyle = "#ECEEF4";
        ctx.beginPath();
        ctx.roundRect(cardX + 52, y, cardW - 104, 72, 16);
        ctx.fill();

        ctx.fillStyle = "#334155";
        ctx.font = "600 24px Inter, system-ui, sans-serif";
        ctx.fillText(label, cardX + 78, y + 45);

        ctx.fillStyle = value === "0 SOL" ? "#047857" : "#090B12";
        ctx.font = "700 26px monospace";
        const valW = ctx.measureText(value).width;
        ctx.fillText(value, cardX + cardW - 78 - valW, y + 45);
        y += 88;
      }

      // Per-stall breakdown (up to 3 stalls)
      y += 20;
      ctx.fillStyle = "#4A5266";
      ctx.font = "700 20px monospace";
      ctx.fillText("STALLS VISITED", cardX + 52, y);
      y += 22;

      const shownStalls = payments.slice(0, 3);
      if (shownStalls.length === 0) {
        ctx.fillStyle = "#64748B";
        ctx.font = "500 22px Inter, system-ui, sans-serif";
        ctx.fillText("No stall vouchers signed yet.", cardX + 52, y + 32);
        y += 60;
      } else {
        for (const p of shownStalls) {
          ctx.fillStyle = "#090B12";
          ctx.font = "600 24px Inter, system-ui, sans-serif";
          ctx.fillText(p.stallName, cardX + 52, y + 34);
          const amt = `${formatUsdc(p.cumulativeAmount)} USDC`;
          ctx.font = "700 24px monospace";
          const amtW = ctx.measureText(amt).width;
          ctx.fillText(amt, cardX + cardW - 52 - amtW, y + 34);
          y += 46;
        }
      }

      // Dashed perforation
      const perfY = cardY + cardH - 310;
      ctx.setLineDash([12, 10]);
      ctx.strokeStyle = "#CBD5E1";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cardX + 36, perfY);
      ctx.lineTo(cardX + cardW - 36, perfY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Perforation notches
      ctx.fillStyle = "#06070B";
      ctx.beginPath();
      ctx.arc(cardX, perfY, 24, 0, Math.PI * 2);
      ctx.arc(cardX + cardW, perfY, 24, 0, Math.PI * 2);
      ctx.fill();

      // Embed real QR SVG onto canvas
      const svgEl = qrContainerRef.current?.querySelector("svg");
      if (svgEl) {
        const serialized = new XMLSerializer().serializeToString(svgEl);
        const svgBlob = new Blob([serialized], {
          type: "image/svg+xml;charset=utf-8",
        });
        const svgUrl = URL.createObjectURL(svgBlob);
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            ctx.fillStyle = "#FFFFFF";
            ctx.beginPath();
            ctx.roundRect(cardX + 52, perfY + 42, 220, 220, 20);
            ctx.fill();
            ctx.drawImage(img, cardX + 66, perfY + 56, 192, 192);
            URL.revokeObjectURL(svgUrl);
            resolve();
          };
          img.onerror = () => {
            URL.revokeObjectURL(svgUrl);
            resolve();
          };
          img.src = svgUrl;
        });
      }

      // Right of QR: On-chain proof details
      const infoX = cardX + 306;
      ctx.fillStyle = "#090B12";
      ctx.font = "800 30px Inter, system-ui, sans-serif";
      ctx.fillText("Verify On-Chain", infoX, perfY + 96);

      ctx.fillStyle = "#475569";
      ctx.font = "600 21px monospace";
      ctx.fillText(`Tab PDA: ${shortAddr(tabAddress)}`, infoX, perfY + 144);
      ctx.fillText(`Owner:   ${shortAddr(ownerAddress)}`, infoX, perfY + 180);

      ctx.fillStyle = "#6B2FD9";
      ctx.font = "700 22px monospace";
      ctx.fillText(`Solana ${CLUSTER} · tab-solana.vercel.app`, infoX, perfY + 234);

      const dataUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `tab-receipt-${tabAddress.slice(0, 6)}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section className="glass-panel flex flex-col gap-3 rounded-2xl p-4">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold text-white">
            Verifiable Festival Receipt
          </span>
          <span className="text-xs text-white/55">
            Download a PNG proof card with on-chain Solana Explorer QR.
          </span>
        </div>
        <span className="font-mono text-xs text-white/50">
          {open ? "▲" : "▼"}
        </span>
      </button>

      {open && (
        <div className="flex flex-col gap-3 border-t border-white/10 pt-3">
          <div className="rounded-2xl bg-[#F6F7FA] p-4 text-[#090B12]">
            <div className="flex items-center justify-between border-b border-black/15 pb-2">
              <span className="font-mono text-xs font-bold tracking-wider">
                TAB // RECEIPT
              </span>
              <span className="rounded-full bg-[#D9FBE8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#067A4B]">
                0 SOL GAS
              </span>
            </div>

            <dl className="mt-3 flex flex-col gap-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-600">Deposited</dt>
                <dd className="font-mono font-bold">
                  {formatUsdc(deposited)} USDC
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Paid via QR</dt>
                <dd className="font-mono font-bold">{formatUsdc(paid)} USDC</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">
                  {refunded ? "Refunded" : "Auto-refundable"}
                </dt>
                <dd className="font-mono font-bold text-[#047857]">
                  {formatUsdc(refunded ? deposited - claimed : refundable)} USDC
                </dd>
              </div>
            </dl>

            <div className="mt-3 flex items-center gap-3 border-t border-dashed border-slate-300 pt-3">
              <div
                ref={qrContainerRef}
                className="h-16 w-16 shrink-0 rounded-lg border border-black/20 bg-white p-1"
              >
                <QRCodeSVG
                  value={explorerUrl}
                  size={56}
                  level="M"
                  className="h-full w-full"
                />
              </div>
              <div className="flex flex-col gap-0.5 text-[11px]">
                <span className="font-semibold text-slate-900">
                  On-chain Tab PDA
                </span>
                <span className="font-mono text-slate-600">
                  {shortAddr(tabAddress)}
                </span>
                <a
                  href={explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono font-semibold text-violet-700 underline underline-offset-2"
                >
                  Open Solana Explorer ↗
                </a>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPng}
            className="solana-cta min-h-10 w-full cursor-pointer rounded-xl px-4 text-xs font-semibold transition-all disabled:opacity-50"
          >
            {downloading ? "Generating PNG…" : "Download Receipt PNG"}
          </button>
        </div>
      )}
    </section>
  );
}
