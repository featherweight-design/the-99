// Share my spares with a friend (Social R3 addendum): the lists the copy-review ruled on (one pod, two, three or more
// with the serial comma), the tab line naming a direct share, and the box's day count.
import { describe, expect, it } from "vitest";
import { friendShareCopy } from "./friend-share";
import { named } from "../person-name/mint";
import { plain } from "../person-name/testing";

const ana = named("Ana");
const [a, b, c] = [named("Thursday pod"), named("Cube night"), named("Work")];

describe("friendShareCopy", () => {
  it("lists one, two and three or more pods", () => {
    expect(plain(friendShareCopy.box.podCovers(ana, [a]))).toBe("Ana already sees them through Thursday pod.");
    expect(plain(friendShareCopy.box.podToo(ana, [a, b]))).toBe("Ana also sees them through Thursday pod and Cube night.");
    expect(plain(friendShareCopy.box.podCovers(ana, [a, b, c]))).toBe("Ana already sees them through Thursday pod, Cube night, and Work.");
  });

  it("keeps each pod a name, never a string", () => {
    const parts = friendShareCopy.box.podToo(ana, [a, b]);
    expect(parts).toContain(a);
    expect(parts).toContain(b);
  });

  it("names a direct share first on the tab line", () => {
    expect(plain(friendShareCopy.empty.line(true, []))).toBe("Shared with you.");
    expect(plain(friendShareCopy.empty.line(true, [a]))).toBe("Shared with you and Thursday pod.");
    expect(plain(friendShareCopy.empty.line(false, [a, b]))).toBe("Shared with Thursday pod and Cube night.");
  });

  it("counts days: today, one day, more", () => {
    expect(friendShareCopy.box.ago(0)).toBe("today");
    expect(friendShareCopy.box.ago(1)).toBe("1 day ago");
    expect(friendShareCopy.box.ago(9)).toBe("9 days ago");
  });
});
