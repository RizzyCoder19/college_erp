"use client";

import React from "react";

export type TactileButtonVariant = "primary" | "secondary" | "glass" | "destructive";
export type TactileButtonSize = "sm" | "md" | "lg";

export interface TactileButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: TactileButtonVariant;
  size?: TactileButtonSize;
}

const SIZE_CLASSES: Record<TactileButtonSize, string> = {
  sm: "px-3 py-1.5 min-h-[34px] text-[13px]",
  md: "px-4 py-2 min-h-[40px] text-[14px]",
  lg: "px-5 py-2.5 min-h-[44px] text-[15px]",
};

const VARIANT_CLASSES: Record<TactileButtonVariant, string> = {
  primary: "rpihm-btn-primary",
  secondary: "rpihm-btn-secondary",
  glass: "rpihm-btn-glass",
  destructive: "rpihm-btn-destructive",
};

export const TactileButton: React.FC<TactileButtonProps> = ({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  children,
  ...rest
}) => {
  return (
    <button
      type={type}
      className={`rpihm-btn ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};
