export function CardScanner(props: any) {
  const S = (globalThis as any).__Scanner;
  return S ? S(props) : null;
}
