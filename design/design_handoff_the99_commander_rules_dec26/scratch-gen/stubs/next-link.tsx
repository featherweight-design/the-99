import * as React from "react";
export default function Link({ href, prefetch, onClick, scroll, replace, ...p }: any) {
  const h = typeof href === "string" ? href : "#";
  return <a href={h} {...p} onClick={(e) => { onClick?.(e); e.preventDefault(); if (e.defaultPrevented && (e as any).__stop) return; const g = window as any; g.__go ? g.__go(h) : g.__setPath?.(h); }} />;
}
export const useLinkStatus = () => ({ pending: false });
