import type { Metadata } from "next";
import { EntranceQrView } from "./entrance-qr-view";

export const metadata: Metadata = { title: "Entrance QR" };

export default function EntranceQrPage() {
  return <EntranceQrView />;
}
