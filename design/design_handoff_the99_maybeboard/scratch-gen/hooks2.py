import sys
R = sys.argv[1]
P = [
 ("src/components/decks/tuning-hub.tsx", "useState<{ tool: TuningTool; focus: boolean; scroll: boolean; early?: boolean; focusId?: string; seq: number } | null>(null);",
  "useState<{ tool: TuningTool; focus: boolean; scroll: boolean; early?: boolean; focusId?: string; seq: number } | null>((globalThis as any).__TOOL ? { tool: (globalThis as any).__TOOL, focus: false, scroll: false, seq: 0 } : null);"),
 ("src/components/decks/cuts-panel.tsx", "const [panel, setPanel] = useState<CutsPanel | null>(null);", "const [panel, setPanel] = useState<CutsPanel | null>((globalThis as any).__CUTS ?? null);"),
 ("src/components/decks/tuning-panel.tsx", "const [state, setState] = useState<TuningState | null>(null);", "const [state, setState] = useState<TuningState | null>((globalThis as any).__TSTATE ?? null);"),
]
for f, a, b in P:
    p = f"{R}/{f}"; s = open(p).read()
    if b in s: continue
    assert s.count(a) == 1, (f, a); open(p, "w").write(s.replace(a, b))
print("hooks2 ok")
