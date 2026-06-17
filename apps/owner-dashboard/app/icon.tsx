import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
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
          borderRadius: 8,
          color: "#1a1510",
          fontSize: 18,
          fontWeight: 700,
        }}
      >
        M
      </div>
    ),
    { ...size }
  );
}
