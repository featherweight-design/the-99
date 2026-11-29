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
    expect(plain(friendShareCopy.empty.line(true, [])!)).toBe("Shared with you.");
    expect(plain(friendShareCopy.empty.line(true, [a])!)).toBe("Shared with you and Thursday pod.");
    expect(plain(friendShareCopy.empty.line(false, [a, b])!)).toBe("Shared with Thursday pod and Cube night.");
    // No road to the reader: no line at all, never "Shared with ." with no name.
    expect(friendShareCopy.empty.line(false, [])).toBeNull();
  });

  it("counts the asker's granted row: none, one, many, and the wishlist share", () => {
    const f = friendShareCopy.feed;
    expect(plain(f.grantedLine(ana, 0, 0))).toBe("Ana has no spares right now.");
    expect(plain(f.grantedLine(ana, 1, 0))).toBe("Ana has 1 spare.");
    expect(plain(f.grantedLine(ana, 5, 1))).toBe("Ana has 5 spares. 1 is on your wishlist.");
    expect(plain(f.grantedLine(ana, 5, 3))).toBe("Ana has 5 spares. 3 are on your wishlist.");
    expect(plain(f.receiptTitle(ana))).toBe("You share your spares with Ana");
  });

  it("counts days: today, one day, more", () => {
    expect(friendShareCopy.box.ago(0)).toBe("today");
    expect(friendShareCopy.box.ago(1)).toBe("1 day ago");
    expect(friendShareCopy.box.ago(9)).toBe("9 days ago");
  });

  it("counts Who sees them by road: singular, one road, both, and past three pods counted", () => {
    const count = (direct: number, pod: number, pods: ReturnType<typeof named>[]) => {
      const parts = friendShareCopy.whoSees.count(direct, pod, pods);
      return parts === null ? null : plain(parts);
    };
    expect(count(0, 0, [])).toBeNull();
    expect(count(1, 0, [])).toBe("1 friend sees your spares directly.");
    expect(count(3, 0, [])).toBe("3 friends see your spares directly.");
    expect(count(0, 1, [a])).toBe("1 friend sees your spares through Thursday pod.");
    expect(count(2, 3, [a, b])).toBe("5 friends see your spares: 2 directly, 3 through Thursday pod and Cube night.");
    expect(count(1, 4, [a, b, c, named("Late")])).toBe("5 friends see your spares: 1 directly, 4 through your 4 pods.");
  });
});

