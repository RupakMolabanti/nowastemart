import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #f0d78c, #d4af5a)",
          borderRadius: 36,
          color: "#1a1510",
          fontSize: 72,
          fontWeight: 700,
        }}
      >
        S
      </div>
    ),
    { ...size }
  );
}
