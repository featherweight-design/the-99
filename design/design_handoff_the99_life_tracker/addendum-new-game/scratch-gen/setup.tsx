import { createRoot } from "react-dom/client";
import { Setup } from "../src/components/tracker/setup";
import { layoutsFor } from "../src/lib/tracker/layouts";
import { seats } from "./fx";
const dev = innerWidth >= 600 ? "tablet" : "phone";
createRoot(document.getElementById("root")!).render(<Setup seats={seats(1, 1, 0)} layouts={layoutsFor(dev as any, 4)} backHref="/" onPlayers={() => {}} onStart={() => {}} />);
