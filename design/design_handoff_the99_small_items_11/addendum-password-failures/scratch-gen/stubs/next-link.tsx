export default function Link({ href, children, prefetch, ...r }: any) { return <a href={href} {...r}>{children}</a>; }
export const useLinkStatus = () => ({ pending: false });
