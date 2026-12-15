import type { CSSProperties } from "react";

export const fieldRowStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
  gap: "12px",
};

export const fieldGroupStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "4px",
};

export const labelStyle: CSSProperties = {
  fontSize: "13px",
  fontWeight: 600,
  color: "inherit",
};

export const helpTextStyle: CSSProperties = {
  fontSize: "12px",
  opacity: 0.78,
  color: "inherit",
};

export const inputStyle: CSSProperties = {
  padding: "8px 10px",
  borderRadius: "8px",
  border: "1px solid rgba(138, 138, 138, 0.65)",
  fontSize: "13px",
  color: "inherit",
  backgroundColor: "transparent",
  width: "100%",
  boxSizing: "border-box",
};

export const checkboxRowStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  fontSize: "13px",
  fontWeight: 500,
  color: "inherit",
  cursor: "pointer",
};

export const cardDividerStyle: CSSProperties = {
  borderTop: "1px solid rgba(138, 138, 138, 0.35)",
  margin: "12px 0",
};
