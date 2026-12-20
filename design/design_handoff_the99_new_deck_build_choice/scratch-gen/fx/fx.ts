import cards from "./cards.json";
const C: any = cards;
export const slug = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export function commander(name: string, pool: number) {
  const v = C[name];
  return { oracleId: "o-" + slug(name), name, colorIdentity: v.ci, imageUri: `http://app.local/art/c-${slug(name)}.jpg`, oracleText: v.text, typeLine: v.type, poolCount: pool };
}
