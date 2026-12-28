// The package ships no types. Only what `dice.ts` uses is declared.
declare module "@3d-dice/dice-box-threejs" {
  export default class DiceBox {
    constructor(selector: string, config?: Record<string, unknown>);
    initialize(): Promise<void>;
    roll(notation: string): Promise<unknown>;
    clearDice(): void;
    /** The thrown dice: three.js meshes, read for where each one came to rest. */
    diceList: {
      position: { clone(): { project(camera: unknown): { x: number; y: number }; x: number }; copy(v: { x: number; y: number; z: number }): unknown; x: number; y: number; z: number };
      body: { position: { x: number; y: number; z: number } };
      result: unknown[];
      scale?: { x: number };
      geometry: { computeBoundingSphere(): void; boundingSphere: { radius: number } };
    }[];
    camera: unknown;
    /** The library's own throw and its physics, wrapped by `dice.ts` for a throw with aims. */
    startClickThrow(notation: string): { vectors: { pos: { x: number; y: number; z: number }; velocity: { x: number; y: number; z: number } }[] };
    simulateThrow(): void;
    spawnDice(vector: unknown, die: unknown): void;
    /** The physics floor and its four walls; the library places the walls from its container size. */
    makeWorldBox(): void;
    getNotationVectors(notation: string, ...args: unknown[]): { vectors: { pos: { x: number; y: number; z: number }; velocity: { x: number; y: number; z: number } }[] };
    box_body: Record<"topWall" | "bottomWall" | "leftWall" | "rightWall", { position: { x: number; y: number } }>;
    display: { currentWidth: number; currentHeight: number; aspect: number };
    setDimensions(size: { x: number; y: number }): void;
    notationVectors: { vectors: { pos: { x: number; y: number; z: number }; velocity: { x: number; y: number; z: number } }[] };
  }
}
