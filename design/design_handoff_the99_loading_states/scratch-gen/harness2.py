import sys
R = sys.argv[1]
P = [
 ("src/components/decks/builder-shell.tsx", "  const profile = useDeckProfile(deck.id, listKey, onFresh);", "  const profile0 = useDeckProfile(deck.id, listKey, onFresh);\n  const profile = (globalThis as any).__PROFILE ? { ...profile0, state: (globalThis as any).__PROFILE, peekSettled: true } : profile0;"),
 ("src/components/decks/builder-shell.tsx", "  const synopsis = useDeckSynopsis(", "  const synopsis0 = useDeckSynopsis("),
 ("src/components/decks/builder-shell.tsx", "  // ...AND UNTIL EVERYTHING ELSE THE TAB DRAWS", "  const synopsis = (globalThis as any).__SYN ? { ...synopsis0, view: { kind: \"ready\" as const, state: (globalThis as any).__SYN, busy: false, current: true }, settled: true } : synopsis0;\n  // ...AND UNTIL EVERYTHING ELSE THE TAB DRAWS"),
 ("src/components/decks/builder-shell.tsx", "  const opening = useOpeningGate(", "  const opening0 = useOpeningGate("),
 ("src/components/decks/builder-shell.tsx", "  // The credit note beside each press that also writes", "  const opening = (globalThis as any).__GATE ?? opening0;\n  // The credit note beside each press that also writes"),
 ("src/components/decks/builder-shell.tsx", "  const hold: \"reading\" | \"writing\" | null = staged?.deckId", "  const hold: \"reading\" | \"writing\" | null = (globalThis as any).__HOLD !== undefined ? (globalThis as any).__HOLD : staged?.deckId"),
]
for f, a, b in P:
    p = f"{R}/{f}"; s = open(p).read()
    if b in s: continue
    assert s.count(a) == 1, (f, a); open(p, "w").write(s.replace(a, b))
print("harness2 ok")
Q = [
 ("src/components/decks/precons/start-precon.tsx", "  const [pending, setPending] = useState(false);", "  const [pending, setPending] = useState(!!(globalThis as any).__PENDING);"),
 ("src/components/decks/precons/start-precon.tsx", "  const [failed, setFailed] = useState<\"start\" | \"add\" | \"addUnsure\" | \"upgrade\" | \"picks\" | false>(false);", "  const [failed, setFailed] = useState<\"start\" | \"add\" | \"addUnsure\" | \"upgrade\" | \"picks\" | false>((globalThis as any).__FAILED ?? false);"),
 ("src/components/moments/moment-bubble.tsx", "const [spot, setSpot] = useState<Spot | null>(null);", "const [spot, setSpot] = useState<Spot | null>((globalThis as any).__SPOT ?? null);"),
 ("src/components/moments/moment-bubble.tsx", "const [entered, setEntered] = useState(false);", "const [entered, setEntered] = useState(!!(globalThis as any).__EAGER);"),
 ("src/components/moments/moment-bubble.tsx", "const container = anchor.closest<HTMLElement>('[aria-modal=\"true\"]') ?? document.body;", "const container = (globalThis as any).__EAGER ? (null as any) : anchor.closest<HTMLElement>('[aria-modal=\"true\"]') ?? document.body;"),
 ("src/components/moments/moment-bubble.tsx", "  return createPortal(\n", "  return ((globalThis as any).__EAGER ? (x: any) => x : (x: any) => createPortal(x, container))(\n"),
 ("src/components/moments/moment-bubble.tsx", "    </div>,\n    container,\n  );", "    </div>,\n  );"),
 ("src/components/moments/moment-bubble.tsx", "{...(container === document.body ?", "{...((globalThis as any).__EAGER || container === document.body ?"),
]
for f, a, b in Q:
    p = f"{R}/{f}"; s = open(p).read()
    if b in s: continue
    assert s.count(a) == 1, (f, a); open(p, "w").write(s.replace(a, b))
print("harness2b ok")
