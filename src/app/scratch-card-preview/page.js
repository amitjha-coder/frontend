import PreviewClient from "./PreviewClient";

// Embedded by the dashboard's Scratch Card Studio as a live phone preview.
// Runs the real popup component in demo mode: no OTP is sent, nothing is
// logged in or tracked.
export const metadata = {
  title: "Scratch Card Preview",
  robots: { index: false, follow: false },
};

export default function ScratchCardPreviewPage() {
  return (
    <>
      <style>{`
        .zsiq_theme1, #zsiq_float, #zsiq_floatmain { display: none !important; }
        body { background: #f4f1ee; overscroll-behavior: none; }
      `}</style>
      <PreviewClient />
    </>
  );
}
