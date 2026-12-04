# Harness-only patches (both BEFORE and AFTER): SSR runs no effects, so seed what an effect would read.
import sys
R = sys.argv[1]
P = [
 ("src/components/decks/version-diff.tsx", 'initial ? { in: [], out: [], newestAsOf: null } : cache.get(key) ?? null,', 'initial ? { in: [], out: [], newestAsOf: null } : (globalThis as any).__DIFF ?? cache.get(key) ?? null,'),
 ("src/components/decks/change-commander-sheet.tsx", 'useState<Phase>({ kind: "loading" });', 'useState<Phase>((globalThis as any).__CC ? { kind: "ready", data: withShownNames((globalThis as any).__CC) } : { kind: "loading" });'),
 ("src/components/decks/version-history.tsx", 'const [openId, setOpenId] = useState<string | null>(null);', 'const [openId, setOpenId] = useState<string | null>((globalThis as any).__VOPEN ?? null);'),
 ("src/components/ui/sheet.tsx", 'if (!portal) return node;', 'if (!portal || (globalThis as any).__EAGER) return node;'),
 ("src/components/decks/tuning-hub.tsx", 'const [baselineRead, setBaselineRead] = useState(false);', 'const [baselineRead, setBaselineRead] = useState(!!(globalThis as any).__EAGER);'),
 ("src/components/decks/builder-shell.tsx", 'const [exportOpen, setExportOpen] = useState(false);', 'const [exportOpen, setExportOpen] = useState((globalThis as any).__OPEN === "export");'),
 ("src/components/ui/use-stored-view.ts", "    () => serverValue,\n  );", "    () => ((globalThis as any).__LS?.[key] as T) ?? serverValue,\n  );"),
 ("src/components/ui/use-min-width.ts", "    () => window.matchMedia(query).matches,\n    () => false,", "    () => window.matchMedia(query).matches,\n    () => !!(globalThis as any).__WIDE,"),
 ("src/components/ui/hydrated-art.tsx", "    () => true,\n    () => false,", "    () => true,\n    () => !!(globalThis as any).__EAGER,"),
]
for f, a, b in P:
    p = f"{R}/{f}"; s = open(p).read()
    if b in s: continue
    assert s.count(a) == 1, (f, a); open(p, "w").write(s.replace(a, b))
print("harness ok")
