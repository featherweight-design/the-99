export default function Link({ href, children, prefetch, replace, scroll, ...p }: any) { return <a href={typeof href === "string" ? href : "#"} {...p}>{children}</a>; }
export const useLinkStatus = () => ({ pending: false });
