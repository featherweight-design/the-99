import { writeFileSync } from "node:fs";
import { home } from "./fix";
writeFileSync("dz/frames/try.html", home({ vw: 390, busy: false }));
console.log("ok");
