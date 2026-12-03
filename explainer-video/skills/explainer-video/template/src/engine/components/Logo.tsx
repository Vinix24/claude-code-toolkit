import React from "react";
import { Img } from "remotion";
import { useTheme } from "../brand/theme";

/** The brand logo from brand.json, scaled to a height and kept in proportion. */
export const Logo: React.FC<{ height: number; maxWidth?: number; style?: React.CSSProperties }> = ({
  height,
  maxWidth,
  style,
}) => {
  const { logoSrc, brandName } = useTheme();
  return (
    <Img
      src={logoSrc}
      alt={brandName}
      style={{
        height,
        width: "auto",
        maxWidth: maxWidth ?? height * 5,
        objectFit: "contain",
        display: "block",
        ...style,
      }}
    />
  );
};
