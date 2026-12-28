"use client";

import React from "react";

interface AnimatedRevealProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  direction?: "up" | "fade";
}

export const AnimatedReveal: React.FC<AnimatedRevealProps> = ({
  children,
  delay = 0,
  className = "",
  direction = "up",
}) => {
  return (
    <div
      style={{
        animationDelay: `${Math.min(delay, 150)}ms`,
      }}
      className={`rpihm-reveal ${direction === "fade" ? "rpihm-reveal-fade" : ""} ${className}`}
    >
      {children}
    </div>
  );
};
