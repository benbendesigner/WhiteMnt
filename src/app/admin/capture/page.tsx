import type { Metadata, Viewport } from "next";
import CaptureApp from "@/components/admin/CaptureApp";

export const metadata: Metadata = {
  title: "Capture",
  // Saved to the Home Screen, this opens straight to capture, full screen.
  manifest: "/capture.webmanifest",
  appleWebApp: { capable: true, title: "CP Capture", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F4F5F7",
};

export default function CapturePage() {
  // Covers the admin sidebar: on the phone this is a screen of its own.
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background text-foreground">
      <CaptureApp />
    </div>
  );
}
