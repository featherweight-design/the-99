/** Real card pictures for the admin's preview screens, so none draws an empty frame. Scryfall's own addresses, as the catalog stores them. */
const at = (id: string) => `https://cards.scryfall.io/normal/front/${id[0]}/${id[1]}/${id}.jpg`;

export const SAMPLE_CARDS = {
  "Arcane Signet": at("c6b6117c-faab-4bbb-b851-07bd8061ef03"),
  "Avenger of Zendikar": at("c6f1e60f-a195-4590-80b0-86767de6c423"),
  Cultivate: at("e60deb92-f7dd-4f4e-9036-e47dd586f985"),
  Forest: at("2e781bfd-f8cb-4d20-b977-4359f3a21311"),
  Goblin: at("6139a45d-ebc7-4bca-8c13-73c85ea5fe0d"),
  "Growth Spiral": at("1e10e2b4-9639-41ae-8b8e-253224d3d513"),
  Island: at("1335d293-3dd2-4f13-bd2c-22181f4528ee"),
  "Mana Vault": at("c1a31d52-a407-4ded-bfca-cc812f11afa0"),
  "Sol Ring": at("8ee443cc-e17a-493b-9c93-1f9e141a30e4"),
  "Swiftfoot Boots": at("6675632d-d74a-4b1e-8539-ac678d5545a5"),
  "Thran Dynamo": at("7ce5f12e-fc02-42f8-a5ca-b523050d4650"),
  "Tireless Provisioner": at("5dbc2162-238d-492b-b629-94f771230d92"),
  Treasure: at("b8e8c3b4-3b8d-48a4-b427-a2b8ac3e2f8b"),
} as const;
export type SampleCard = keyof typeof SAMPLE_CARDS;
